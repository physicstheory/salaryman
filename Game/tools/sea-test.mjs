// The sea, on a small made-up island, in under a minute and without booting the game:
//   1. the shader and the engine agree: the water drawn at a few thousand places is the water the boats float on, in every weather
//   2. the sea stays above its bed and off the land, and a swell really runs (height, how long between crests)
//   3. moored by a pier it is quiet enough to keep a boat under the deck
//   4. every graphics tier's shaders compile and draw
//   PLAYWRIGHT=<path> node Game/tools/sea-test.mjs [picture folder] [only these views: beach,sea,...]
// With a folder it also saves pictures. Set HEIGHTS=<file of little-endian float32, 640 x 534> to use a real island's heights.
import fs from "fs";
import http from "http";
import path from "path";
import { fileURLToPath } from "url";
const here = path.dirname(fileURLToPath(import.meta.url)), WEB = path.resolve(here, "../../Web"), VENDOR = path.resolve(here, "../vendor");
const OUT = process.argv[2] || null, ONLY = (process.argv[3] || "").split(",").filter(Boolean);
let chromium;
try { ({ chromium } = await import("playwright")); } catch (e) { const m = await import(process.env.PLAYWRIGHT || "playwright"); chromium = m.chromium || (m.default && m.default.chromium); }
// the sky the sea reflects, and the maths that goes with it, straight out of the game
const game = fs.readFileSync(path.join(WEB, "konto.html"), "utf8");
const cut = (a, b) => { const i = game.indexOf(a), j = game.indexOf(b, i); if (i < 0 || j < 0) throw new Error("not in konto.html any more: " + a); return game.slice(i, j); };
const skyCode = cut("const FX_LIN = {", "function makeSky()") + cut("function makeSkyMesh()", "// ---- ") .split("\n}\n")[0] + "\n}\n";
const html = `<!DOCTYPE html><meta charset="utf-8"><style>body{margin:0}</style><canvas id="c"></canvas>
<script src="/vendor/three.min.js"></script><script src="/engine/shigoto.js"></script>
<script>
const Q = new URLSearchParams(location.search), HORIZON = 0xc8d8e4, sunDir = new THREE.Vector3(-0.46, 0.5, 0.55).normalize();
const WORLD_X = 12288, GRID_X = 640, GRID_Z = 534, CELL = WORLD_X / (GRID_X - 1), WORLD_Z = 10240, GROUND_Z = CELL * (GRID_Z - 1);
const gfx = { tier: Q.get("tier") || "high", high: true }, water = { mats: [], t: 0 }, boats = { list: [], t: 0 }, player = { placed: true, pos: new THREE.Vector3() }, world = {};
window.shigoto = { engine: { weather: { state: "clear", cur: {} } } };
const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById("c"), antialias: true, preserveDrawingBuffer: true });
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.outputEncoding = THREE.sRGBEncoding; renderer.toneMappingExposure = 1.04;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(58, 1, 0.3, 30000);
scene.fog = new THREE.Fog(HORIZON, 1500, 14000);
const sunLight = new THREE.DirectionalLight(0xffffff, 0.95), hemiLight = new THREE.HemisphereLight(0xa8c6e0, 0x3a382f, 0.44); scene.add(sunLight, hemiLight);
${skyCode}
const skyDome = makeSkyMesh(); scene.add(skyDome);
const clamp01 = v => Math.min(1, Math.max(0, v)); function windUpdate() {} function waterPatch() {} function updateWater() {} function updateBoats() {}
function waterMaterial() { throw new Error("the old water"); }
function waterGroundAt(H, x, z, i) { return H[i]; } const DEST = { sites: [] };
${cut("function waterHeightTexture()", "function waterMaterial(")}
const perf = {}; let detailTex = null, grainTex = null; function sharpTex(t) { t.anisotropy = 8; return t; } const groundGrain = () => TERRAIN_TEX.tex.sand, groundDetail = groundGrain;
${cut("const GDETAIL_GLSL", "`;")}\`;
${cut("const TERRAIN_TEX = {", "function groundGrain()")}
</script><script src="/game/shore.js"></script><script src="/game/ocean.js"></script>`;
const mime = { ".js": "text/javascript", ".jpg": "image/jpeg", ".png": "image/png" };
const srv = http.createServer((q, r) => {
  const u = decodeURIComponent(q.url.split("?")[0]);
  if (u === "/") { r.setHeader("Content-Type", "text/html"); r.end(html); return; }
  if (u === "/heights") { r.end(process.env.HEIGHTS ? fs.readFileSync(process.env.HEIGHTS) : ""); return; }
  if (u === "/favicon.ico") { r.statusCode = 204; r.end(); return; }
  const f = u.startsWith("/vendor/") ? path.join(VENDOR, u.slice(8)) : path.join(WEB, u);
  fs.readFile(f, (e, d) => { if (e) { r.statusCode = 404; r.end(); return; } r.setHeader("Content-Type", mime[path.extname(f)] || "application/octet-stream"); r.end(d); });
}).listen(0);
const browser = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
let bad = 0;
const check = (ok, what, more) => { console.log((ok ? "  ok    " : "  FAIL  ") + what); if (!ok) { bad++; if (more !== undefined) console.log("        " + JSON.stringify(more).slice(0, 900)); } };

async function open(tier, w, h) {
  const page = await browser.newPage({ viewport: { width: w, height: h } }), errs = [];
  page.on("pageerror", e => errs.push(String(e).slice(0, 600)));
  page.on("console", m => { if (/error|shader|warn/i.test(m.type() + m.text()) && !/swiftshader|GPU stall|ReadPixels/i.test(m.text())) errs.push(m.text().slice(0, 900)); });
  await page.goto(`http://localhost:${srv.address().port}/?tier=${tier}&at=${process.env.AT || 60}`);
  const info = await page.evaluate(async ([w, h]) => {
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
    const H = world.height = new Float32Array(GRID_X * GRID_Z);
    let real = null; try { const r = await fetch("/heights"); const b = await r.arrayBuffer(); if (b.byteLength) real = new Float32Array(b); } catch (e) {}
    if (real) H.set(real);
    else for (let z = 0; z < GRID_Z; z++) for (let x = 0; x < GRID_X; x++) {      // an island with a bay in it, beaches and a headland
      const X = x * CELL - 6100, Z = z * CELL - 5100, a = Math.atan2(Z, X), R = 2900 + 260 * Math.sin(a * 3 + 1) + 120 * Math.sin(a * 7) - 1200 * Math.exp(-Math.pow((a - 1.1) / 0.22, 2));
      const d = R - Math.hypot(X, Z); H[z * GRID_X + x] = d > 0 ? Math.min(60, d * 0.045 + Math.max(0, d - 120) * 0.1) : Math.max(-28, d * 0.035);
    }
    world.urban = new Float32Array(H.length); SHORE.plan(world, null);
    world.sampleHeight = (px, pz) => { const fx = px / CELL, fz = pz / CELL, x = Math.min(GRID_X - 2, Math.max(0, Math.floor(fx))), z = Math.min(GRID_Z - 2, Math.max(0, Math.floor(fz))), u = fx - x, v = fz - z, i = z * GRID_X + x, a = H[i], b = H[i + GRID_X], c = H[i + GRID_X + 1], d = H[i + 1], y = u + v <= 1 ? a + u * (d - a) + v * (b - a) : c + (1 - u) * (b - c) + (1 - v) * (d - c); return world.shoreCell[i] ? SHORE.lift(world, x, z, u, v, y) : y; };
    const root = new THREE.Group(); scene.add(root);
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(WORLD_X * 2.4, WORLD_Z * 2.4, 96, 96), waterMaterial(0, 0, 0, 1, { sea: true }));
    sheet.geometry.rotateX(-Math.PI / 2); sheet.position.set(WORLD_X / 2, 0, WORLD_Z / 2); root.add(sheet); waterPatch(root);
    const GZ = CELL * (GRID_Z - 1), g = new THREE.PlaneGeometry(WORLD_X, GZ, GRID_X - 1, GRID_Z - 1); g.rotateX(-Math.PI / 2); for (let i = 0; i < H.length; i++) g.attributes.position.setY(i, H[i]); g.computeVertexNormals();
    // the game's own ground: sand below two metres, grass above, the shore drawn by game/shore.js
    const col = new Float32Array(H.length * 3), spl = new Float32Array(H.length * 4); for (let i = 0; i < H.length; i++) { const s = H[i] < 1.8; col.set(s ? [0.45, 0.41, 0.3] : [0.16, 0.22, 0.05], i * 3); spl[i * 4] = s ? 1 : 0; }
    g.setAttribute("color", new THREE.BufferAttribute(col, 3)); g.setAttribute("splat", new THREE.BufferAttribute(spl, 4));
    const mat = terrainMaterial(), land = new THREE.Group(), src = g.index.array, rest = []; for (let c = 0; c < src.length / 6; c++) { if (SHORE.has(world, Math.floor(c / (GRID_X - 1)) * GRID_X + c % (GRID_X - 1))) continue; for (let k = 0; k < 6; k++) rest.push(src[c * 6 + k]); }
    land.position.set(WORLD_X / 2, 0, GZ / 2); SHORE.build(world, g, land, mat); g.setIndex(rest); const m0 = new THREE.Mesh(g, mat); m0.receiveShadow = true; land.add(m0); scene.add(land);
    sunLight.position.copy(sunDir).multiplyScalar(2000);
    // the shore nearest a bearing from the middle: [x, z, outward x, z]
    window.coast = (deg, off) => { const ux = Math.cos(deg * Math.PI / 180), uz = Math.sin(deg * Math.PI / 180), s = [0, 0, 0, 1]; for (let r = 5600; r > 300; r -= 4) { const x = 6100 + ux * r, z = 5100 + uz * r; SEA.sea._field(x, z, s); if (s[0] < (off || 0)) return [x, z, ux, uz]; } };
    window.look = (cam, at, o) => { o = o || {}; SEA.force(o.w || "clear"); shigoto.engine.weather.cur = o.w === "storm" ? { cloud: 1, rain: 1 } : { cloud: 0.1, rain: 0 }; SEA.jump = true; water.t = o.t === undefined ? 40 : o.t;
      const e = (o.sun === undefined ? 42 : o.sun) * Math.PI / 180, az = (o.az || 60) * Math.PI / 180; sunDir.set(Math.cos(e) * Math.cos(az), Math.sin(e), Math.cos(e) * Math.sin(az)); sunLight.position.copy(sunDir).multiplyScalar(2000);
      const low = Math.max(0, 1 - Math.max(0, sunDir.y) * 4), u = skyDome.material.uniforms; sunLight.color.setRGB(1, 1 - low * 0.34, 1 - low * 0.62);
      u.zenith.value.setRGB(0.24 - low * 0.06, 0.47 - low * 0.18, 0.71 - low * 0.25); u.horizon.value.setRGB(0.78 + low * 0.1, 0.85 - low * 0.22, 0.89 - low * 0.42); u.glow.value.setRGB(1, 0.92 - low * 0.3, 0.8 - low * 0.52); if (o.w === "storm") { u.zenith.value.setRGB(0.34, 0.38, 0.42); u.horizon.value.setRGB(0.58, 0.62, 0.65); sunLight.intensity = 0.3; } else sunLight.intensity = 0.95; u.cloudOn.value = o.w === "storm" ? 0 : 1; scene.fog.color.copy(u.horizon.value);
      camera.position.set(...cam); camera.lookAt(...at); skyDome.position.set(cam[0], 0, cam[2]); updateWater(0); renderer.render(scene, camera); };
    return { tris: SEA.patch.mesh.geometry.index.count / 3 };
  }, [w, h]);
  await page.waitForFunction(() => skyDome.material.uniforms.cloudOn.value > 0.5 && water.normTex && water.normTex.image && TERRAIN_TEX.ready.value, null, { timeout: 20000 }).catch(() => {});
  return { page, errs, info };
}

