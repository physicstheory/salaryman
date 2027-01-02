// How people move and are built (Web/game/motion.js, body.js) check, in the small viewer page (Web/engine/motion.html), about half a minute:
// feet stay where they are put down, nobody sinks, floats or marches on the spot, Seiko's pace has no seams, builds differ, and it stays cheap.
//   node Game/tools/motion-test.mjs [picture.png]      (PLAYWRIGHT=<path> if it is not installed; OLD=1 measures how it was before)
import fs from "fs"; import http from "http"; import path from "path"; import { fileURLToPath } from "url";
let chromium;
try { ({ chromium } = await import("playwright")); } catch (e) { const m = await import(process.env.PLAYWRIGHT || "playwright"); chromium = m.chromium || m.default.chromium; }
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../.."), MIME = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".jpg": "image/jpeg", ".png": "image/png" };
const srv = http.createServer((q, r) => { const f = path.join(ROOT, decodeURIComponent(q.url.split("?")[0])); fs.readFile(f, (e, b) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { "content-type": MIME[path.extname(f)] || "application/octet-stream" }); r.end(b); }); });
await new Promise(r => srv.listen(0, r));
const browser = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] }), page = await browser.newPage({ viewport: { width: 1200, height: 520 } }), errors = [];
page.on("pageerror", e => errors.push(String(e.stack || e).slice(0, 400)));
page.on("console", m => { const t = m.text(); if (/THREE\.WebGLProgram|THREE\.PropertyBinding|shader error|ERROR: 0:|\[Motion\]|\[Body\]/i.test(t)) errors.push(t.slice(0, 400)); });
let bad = 0; const ok = (name, pass, more) => { console.log((pass ? "ok    " : "FAIL  ") + name + (more !== undefined ? "  (" + more + ")" : "")); if (!pass) bad++; };
await page.goto(`http://localhost:${srv.address().port}/Web/engine/motion.html?seiko&bodies=man_01,salaryman_02,woman_03,officelady_02,boss_akio${process.env.OLD ? "&motion=0&body=0" : ""}`);
await page.waitForFunction("window.__done", null, { timeout: 170000 });
ok("the viewer starts", await page.evaluate("window.__done === true"), await page.evaluate("String(window.__done).slice(0, 300)"));
const r = await page.evaluate(() => {
  const out = {}, B = ["man_01", "salaryman_02", "woman_03", "officelady_02"], foot = (f, s) => { const b = f["_" + s] || f.body.getObjectByName("Bip01_" + s + "_Toe0"); f["_" + s] = b; return b.getWorldPosition(new THREE.Vector3()); };
  const med = l => l.slice().sort((a, b) => a - b)[l.length >> 1], rate = [0.9, 1.15, 1.4, 1.65];
  // while a foot is down, how fast does it slide, as a share of the walker's speed?
  const slide = [], low = [];
  for (const v of rate) { stage(B.map((b, i) => ({ body: b, clip: "walk", sp: v, x: i, seed: 31 + i * 977 }))); step(1);
    const tr = figs.map(() => ({ L: [], R: [] })); for (let k = 0; k < 90; k++) { step(1 / 60); scene.updateMatrixWorld(true); figs.forEach((f, i) => { for (const s of ["L", "R"]) { const p = foot(f, s); tr[i][s].push([p.x, p.y, p.z]); } }); }
    tr.forEach(t => { for (const s of ["L", "R"]) { const P = t[s], m = Math.min(...P.map(p => p[1])), d = []; low.push(m); for (let k = 1; k < P.length; k++) if (P[k][1] < m + 0.012 && P[k - 1][1] < m + 0.012) d.push(Math.hypot(P[k][0] - P[k - 1][0], P[k][2] - P[k - 1][2]) * 60); if (d.length) slide.push(med(d) / v); } }); }
  out.slide = med(slide); out.slideMax = Math.max(...slide); out.toe = [Math.min(...low), Math.max(...low)];
  // soles on the ground, standing
  const lowest = f => { const v = new THREE.Vector3(); let m = 9; f.body.traverse(o => { if (!o.isSkinnedMesh || !/body/i.test(o.material.name) && o.geometry.attributes.position.count < 1500) return; const a = o.geometry.attributes.position; for (let i = 0; i < a.count; i += 2) { v.fromBufferAttribute(a, i); o.boneTransform(i, v); v.applyMatrix4(o.matrixWorld); if (v.y < m) m = v.y; } }); return m; };
  stage(B.map((b, i) => ({ body: b, x: i, seed: 5 + i * 31 }))); step(0.5); scene.updateMatrixWorld(true); out.sole = figs.map(lowest).map(v => +v.toFixed(3));
  // held up: a walker whose way is blocked
  stage([{ body: B[0], clip: "walk", sp: 1.3 }]); step(1); figs[0].sp = 0; step(1); out.halt = [figs[0].halt === true, figs[0].cur === figs[0].acts.idle]; figs[0].sp = 1.3; step(0.6); out.again = figs[0].cur === figs[0].acts.walk;
  // every clip on every body: nothing breaks, and bones that should move do
  const miss = new Set(); let broken = 0; stage(B.map((b, i) => ({ body: b, x: i }))); const names = Object.keys(figs[0].acts); figs.forEach(f => names.forEach(n => { if (!f.acts[n]) { miss.add(n); return; } pedPlay(f, n, 0); f.mixer.update(0.1); f.body.traverse(o => { if (o.isBone && !(Math.abs(o.quaternion.length() - 1) < 0.02)) broken++; }); })); out.names = names.length; out.miss = [...miss]; out.broken = broken;
  const head = n => { stage([{ body: B[0], clip: n }]); const h = figs[0].body.getObjectByName("Bip01_Head"), a = h.getWorldQuaternion(new THREE.Quaternion()); let m = 0; for (let i = 0; i < 20; i++) { step(0.25, 20); scene.updateMatrixWorld(true); m = Math.max(m, a.angleTo(h.getWorldQuaternion(new THREE.Quaternion()))); } return +(m * 57.3).toFixed(1); };
  out.alive = { idle: head("idle"), folded: head("folded"), sit: head("sit"), chatting: head("chatting") };
  // people differ
  const many = []; for (let i = 0; i < 60; i++) { const f = pplFigure(pplLib.ready[i % 2], 1, { seed: i * 7919 + 1, keep: true }); many.push(f); } out.builds = new Set(many.map(f => f.frame ? f.frame.leg.toFixed(3) + f.frame.shoulder.toFixed(3) : "one")).size; out.ways = new Set(many.map(f => (f.gaits || []).map(c => c.name).join() + f.acts.idle.getClip().name)).size;
  out.legs = many.filter(f => f.frame).map(f => f.frame.leg).reduce((a, b) => Math.max(a, b), 0);
  // Seiko from standing to a sprint and back: no joint leaps between two frames
  player.obj.visible = true; stage([]); player.pos.set(0, 0, 0); player.yaw = Math.PI / 2; const J = ["Head", "L_Hand", "R_Hand", "L_Foot", "R_Foot", "Spine1"].map(n => player.obj.getObjectByName("Bip01_" + n)); let prev = null, worst = 0, at = 0; const sl = [];
  for (let k = 0; k < 600; k++) { const t = k / 300; player.speed = 5.4 * (t < 1 ? t : 2 - t); step(1 / 60); scene.updateMatrixWorld(true); const now = J.map(b => b.getWorldPosition(new THREE.Vector3()).sub(player.obj.position)); if (prev) now.forEach((p, i) => { const d = p.distanceTo(prev[i]) * 60; if (d > worst) { worst = d; at = player.speed; } }); prev = now; }
  out.seiko = [+worst.toFixed(1), +at.toFixed(2)];
  for (const v of [1.0, 1.9, 2.6, 4.0, 5.4]) { player.speed = v; step(1); const P = { L: [], R: [] }; for (let k = 0; k < 90; k++) { step(1 / 60); scene.updateMatrixWorld(true); for (const s of ["L", "R"]) { const p = player.obj.getObjectByName("Bip01_" + s + "_Toe0").getWorldPosition(new THREE.Vector3()); P[s].push(p); } } const d = []; for (const s of ["L", "R"]) { const m = Math.min(...P[s].map(p => p.y)); for (let k = 1; k < 90; k++) if (P[s][k].y < m + 0.012 && P[s][k - 1].y < m + 0.012) d.push(Math.hypot(P[s][k].x - P[s][k - 1].x, P[s][k].z - P[s][k - 1].z) * 60 / v); } sl.push(+med(d).toFixed(2)); } out.seikoSlide = sl;
  player.obj.visible = false;
  stage(Array.from({ length: 30 }, (_, i) => ({ body: B[i % 4], clip: "walk", sp: 1.3, x: i % 6, z: i / 6 }))); step(0.3); const t0 = performance.now(); for (let k = 0; k < 120; k++) figs.forEach(f => f.mixer.update(1 / 60)); out.ms = (performance.now() - t0) / 120 / 30;
  return out;
});
if (process.env.OLD) console.log(JSON.stringify(r));
ok("a foot on the ground stays there", r.slide < 0.1 && r.slideMax < 0.25, `slides at ${(r.slide * 100).toFixed(0)}% of walking pace, ${(r.slideMax * 100).toFixed(0)}% at worst`);
ok("soles are on the ground", r.sole.every(v => Math.abs(v) < 0.03), r.sole.join(", ") + " m");
ok("somebody held up stands, then walks on", r.halt[0] && r.halt[1] && r.again);
ok("every pose works on every body", !r.miss.length && !r.broken, r.names + " poses" + (r.miss.length ? ", missing " + r.miss : ""));
ok("nobody is a statue", Object.values(r.alive).every(v => v > 0.8), "head moves " + JSON.stringify(r.alive) + " degrees");
ok("people are built and move differently", r.builds > 50 && r.ways > 25, r.builds + " builds and " + r.ways + " ways of moving in 60 men");
ok("Seiko goes from standing to a sprint and back without a leap", r.seiko[0] < 16, `fastest joint ${r.seiko[0]} m/s, at ${r.seiko[1]} m/s`);
ok("his feet grip at every pace", r.seikoSlide.every(v => v < 0.3), r.seikoSlide.join(", "));
ok("moving a person is cheap", r.ms < 0.25, r.ms.toFixed(3) + " ms each a frame here");
if (process.argv[2]) { await page.evaluate(() => { stage(Array.from({ length: 9 }, (_, i) => ({ body: ["man_01", "woman_03", "salaryman_02", "officelady_02"][i % 4], x: i * 0.85 - 3.4, yaw: 0.15, sp: i % 2 ? 1.3 : 0, clip: ["idle", "walk", "chatting", "walk", "folded"][i % 5], seed: i * 7919 + 77 }))); step(1); figs.forEach((f, i) => { f.holder.position.set(i * 0.85 - 3.4, 0, 0); }); view(0, 1.1, 10, 0, 0.92, 0, 22); }); await page.screenshot({ path: process.argv[2] }); }
ok("no page or shader errors", !errors.length, errors.slice(0, 3).join(" | ") || 0);
await browser.close(); srv.close(); console.log(bad ? bad + " failed" : "how people move: all good"); process.exit(bad ? 1 : 0);
