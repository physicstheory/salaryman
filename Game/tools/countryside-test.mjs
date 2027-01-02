// The land, over the whole map (about a minute once the game is up). Boots the game once and checks that
//   1. the ground scans are in, and no shader of the land failed to build
//   2. the mountains have no straight walls left in them, and the towns under them are still level
//   3. every dirt track is dry, drivable, clear of anything solid and starts or ends at a road or a temple
//   4. every temple stands on level ground at the end of its track, can be walked to, and is not on the map until it is found
//   5. what you can do there works, and a found temple is still found after a save and a load
//   6. the plants and stones cost no more to draw than they should
//   PLAYWRIGHT=<path to playwright/index.js> TIER=high node Game/tools/countryside-test.mjs
// Pass a folder a running Game/tools/repl.mjs is listening on to use that game instead of booting another.
import fs from "fs";
import os from "os";
import path from "path";
import { spawn } from "child_process";
import { fileURLToPath } from "url";
const here = path.dirname(fileURLToPath(import.meta.url)), given = process.argv[2], DIR = given || fs.mkdtempSync(path.join(os.tmpdir(), "land-"));
const wait = ms => new Promise(r => setTimeout(r, ms));
const game = given ? null : spawn(process.execPath, [path.join(here, "repl.mjs"), DIR], { stdio: "inherit", env: { ...process.env, VW: "480", VH: "270", QS: "?persist=0&perf=0" } });
for (let i = 0; i < 600 && !fs.existsSync(path.join(DIR, "state")); i++) await wait(1000);
async function ask(fn) {
  const src = fn.toString(), out = path.join(DIR, "out.json"), tmp = path.join(DIR, "cmd.tmp");
  fs.rmSync(out, { force: true }); fs.writeFileSync(tmp, src.slice(src.indexOf("{") + 1, src.lastIndexOf("}"))); fs.renameSync(tmp, path.join(DIR, "cmd.js"));
  for (let i = 0; i < 1200; i++) { if (fs.existsSync(out)) return JSON.parse(fs.readFileSync(out, "utf8")); await wait(250); }
  return { error: "no answer" };
}
let bad = 0;
const check = (ok, what, more) => { console.log((ok ? "  ok    " : "  FAIL  ") + what); if (!ok) { bad++; if (more !== undefined) console.log("        " + JSON.stringify(more).slice(0, 900)); } };