const { page, errs, info } = await open("high", OUT ? 1280 : 320, OUT ? 720 : 180);

// ---- 1. the shader's waves against the engine's: the same vertex sums drawn into a float texture and read back
const same = await page.evaluate(() => {
  const N = 64, rt = new THREE.WebGLRenderTarget(N, N, { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), out = {};
  const U = SEA.patch.U, m = new THREE.ShaderMaterial({ defines: { SEA_N: SHIGOTO.SEA_TRAINS }, uniforms: Object.assign({}, U, { at: { value: new THREE.Vector3() } }), depthTest: false,
    vertexShader: "varying vec2 q; void main() { q = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
    fragmentShader: "varying vec2 q; uniform vec3 at; uniform sampler2D tHeightF, tShore; uniform vec2 gridK, gridN;" + SHIGOTO.SEA_GLSL + `void main() {
      vec2 p = at.xy + (floor(q * 64.0) - 32.0) * at.z, huv = (p * gridK + 0.5) / gridN; float depth = -texture2D(tHeightF, huv).r; vec4 s = texture2D(tShore, huv); float amp = seaOpen(depth, s); vec3 off = vec3(0.0);
      vec2 bent = seaBend(p); for (int i = 0; i < SEA_N; i++) { float a = uSeaA[i].x * amp, f = uSeaW[i].z * dot(uSeaW[i].xy, bent) + uSeaA[i].y; off += vec3(uSeaW[i].x * uSeaW[i].w * cos(f), sin(f), uSeaW[i].y * uSeaW[i].w * cos(f)) * a; }
      vec4 b = seaShore(p, depth, s, 0.0); if (b.w > 0.0) off.xz += normalize(s.yz + 1e-5) * b.w; off.y += b.x; gl_FragColor = vec4(off, 1.0); }` });
  const sc = new THREE.Scene(), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m); quad.frustumCulled = false; sc.add(quad);
  const buf = new Float32Array(N * N * 4), d = {}, c = coast(60, 60), places = { open: [6100 + 4700 * c[2], 5100 + 4700 * c[3], 7], shore: [c[0], c[1], 2.5] };
  const tm = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping;
  for (const w of ["clear", "storm"]) for (const k in places) {
    SEA.force(w); SEA.jump = true; water.t = 3721.4; updateWater(0); U.at = undefined; m.uniforms.at.value.set(...places[k]);
    renderer.setRenderTarget(rt); renderer.render(sc, camera); renderer.readRenderTargetPixels(rt, 0, 0, N, N, buf); renderer.setRenderTarget(null);
    let worst = 0, tall = 0;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { SEA.sea._at(places[k][0] + (i - 32) * places[k][2], places[k][1] + (j - 32) * places[k][2], d); const o = (j * N + i) * 4; worst = Math.max(worst, Math.abs(buf[o] - d.ox), Math.abs(buf[o + 1] - d.oy), Math.abs(buf[o + 2] - d.oz)); tall = Math.max(tall, Math.abs(d.oy)); }
    out[w + " " + k] = [+worst.toFixed(4), +tall.toFixed(2)];
  }
  delete U.at; renderer.toneMapping = tm; return out;
});
check(Object.values(same).every(v => v[0] < 0.03 && v[1] > 0.3), "the drawn water and the floated water are the same to 3 cm, calm and storm, offshore and on the beach", same);
if (process.argv.includes("-v")) console.log(same);

