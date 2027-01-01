// Renders the game's own trees (Web/game/foliage.js) into the far-distance atlases: each species from eight directions round it at three heights
// of eye, its colour and its normals. Near you the trees are those models; past a few hundred metres, where one is a few dozen pixels high,
// the game draws these renders of them instead (konto.html, IMPOSTOR). Run it again after changing how a tree grows.
//
//   node Game/tools/bake-foliage.mjs <out-dir>  &&  python3 Game/tools/pack-impostors.py <out-dir>
import http from "http";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { createRequire } from "module";
import { execSync } from "child_process";
const here = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.resolve(here, "../.."), OUT = path.resolve(process.argv[2] || "/tmp/foliage-bake");
fs.mkdirSync(OUT, { recursive: true });
let chromium;
try { ({ chromium } = await import("playwright")); } catch (e) { ({ chromium } = createRequire(path.join(execSync("npm root -g").toString().trim(), "x.js"))("playwright")); }
const srv = http.createServer((q, r) => {
  if (q.url === "/") { r.setHeader("Content-Type", "text/html"); r.end('<script src="/Game/vendor/three.min.js"></script><script src="/Web/game/foliage.js"></script>'); return; }
  fs.readFile(path.join(ROOT, q.url), (e, d) => { if (e) { r.statusCode = 404; r.end(); return; } r.setHeader("Content-Type", "text/javascript"); r.end(d); });
}).listen(0);
const browser = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const page = await browser.newPage();
page.on("pageerror", e => console.log("pageerror", String(e).slice(0, 300)));
await page.goto(`http://localhost:${srv.address().port}/`);
const COLS = 8, ROWS = 3, FR = 320, ELEV = [0, 30, 60], meta = {};
for (const sp of ["sugi", "matsu", "keyaki", "sakura", "momiji", "palm"]) {
  const res = await page.evaluate(({ sp, COLS, ROWS, FR, ELEV }) => {
    const g = FOLIAGE.geometry(sp, 0, 0), p = g.attributes.position; let HW = 0, R = 0;
    for (let i = 0; i < p.count; i++) { const h = Math.hypot(p.getX(i), p.getZ(i)); HW = Math.max(HW, h); R = Math.max(R, Math.hypot(h, p.getY(i) - 0.5)); }
    HW *= 1.03; R *= 1.02;
    const vs = "attribute vec3 color; attribute vec2 aLeaf; varying vec3 vC, vN; void main(){ vC = color * color * 0.92; vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }";
    const mk = fs => new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: "varying vec3 vC, vN; void main(){ " + fs + " }", side: THREE.DoubleSide });
    const M = { col: mk("gl_FragColor = vec4(pow(vC, vec3(1.0 / 2.2)), 1.0);"), nrm: mk("vec3 n = normalize(vN); gl_FragColor = vec4(n * 0.5 + 0.5, 1.0);") };
    const SS = 2, W = FR * COLS, H = FR * ROWS, big = document.createElement("canvas"); big.width = W * SS; big.height = H * SS;
    const r = new THREE.WebGLRenderer({ canvas: big, alpha: true, antialias: false, preserveDrawingBuffer: true }); r.setPixelRatio(1); r.setSize(W * SS, H * SS, false); r.setClearColor(0, 0); r.autoClear = false;
    const scene = new THREE.Scene(), mesh = new THREE.Mesh(g, M.col); scene.add(mesh);
    const cam = new THREE.OrthographicCamera(-HW, HW, R, -R, 0.01, 20), shots = {}, F = FR * SS;
    for (const pass of ["col", "nrm"]) {
      mesh.material = M[pass]; r.setScissorTest(false); r.clear();
      for (let row = 0; row < ROWS; row++) for (let c = 0; c < COLS; c++) {
        const az = c / COLS * Math.PI * 2, el = ELEV[row] * Math.PI / 180;
        cam.position.set(Math.sin(az) * Math.cos(el) * 6, 0.5 + Math.sin(el) * 6, Math.cos(az) * Math.cos(el) * 6); cam.lookAt(0, 0.5, 0); cam.updateMatrixWorld(true);
        r.setScissorTest(true); r.setViewport(c * F, row * F, F, F); r.setScissor(c * F, row * F, F, F); r.render(scene, cam);      // row 0 at the bottom, as texture coordinates count
      }
      const out = document.createElement("canvas"); out.width = W; out.height = H; const x = out.getContext("2d"); x.imageSmoothingQuality = "high"; x.drawImage(big, 0, 0, W, H); shots[pass] = out.toDataURL("image/png");
    }
    r.dispose(); return { shots, R, HW };
  }, { sp, COLS, ROWS, FR, ELEV });
  for (const pass of ["col", "nrm"]) fs.writeFileSync(path.join(OUT, `imp_${sp}_${pass}.png`), Buffer.from(res.shots[pass].split(",")[1], "base64"));
  meta[sp] = { r: +res.R.toFixed(4), hw: +res.HW.toFixed(4), cy: 0.5 }; console.log(sp, JSON.stringify(meta[sp]));
}
fs.writeFileSync(path.join(OUT, "impostors.json"), JSON.stringify({ cols: COLS, rows: ROWS, elev: ELEV, species: meta }, null, 1));
await browser.close(); srv.close();
