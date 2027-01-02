// How the game handles (Web/game/feel.js), in the real game: walking, stopping, jumping, walls, the following camera, a car on the road and
// along a wall, the mouse taken and given back, and a shop's inside. Movement is stepped by hand, so a slow software GPU does not matter.
//   PLAYWRIGHT=/opt/node-tools/node_modules/playwright/index.js node Game/tools/feel-test.mjs <out-dir>     (TIER=high SHOTS=1 for pictures)
import http from "http";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
const here = path.dirname(fileURLToPath(import.meta.url));
const WEB = path.resolve(here, "../../Web"), VENDOR = path.resolve(here, "../vendor");
const DIR = path.resolve(process.argv[2] || "/tmp/feel-test"); fs.mkdirSync(DIR, { recursive: true });
let chromium;
try { ({ chromium } = await import("playwright")); } catch (e) { const m = await import(process.env.PLAYWRIGHT || "playwright"); chromium = m.chromium || (m.default && m.default.chromium); }
const mime = { ".ogg": "audio/ogg", ".html": "text/html", ".glb": "model/gltf-binary", ".jpg": "image/jpeg", ".png": "image/png", ".js": "text/javascript", ".json": "application/json", ".wasm": "application/wasm" };
const srv = http.createServer((q, r) => {
  let f = path.join(WEB, decodeURIComponent(q.url.split("?")[0]));
  if (f.endsWith(path.sep) || f === WEB) f = path.join(WEB, "konto.html");
  fs.readFile(f, (e, d) => { if (e) { r.statusCode = 404; r.end(); return; } r.setHeader("Content-Type", mime[path.extname(f)] || "application/octet-stream"); r.end(d); });
}).listen(0);
process.on("uncaughtException", e => console.log("[feel-test]", String(e).slice(0, 300)));
const port = srv.address().port;
const browser = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const ctx = await browser.newContext({ viewport: { width: +(process.env.VW || 960), height: +(process.env.VH || 540) } });
// TIER=high|ultra boots at that graphics tier (switching later with applyTier skips what only boot builds, such as the reflection map)
if (process.env.TIER) await ctx.addInitScript(t => { try { localStorage.setItem("konto.tier", t); localStorage.setItem("konto.tierPicked", "1"); } catch (e) {} }, process.env.TIER);
const page = await ctx.newPage();
page.on("pageerror", e => console.log("[pageerror]", String(e).slice(0, 200)));
await page.route("**/three.min.js", r => r.fulfill({ path: path.join(VENDOR, "three.min.js"), contentType: "text/javascript" }));
await page.route("**/GLTFLoader.js", r => r.fulfill({ path: path.join(VENDOR, "GLTFLoader.js"), contentType: "text/javascript" }));
await page.route("**/RGBELoader.js", r => r.fulfill({ path: path.join(VENDOR, "RGBELoader.js"), contentType: "text/javascript" }));
await page.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
const wait = ms => page.waitForTimeout(ms), ev = (f, a) => page.evaluate(f, a);
await page.goto(`http://localhost:${port}/konto.html${process.env.QS ?? "?persist=0&perf=0"}`, { waitUntil: "commit" });
for (let i = 0; i < 120; i++) { try { if (/titleup/.test(await ev(() => document.body.className))) break; } catch (e) {} await wait(5000); }
console.log("title"); fs.writeFileSync(path.join(DIR, "state"), "title");

let bad = 0;
const ok = (name, pass, got) => { if (!pass) bad++; console.log((pass ? "  ok  " : "  FAIL ") + name + "  " + JSON.stringify(got)); };
page.on("pageerror", () => bad++);
const shot = async name => { if (process.env.SHOTS) try { await page.screenshot({ path: path.join(DIR, name + ".png"), timeout: 120000 }); console.log("saved " + name); } catch (e) { console.log("no shot " + name); } };
const waitFor = async (f, n = 40) => { for (let i = 0; i < n; i++) { if (await ev(f)) return true; await wait(500); } return false; };

