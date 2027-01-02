// The outside of the international airport on a bench: three terminals, the forecourt, roads, car parks and yard, built and photographed in seconds.
//   PLAYWRIGHT=<path> node Game/tools/airport-grounds-test.cjs [folder for pictures] [only these pictures, as a pattern]
// The airport in the whole game: airporttest.mjs.
const fs = require("node:fs"), path = require("node:path"), http = require("node:http"), assert = require("node:assert/strict"), { chromium } = require(process.env.PLAYWRIGHT || "playwright");
const web = path.resolve(__dirname, "../../Web"), vendor = path.resolve(__dirname, "../vendor"), shots = process.argv[2], only = new RegExp(process.argv[3] || "."), errors = [];
const types = { ".html": "text/html", ".js": "text/javascript", ".jpg": "image/jpeg", ".png": "image/png", ".json": "application/json" };
const page = () => fs.readFileSync(path.join(__dirname, "shops-test.html"), "utf8") + `<script>${fs.readFileSync(path.join(__dirname, "station-bench.js"), "utf8")}</script><script src="/game/station-city.js"></script><script src="/game/airport-city.js"></script><script src="/game/airport-grounds.js"></script>`;
const server = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split("?")[0]); if (u === "/") { r.writeHead(200, { "Content-Type": "text/html" }); return r.end(page()); } const f = u.startsWith("/vendor/") ? path.join(vendor, u.slice(8)) : path.join(web, u); fs.readFile(f, (e, b) => { r.writeHead(e ? 404 : 200, { "Content-Type": types[path.extname(f)] || "application/octet-stream" }); r.end(e ? "" : b); }); });
// [name, camera x y z, looking at x y z]
const VIEWS = [
  ["avenue", 3, 1.9, 470, 0, 12, 320], ["front", -70, 5, 372, 10, 11, 320], ["kerb", -60, 1.8, 338, 40, 7, 322], ["door", 14, 2, 336, -1, 5, 319], ["aerial", 420, 190, 720, -40, 0, 300], ["wing-tip", 190, 2, 350, 130, 22, 310], ["apron", 70, 6, 130, -10, 9, 250], ["apron-air", -260, 90, 20, 60, 0, 290],
  ["parks", -250, 26, 560, -60, 2, 440], ["ring", 120, 1.8, 391, -60, 6, 330], ["depot", 860, 14, 300, 1100, 4, 225], ["tower", -380, 2, 346, -280, 45, 284], ["rail", 200, 3, 350, 120, 8, 312], ["t3", 470, 6, 380, 590, 12, 320]
];
(async () => {
  await new Promise(r => server.listen(0, "127.0.0.1", r));
  const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
  try {
    const p = await browser.newPage({ viewport: { width: 1120, height: 630 } }); p.on("pageerror", e => errors.push(String(e)));
    await p.goto(`http://127.0.0.1:${server.address().port}/`);
    const rep = await p.evaluate(() => {
      const G = window.G = new THREE.Group(); scene.add(G); const solids = window.SOL = []; AirportCity.outside({ big: true, sx: 3460 }, G, (x, z, w, d, h) => solids.push([x, z, w, d, h]));
      scene.background = new THREE.Color(0x9cc4e6); scene.fog = null; const s = new THREE.DirectionalLight(0xfff2dc, 2.6); s.position.set(260, 340, 420); scene.add(s); scene.add(new THREE.HemisphereLight(0xbfd8f0, 0x8a8676, 0.9)); const base = new THREE.Mesh(new THREE.PlaneGeometry(5000, 5000), new THREE.MeshStandardMaterial({ color: 0x8a9a62 })); base.rotation.x = -Math.PI / 2; scene.add(base);
      const ap = new THREE.Mesh(new THREE.PlaneGeometry(1560, 125), new THREE.MeshStandardMaterial({ color: 0xb4b2a8 })); ap.rotation.x = -Math.PI / 2; ap.position.set(0, 0.05, 190); scene.add(ap); camera.far = 4000; camera.near = 0.5; camera.updateProjectionMatrix(); return Object.assign(AirportCity.outReport(G), { solids: solids.length });
    });
    console.log(JSON.stringify(rep));
    // nobody may be walled in: the doors, the crossings, the car parks' roads and the school's opening are clear
    const clear = await p.evaluate(() => [[0, 322], [-560, 322], [560, 322], [0, 333], [90, 374], [-150, 420], [150, 500], [-540, 420], [540, 420], [900, 240], [900, 262], [1290, 240], [1350, 262]].filter(q => SOL.some(s => Math.abs(q[0] - s[0]) < s[2] / 2 + 0.4 && Math.abs(q[1] - s[1]) < s[3] / 2 + 0.4))); assert.deepEqual(clear, [], "blocked");
    assert.ok(rep.bays > 1000, "car parks are large"); assert.ok(rep.draws < 420 && rep.tris < 900000, "too heavy"); assert.ok(rep.atlas[0] <= rep.atlas[1], "the sheet of signs is full");
    if (shots) { fs.mkdirSync(shots, { recursive: true }); await p.evaluate(() => { renderer.render(scene, camera); return new Promise(r => setTimeout(r, 2500)); }); for (const v of VIEWS) { if (!only.test(v[0])) continue; const s = await p.evaluate(v => { camera.position.set(v[1], v[2], v[3]); camera.lookAt(v[4], v[5], v[6]); renderer.render(scene, camera); return renderer.domElement.toDataURL("image/jpeg", 0.9); }, v); fs.writeFileSync(path.join(shots, v[0] + ".jpg"), Buffer.from(s.split(",")[1], "base64")); } }
    assert.deepEqual(errors, []); console.log("PASS");
  } finally { if (errors.length) console.log(errors.slice(0, 5)); await browser.close(); server.close(); }
})().catch(e => { console.error("FAIL", e.message); process.exit(1); });