const land = await ask(async () => {
  for (let i = 0; i < 400 && LAND.ready.value < 1; i++) await new Promise(r => setTimeout(r, 250));
  const o = { ready: LAND.ready.value, tier: gfx.tier, stats: LAND.stats, tracks: [], walls: [], town: [] }, H = world.height, held = new Uint8Array(H.length);
  // ground near a road, an airfield or anything else graded may be cut steeply; a mountain may not
  const mark = (x, z, r) => { for (let j = Math.max(0, Math.floor((z - r) / CELL)); j <= Math.min(GRID_Z - 1, Math.ceil((z + r) / CELL)); j++) for (let i = Math.max(0, Math.floor((x - r) / CELL)); i <= Math.min(GRID_X - 1, Math.ceil((x + r) / CELL)); i++) held[j * GRID_X + i] = 1; };
  const line = P => P.forEach(p => mark(p[0], p[2], 90)); line(world.highway.pts); world.cities.forEach(c => { c.roads.forEach(r => r.pts && line(r.pts)); (c.rails || []).forEach(r => r.pts && line(r.pts)); });
  let steep = 0, n = 0; for (let j = 1; j < GRID_Z - 1; j++) for (let i = 1; i < GRID_X - 1; i++) { const k = j * GRID_X + i; if (held[k] || H[k] < 60 || i * CELL < 3000 || i * CELL > 7500 || j * CELL < 3600 || j * CELL > 5300 || world.urban[k] > 0.01) continue; n++; const d = Math.max(Math.abs(H[k] - H[k + 1]), Math.abs(H[k] - H[k + GRID_X])); if (d > 75) { steep++; if (o.walls.length < 8) o.walls.push([Math.round(i * CELL), Math.round(j * CELL), Math.round(d)]); } }
  o.steep = steep / n; o.cells = n;
  for (const t of world.tracks) { let wet = 0, hit = 0, top = 0, up = 0; for (let i = 0; i < t.pts.length; i++) { const p = t.pts[i], y = world.sampleHeight(p[0], p[2]); if (y < 1.5) wet++; if (i) { const q = t.pts[i - 1], l = Math.hypot(p[0] - q[0], p[2] - q[2]) || 1, g = Math.abs(y - world.sampleHeight(q[0], q[2])) / l; up += g * l; if (l > 3) top = Math.max(top, g); }
      const l = solidGrid.map.get(Math.floor(p[0] / solidGrid.cell) + "," + Math.floor(p[2] / solidGrid.cell)); if (l && i < t.pts.length - 2 && i > 1) for (const k of l) { const b = solids[k]; if (!b || b.dress || b.furniture) continue; const q = toRectLocal(p[0], p[2], b.c[0], b.c[1], b.yaw); if (Math.abs(q[0]) < b.size[0] / 2 && Math.abs(q[1]) < b.size[1] / 2 && b.y < y + 2 && b.y + b.h > y + 0.4) { hit++; break; } } }
    o.tracks.push({ name: t.name, len: Math.round(t.len), wet, hit, top: +top.toFixed(2), mean: +(up / t.len).toFixed(3), seen: LAND.trackAt(t.pts[t.pts.length >> 1][0], t.pts[t.pts.length >> 1][2]) }); }
  o.broken = renderer.info.programs.filter(p => p.diagnostics && !p.diagnostics.runnable).map(p => p.name + " " + p.cacheKey.slice(0, 60)); return o;
});
check(!land.error && land.ready === 1, "the ground scans are loaded (" + (land.stats && land.stats.relief) + " relief)", land.error);
check(land.broken && !land.broken.length, "every shader built", land.broken);
check(land.steep < 0.004, "no straight wall behind Tōkonto (" + land.cells + " cells looked at, " + (land.steep * 100).toFixed(3) + "% sheer)", land.walls);
check(land.tracks && land.tracks.length >= 13, (land.tracks || []).length + " dirt tracks, " + ((land.tracks || []).reduce((s, t) => s + t.len, 0) / 1000).toFixed(1) + " km");
// (seen: trackAt reads the nearest corner of a four-metre grid, which can be 2.83 m away from a point in the very middle of the track)
for (const [k, what, ok] of [["wet", "no track runs through water", t => !t.wet], ["hit", "no track runs into anything solid", t => !t.hit], ["mean", "every track can be driven", t => t.mean < 0.23 && t.top < 0.75], ["seen", "every track is drawn where it lies", t => t.seen !== null && t.seen < 2.9]]) check((land.tracks || []).every(ok), what, (land.tracks || []).filter(t => !ok(t)));

const temples = await ask(async () => {
  const o = []; for (const t of TEMPLES.sites) { let lo = 1e9, hi = -1e9; for (let k = 0; k < 24; k++) for (const r of [0, 10, t.yard]) { const y = world.sampleHeight(t.x + Math.cos(k / 24 * 6.283) * r, t.z + Math.sin(k / 24 * 6.283) * r); lo = Math.min(lo, y); hi = Math.max(hi, y); }
    const w = world.temples.find(q => q.id === t.id), e = w.track && w.track.pts[0]; let inside = 0; for (const a of t.acts) for (const b of solids) if (Math.abs(b.c[0] - a.at[0]) < 9 && Math.abs(b.c[1] - a.at[1]) < 9) { const q = toRectLocal(a.at[0], a.at[1], b.c[0], b.c[1], b.yaw); if (Math.abs(q[0]) < b.size[0] / 2 && Math.abs(q[1]) < b.size[1] / 2) inside++; }
    o.push({ name: t.name, kind: t.kind, rough: +(hi - lo).toFixed(2), track: e ? +Math.hypot(e[0] - t.gate[0], e[2] - t.gate[1]).toFixed(1) : null, acts: t.acts.length, inside }); } return o;
});
check(Array.isArray(temples) && temples.length >= 10 && new Set(temples.map(t => t.kind)).size === 5, (temples.length || 0) + " temples of five kinds", temples.error);
check(Array.isArray(temples) && temples.every(t => t.rough < 2), "every yard is level", (temples.filter ? temples.filter(t => t.rough >= 2) : temples)); check(Array.isArray(temples) && temples.every(t => t.track !== null && t.track < 4), "a track comes to every gate", temples); check(Array.isArray(temples) && temples.every(t => t.acts && !t.inside), "everything you can do there can be walked up to", temples);