const foot = await ev(() => {
  setTitle(false); title.on = false; story.step = "free"; cut.active = false; runCheat("GOTOKONTO"); setPaused(false);
  const R = {}, P = player, dt = 1 / 60; P.mode = "walk"; P.placed = true; if (P.obj) P.obj.visible = true;
  const x0 = P.pos.x, z0 = P.pos.z;
  const up = () => { for (const k in keys) keys[k] = false; };
  const put = () => { up(); placeSeiko(new THREE.Vector3(x0, 0, z0)); yaw = Math.PI; P.yaw = P.targetYaw = 0; pitch = -0.18; for (let i = 0; i < 60; i++) updateWalk(dt); };
  const run = (d, T, each) => { for (let t = 0; t < T - 1e-9;) { updateWalk(d); clock += d; t += d; if (each) each(t); } };
  const first = (T, test) => { let at = 0; run(dt, T, t => { if (!at && test()) at = t; }); return at; };
  put(); keys.KeyW = true; keys.ShiftLeft = true; R.toRun = first(1.5, () => P.speed > FEEL.RUN * 0.9);
  const q = P.pos.clone(); up(); R.toStop = first(1, () => P.speed < 0.05); R.slide = P.pos.distanceTo(q);
  R.trail = [30, 60, 144, 0].map(fps => { put(); keys.KeyW = keys.ShiftLeft = true; run(dt, 2.5); const a = []; for (let i = 0; i < 90; i++) { const d = fps ? 1 / fps : i % 2 ? 1 / 90 : 1 / 28; updateWalk(d); clock += d; a.push(Math.hypot(camera.position.x - P.pos.x, camera.position.z - P.pos.z)); } return [Math.min(...a), Math.max(...a)]; });
  put(); FEEL.turn(200, 0); updateWalk(dt); const d = new THREE.Vector3(); camera.getWorldDirection(d); R.turnLag = Math.abs(Math.sin(Math.atan2(-d.x, -d.z) - yaw));
  pitch = 0.9; run(dt, 0.5); camera.getWorldDirection(d); R.lookUp = Math.asin(d.y);
  put(); FEEL.jump(); let top = 0; run(dt, 1, () => { top = Math.max(top, P.obj.position.y - P.pos.y); }); R.jump = top; R.landed = Math.abs(P.obj.position.y - P.pos.y);
  // a wall long enough to run along for two seconds, so not the pier of a viaduct or a statue's plinth
  const pier = (x, z) => solids.some(b => b && (b.pier || b.furniture) && Math.hypot(b.c[0] - x, b.c[1] - z) < Math.max(b.size[0], b.size[1]) * 0.75 + 1);
  let wall = null; for (let a = 0; a < 6.28 && !wall; a += 0.2) for (let r = 2; r < 40; r += 0.5) if (insideBuilding(x0 + Math.sin(a) * r, z0 + Math.cos(a) * r, 0.5)) { if (!pier(x0 + Math.sin(a) * r, z0 + Math.cos(a) * r)) wall = [a, r]; break; }
  R.wall = wall; if (wall) { put(); P.pos.x += Math.sin(wall[0]) * (wall[1] - 3); P.pos.z += Math.cos(wall[0]) * (wall[1] - 3); yaw = wall[0] + Math.PI + 0.9; keys.KeyW = keys.ShiftLeft = true; run(dt, 2); R.along = P.speed; R.inWall = insideBuilding(P.pos.x, P.pos.z, 0.3);
    yaw = wall[0]; up(); run(dt, 1); R.camInWall = insideBuilding(camera.position.x, camera.position.z, 0.1, camera.position.y); }
  // along a row of shopfronts both ways, and with his back to one: nothing of what the camera leaves out may be in a window
  const rows = window.ShopLife ? ShopLife.fronts().filter((q, i, l) => i % Math.ceil(l.length / 12) === 0) : []; R.fronts = 0; R.cut = 0; R.near = 9; up();
  for (const q of rows) for (const t of [1.45, -1.45, 2.4, Math.PI, 0.4]) { const s = Math.sin(q.ry), c = Math.cos(q.ry); let o = 0.5; while ((insideBuilding(q.x + s * o, q.z + c * o, 0.35) || ShopLife.hits(q.x + s * o, q.z + c * o, 0.35, q.y + 1)) && o < 2) o += 0.05;
    P.pos.set(q.x + s * o, world.surfaceY(q.x + s * o, q.z + c * o), q.z + c * o); P.speed = 0; yaw = q.ry + t; pitch = 0; FEEL.lookIdle = 0; for (let i = 0; i < 60; i++) FEEL.walkCam(dt);
    R.fronts++; camera.updateMatrixWorld(true); R.near = Math.min(R.near, camera.near); let bad = wallAt(camera.position.x, camera.position.z, 0.02, camera.position.y);
    for (const a of [-1, 1]) for (const b of [-1, 1]) { const v = new THREE.Vector3(a, b, -1).unproject(camera); bad = bad || wallAt(v.x, v.z, 0, v.y); } if (bad) { R.cut++; (R.cutAt = R.cutAt || []).push([Math.round(q.x), Math.round(q.z), t, +camera.near.toFixed(2)]); } }
  put(); return R;
});
ok("a run is reached quickly", foot.toRun > 0.05 && foot.toRun < 0.35, foot.toRun);
ok("letting go is a short step, not a slide or a freeze", foot.toStop > 0.05 && foot.toStop < 0.4 && foot.slide > 0.1 && foot.slide < 0.9, [foot.toStop, foot.slide]);
const flat = foot.trail.flat(); ok("the camera trail is the same at 30, 60, 144 and uneven fps", Math.max(...flat) - Math.min(...flat) < 0.12, foot.trail);
ok("the mouse turns the view in the same frame", foot.turnLag < 1e-3, foot.turnLag);
ok("the camera can look up at the towers", foot.lookUp > 0.85, foot.lookUp);
ok("a jump rises and lands", foot.jump > 0.4 && foot.landed < 0.02, [foot.jump, foot.landed]);
if (foot.wall) { ok("he runs along a wall and not into it", foot.along > 1.5 && !foot.inWall, foot.along); ok("the camera stays out of the wall", !foot.camInWall, null); }
if (foot.fronts) ok("beside a shopfront no window is cut open by the camera", foot.cut <= foot.fronts * 0.03, [foot.cut, foot.fronts, foot.cutAt]);