// the ground on the shore, rounded off: what the water's shader takes it to be, against what is drawn and stood on (game/shore.js)
const shore = await page.evaluate(() => {
  const N = 64, rt = new THREE.WebGLRenderTarget(N, N, { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), U = SEA.patch.U, buf = new Float32Array(N * N * 4);
  const m = new THREE.ShaderMaterial({ uniforms: { tHeightF: U.tHeightF, gridK: U.gridK, gridN: U.gridN, at: { value: new THREE.Vector3() } }, depthTest: false, vertexShader: "varying vec2 q; void main() { q = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
    fragmentShader: "varying vec2 q; uniform vec3 at; uniform sampler2D tHeightF; uniform vec2 gridK, gridN;" + SHORE.GLSL + "void main() { gl_FragColor = vec4(shoreGround(tHeightF, (at.xy + (floor(q * 64.0) - 32.0) * at.z) * gridK, gridN)); }" });
  const sc = new THREE.Scene(), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m); quad.frustumCulled = false; sc.add(quad); const tm = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping;
  let shader = 0, mesh = 0, lifted = 0;
  for (const a of [60, 150, 240, 330]) { const c = coast(a); m.uniforms.at.value.set(c[0], c[1], 2.3); renderer.setRenderTarget(rt); renderer.render(sc, camera); renderer.readRenderTargetPixels(rt, 0, 0, N, N, buf); renderer.setRenderTarget(null);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = c[0] + (i - 32) * 2.3, z = c[1] + (j - 32) * 2.3; shader = Math.max(shader, Math.abs(buf[(j * N + i) * 4] - world.sampleHeight(x, z))); } }
  for (const t of SHORE.tiles.slice(0, 12)) { const p = t.geometry.attributes.position, I = t.geometry.index.array; for (let k = 0; k < I.length * 0.9; k += 303) { const a = k - k % 3; let x = 0, y = 0, z = 0; for (let v = 0; v < 3; v++) { x += p.getX(I[a + v]) / 3; y += p.getY(I[a + v]) / 3; z += p.getZ(I[a + v]) / 3; } mesh = Math.max(mesh, Math.abs(y - world.sampleHeight(x + t.parent.position.x, z + t.parent.position.z))); } }
  renderer.toneMapping = tm; return { shader: +shader.toFixed(4), mesh: +mesh.toFixed(4), tiles: SHORE.tiles.length };
});
check(shore.tiles > 0 && shore.shader < 0.02 && shore.mesh < 0.05, "the sand that is drawn, stood on and washed over is the same (to " + Math.max(shore.shader, shore.mesh) + " m)", shore);