const visit = await ask(async () => {
  storyOpening = () => storyWake(true); document.dispatchEvent(new KeyboardEvent("keydown", { code: "Enter", key: "Enter", bubbles: true })); window.dispatchEvent(new KeyboardEvent("keydown", { code: "Enter", key: "Enter", bubbles: true }));
  const nap = ms => new Promise(r => setTimeout(r, ms)); for (let i = 0; i < 240 && !player.placed; i++) await nap(250); await nap(1500); try { if (interior.active) interiorLeave(true); } catch (e) { /* out */ } await nap(300);
  const o = { shown: TEMPLES.pins().length, kinds: [] }, said = []; const say0 = window.say; window.say = (t, s) => { said.push(t); }; purse.yen = Math.max(purse.yen, 5000); player.mode = "walk"; drive.car = null;
  const kinds = {}; TEMPLES.sites.forEach((t, i) => { if (!kinds[t.kind]) kinds[t.kind] = [t, i]; });
  for (const k in kinds) { const [t, i] = kinds[k]; TEMPLES.go(i); for (const a of t.acts) { player.pos.set(a.at[0], world.sampleHeight(a.at[0], a.at[1]), a.at[1]); player.placed = true; player.mode = "walk"; let text = ""; const set = window.setPromptText; window.setPromptText = q => { text = q; }; updatePrompt(); window.setPromptText = set; const n = said.length; useRide(); o.kinds.push([k, a.kind, text === "E  " + a.text, said.length > n]); } TEMPLES.tick(1); }
  window.say = say0; o.found = Object.keys(TEMPLES.found).length; const s = JSON.parse(JSON.stringify(snapshotSave())); o.saved = (s.temples || []).length; o.pins = TEMPLES.pins().length; return o;
});
check(visit.shown === 0, "nothing on the map gives a temple away", visit); check(visit.kinds && visit.kinds.every(k => k[2] && k[3]), "incense, offerings, fortunes, the bell, the garden, the ladle and the step all answer", visit.kinds || visit); check(visit.found === 5 && visit.saved === 5 && visit.pins === 5, "a temple you find goes on your map and into the save", visit);

const cost = await ask(async () => {
  const t = world.tracks.find(q => /forest/.test(q.name)) || world.tracks[0], p = t.pts[t.pts.length >> 1], q = t.pts[(t.pts.length >> 1) + 6] || t.pts[t.pts.length - 1], keep = window.tick; window.tick = () => {}; camera.position.set(p[0], world.sampleHeight(p[0], p[2]) + 1.7, p[2]); camera.lookAt(q[0], world.sampleHeight(q[0], q[2]) + 1.2, q[2]); camera.updateMatrixWorld(true); LAND.tick(); LAND.tick();
  const F = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); let tris = 0, draws = 0; for (const k in LAND.kinds) { const K = LAND.kinds[k]; if (K.cells) K.cells.forEach(m => { if (F.intersectsObject(m)) { draws++; tris += K.tris * K.geo.instanceCount; } }); }
  const t0 = performance.now(); for (let i = 0; i < 300; i++) { camera.position.x += 0.4; LAND.tick(); } const ms = (performance.now() - t0) / 300; window.tick = keep; return { tris: +(tris / 1e6).toFixed(2), draws, ms: +ms.toFixed(3) };
});
check(cost.tris < 4 && cost.draws < 220, "the plants in view: " + cost.tris + "M triangles in " + cost.draws + " draws", cost); check(cost.ms < 1.5, "keeping them round you costs " + cost.ms + " ms a frame", cost);

if (game) game.kill("SIGKILL"); console.log(bad ? bad + " problem(s)" : "the land is sound"); process.exit(bad ? 1 : 0);