// the mouse: taken by a click, given back to the menu, taken again
await waitFor(() => document.elementFromPoint(480, 270) === renderer.domElement);      // the title has faded out
await page.mouse.click(480, 270);
ok("a click gives the mouse to the camera", await waitFor(() => FEEL.locked()), await ev(() => FEEL.state()));
const y0 = await ev(() => yaw); await page.mouse.move(700, 270, { steps: 4 }); await wait(500);
ok("moving it turns the view with no button held", Math.abs(await ev(() => yaw) - y0) > 0.05, await ev(() => yaw) - y0);
await shot("01_on_foot");
await ev(() => setPaused(true)); ok("the menu gets the cursor back", await waitFor(() => !FEEL.locked()), null); await ev(() => setPaused(false));
await page.keyboard.press("KeyW"); ok("and the game takes it again", await waitFor(() => FEEL.locked()), await ev(() => FEEL.state()));

const car = await ev(() => {
  const R = {}, dt = 1 / 60, at = player.pos.clone(); for (const k in keys) keys[k] = false;
  runCheat("SPORTS"); const c = drive.car; R.kind = CAR_KINDS[c.kind].name;
  const put = (x, z, a, v) => { c.pos.set(x, world.surfaceY(x, z) + 0.06, z); c.yaw = a; c.speed = v; c.vel = new THREE.Vector2(Math.sin(a) * v, Math.cos(a) * v); c.dynamics = null; c.dmg = null; c.crashCool = 0; yaw = a + Math.PI; FEEL.lookIdle = 9; for (let i = 0; i < 2; i++) updateDrive(dt); };
  const go = n => { for (let i = 0; i < n; i++) { updateDrive(dt); clock += dt; } };
  put(at.x, at.z, 0, 0); keys.KeyW = true; go(180); R.speed3s = c.speed; R.camDist = camera.position.distanceTo(c.pos);
  put(at.x, at.z, 0, 12); keys.KeyW = false; keys.KeyD = true; go(60); R.turned = c.yaw; keys.KeyD = false; go(30); R.rate = c.steerRate;
  R.behind = Math.abs(Math.sin(yaw - c.yaw - Math.PI));
  let w = null; for (let a = 0; a < 6.28 && !w; a += 0.2) for (let r = 8; r < 40; r += 0.5) if (insideBuilding(at.x + Math.sin(a) * r, at.z + Math.cos(a) * r, 1.2)) { w = [a, r]; break; }
  if (w) { R.scrape = []; for (const off of [-1.3, -1.15, 1.15, 1.3]) { put(at.x + Math.sin(w[0]) * (w[1] - 4), at.z + Math.cos(w[0]) * (w[1] - 4), w[0] + off, 14); go(70); R.scrape.push(Math.hypot(c.vel.x, c.vel.y)); } }
  // on the street as it is drawn: a car and a motorbike, wheels neither in the tarmac nor hopping off it (off: the average; it eases over a kerb)
  const ride = n => { let sum = 0, hop = 0, last = null, top = 0; for (let i = 0; i < n; i++) { const v = drive.car; updateDrive(dt); clock += dt; if (drive.car !== v) return { fell: i }; const g = world.footY(v.pos.x, v.pos.z, v.pos.y); if (i > 30) { sum += Math.abs(v.pos.y - g); if (last !== null) hop = Math.max(hop, Math.abs(v.pos.y - last)); } last = v.pos.y; top = Math.max(top, v.speed); } return { off: sum / (n - 31), hop, top }; };
  for (const k in keys) keys[k] = false; put(at.x, at.z, 0, 0); keys.KeyW = true; R.carRide = ride(150);
  keys.KeyW = false; drive.car = null; placeSeiko(at.clone()); runCheat("BIKE"); if (drive.car) { drive.car.pos.set(at.x, world.footY(at.x, at.z) + 0.06, at.z); drive.car.yaw = 0; yaw = Math.PI; keys.KeyW = true; R.bikeRide = ride(150); R.bikeDown = drive.car ? drive.car.downT > 0 : true; } keys.KeyW = false;
  if (player.down > 0) { player.down = 0; }
  drive.car = c; put(at.x, at.z, 0, 0); keys.KeyW = true; go(120); keys.KeyD = true; go(14); keys.KeyD = false; return R;
});