// ---- 2 and 3
const run = await page.evaluate(() => {
  const r = { ms: 0 }, S = SEA.sea, o = {}, c = coast(60), off = [6100 + 4700 * c[2], 5100 + 4700 * c[3]];
  const follow = (x, z, secs) => { const h = []; for (let t = 0; t < secs; t += 0.25) { S.time = t; h.push(S.sample(x, z, o).y); } const m = h.reduce((a, b) => a + b) / h.length; let ups = 0; for (let i = 1; i < h.length; i++) if (h[i - 1] < m && h[i] >= m) ups++; const sd = Math.sqrt(h.reduce((a, b) => a + (b - m) ** 2, 0) / h.length); return { high: +(4 * sd).toFixed(2), secs: +(secs / ups).toFixed(1), top: +Math.max(...h).toFixed(2), low: +Math.min(...h).toFixed(2) }; };
  for (const w of ["fog", "clear", "storm"]) { SEA.force(w); SEA.jump = true; updateWater(0); r[w] = follow(off[0], off[1], 600); }
  // off a real hull's worth of points: does sample() land on the surface? (the point it reports against the particles round it)
  let miss = 0; const d = {}; for (let i = 0; i < 400; i++) { const px = off[0] + i * 3.3, pz = off[1] - i * 2.1; S._at(px, pz, d); const y = d.oy, x = px + d.ox, z = pz + d.oz; miss = Math.max(miss, Math.abs(S.sample(x, z, o).y - y)); } r.miss = +miss.toFixed(3);
  // the bed: nowhere does a storm trough dig below it in water deeper than a hand, nor the run-up climb far inland
  let dig = 0, climb = 0; for (let a = 0; a < 360; a += 15) { const q = coast(a); for (let k = -40; k < 260; k += 5) for (let t = 0; t < 9; t += 1.1) { S.time = t; const x = q[0] + q[2] * k, z = q[1] + q[3] * k, s = [0, 0, 0, 1], dep = S._field(x, z, s); S._at(x, z, d); if (dep > 0.6) dig = Math.max(dig, -(d.oy + dep)); if (d.oy > -dep && dep < 0) climb = Math.max(climb, -dep); } } r.dig = +dig.toFixed(2); r.climb = +climb.toFixed(2);
  const t0 = performance.now(); for (let i = 0; i < 20000; i++) S.sample(off[0] + i * 0.01, off[1], o); r.us = +((performance.now() - t0) / 20).toFixed(2);
  const p = coast(60, 90); SEA.shelter(p[0], p[1], 130, 0.3); r.pier = follow(p[0], p[1], 300); return r;
});
if (process.argv.includes("-v")) console.log(run);
check(run.clear.high > 1.6 && run.clear.high < 3.4 && run.clear.secs > 5, "a fine day has a real swell offshore: " + run.clear.high + " m, a crest every " + run.clear.secs + " s", run);
check(run.storm.high > run.clear.high * 1.6 && run.fog.high < run.clear.high, "a storm raises it to " + run.storm.high + " m, a still foggy day drops it to " + run.fog.high + " m", run);
check(run.miss < 0.12, "asking for the height at a point lands on the surface (worst " + run.miss + " m, in a storm)");
check(run.dig <= 0 && run.climb > 0.1 && run.climb < 1.4, "no trough digs through the sea bed; the waves run up the sand to " + run.climb + " m", [run.dig, run.climb]);
check(run.pier.top < 1.3, "by a pier in a storm the water tops out at " + run.pier.top + " m (the deck is at 2.1 m)", run.pier);
check(run.us < 12, "one height costs " + run.us + " microseconds");

// ---- pictures
if (OUT) {
  fs.mkdirSync(OUT, { recursive: true });
  const c = await page.evaluate(() => { const c = coast(+(new URLSearchParams(location.search).get("at") || 60), 0), d = coast(55, 0); return { c, d }; });
  const [x, z, u, v] = c.c, off = [6100 + 4900 * u, 5100 + 4900 * v], L = k => [x + u * k, z + v * k];
  const views = {
    beach: [[L(-14)[0], 2.6, L(-14)[1]], [L(40)[0] - v * 55, 0.4, L(40)[1] + u * 55], {}],
    breakers: [[L(30)[0] + v * 30, 3.2, L(30)[1] - u * 30], [L(42)[0] - v * 60, 0.6, L(42)[1] + u * 60], { t: 43 }],
    above: [[L(-60)[0], 46, L(-60)[1]], [L(110)[0] - v * 120, 0, L(110)[1] + u * 120], {}],
    curl: [[L(26)[0] + v * 10, 1.9, L(26)[1] - u * 10], [L(50)[0] - v * 14, 0.9, L(50)[1] + u * 14], { t: 41.5 }],
    sea: [[off[0], 4, off[1]], [off[0] + 60, 2.6, off[1] + 60], {}],
    lee: [[off[0], 3, off[1]], [off[0] - 60, 2.4, off[1] - 30], { t: 47 }],
    dusk: [[off[0], 5, off[1]], [off[0] + 60, 3.4, off[1] + 90], { sun: 5, az: 58 }],
    storm: [[off[0], 6, off[1]], [off[0] + 60, 4, off[1] + 40], { w: "storm" }],
    air: [[off[0], 140, off[1]], [off[0] - 300, 0, off[1] + 260], {}],
    along: [[L(-34)[0], 24, L(-34)[1]], [L(-6)[0] - v * 120, 0, L(-6)[1] + u * 120], {}],
    sand: [[L(-26)[0], 2.4, L(-26)[1]], [L(-14)[0] - v * 20, 0, L(-14)[1] + u * 20], {}],
    shoreline: [[L(-90)[0], 150, L(-90)[1]], [L(-20)[0] - v * 260, 0, L(-20)[1] + u * 260], {}]
  };
  for (const k in views) if (!ONLY.length || ONLY.includes(k)) { await page.evaluate(a => look(...a), views[k]); await page.waitForTimeout(150); await page.evaluate(a => look(...a), views[k]); fs.writeFileSync(path.join(OUT, k + ".jpg"), Buffer.from((await page.evaluate(() => renderer.domElement.toDataURL("image/jpeg", 0.92))).split(",")[1], "base64")); }
}
check(!errs.length, "high: shaders compile and draw (" + Math.round(info.tris / 1000) + "k triangles)", errs);
await page.close();

// ---- 4. the other tiers
if (!ONLY.length) for (const t of ["low", "medium", "ultra"]) {
  const o = await open(t, 320, 180);
  const seen = await o.page.evaluate(() => { const c = coast(60); look([c[0] + c[2] * 300, 4, c[1] + c[3] * 300], [c[0] + c[2] * 400, 2, c[1] + c[3] * 420]); const g = renderer.getContext(), b = new Uint8Array(4); g.readPixels(160, 30, 1, 1, g.RGBA, g.UNSIGNED_BYTE, b); return [...b]; });
  check(!o.errs.length && seen[2] > 8, t + ": shaders compile and draw (" + Math.round(o.info.tris / 1000) + "k triangles)", o.errs.length ? o.errs : seen);
  await o.page.close();
}
await browser.close(); srv.close();
console.log(bad ? bad + " failed" : "all good"); process.exit(bad ? 1 : 0);