ok("a sports car pulls away", car.speed3s > 13, car.speed3s);
ok("the camera keeps its distance at speed", car.camDist > 5 && car.camDist < 12, car.camDist);
ok("it corners on a held key and runs straight once let go", car.turned > 0.5 && Math.abs(car.rate) < 0.15, [car.turned, car.rate]);
if (car.scrape) ok("a wall met at a slant is scraped along", Math.max(...car.scrape) > 8 && Math.min(...car.scrape) > 3, car.scrape);
ok("the car rides on the street as it is drawn", car.carRide.off < 0.12 && car.carRide.hop < 0.15, car.carRide);
ok("so does a motorbike, and it stays up", car.bikeRide && !car.bikeDown && car.bikeRide.off < 0.12 && car.bikeRide.top > 8, car.bikeRide);
await wait(process.env.SHOTS ? 15000 : 1000); await shot("02_driving");
await ev(() => { paused = false; for (const k in keys) keys[k] = false; drive.car = null; drive.shake = 0; document.body.classList.remove("driving"); player.obj.visible = true; placeSeiko(player.pos.clone()); });

const room = await ev(() => {
  const s = shops.list.find(x => interiorSupports(x) && !interiorLevels(x)); if (!s) return null;
  enterShop(s); if (!interior.active) return { brand: s.brand, entered: false };
  const R = { brand: s.brand, entered: true, out: 0, jump: 0 }, dt = 1 / 60; let last = null; interior.card = null;
  for (const turn of [0, 1.6, 3.1, 4.7]) { yaw += turn; for (let i = 0; i < 20; i++) updateWalk(dt); last = null; keys.KeyW = true;
    for (let i = 0; i < 90; i++) { updateWalk(dt); const p = camera.position.clone(), q = p.clone(); interiorClampCam(q); if (p.distanceTo(q) > 0.01) R.out++; if (last) R.jump = Math.max(R.jump, p.distanceTo(last)); last = p; } keys.KeyW = false; }
  return R;
});
if (room) ok("indoors the camera stays in the room and never jumps", room.entered && room.out === 0 && room.jump < 0.4, room);
await wait(3000); await shot("03_indoors");
console.log(bad ? bad + " failed" : "all passed");
await browser.close(); srv.close(); process.exit(bad ? 1 : 0);
