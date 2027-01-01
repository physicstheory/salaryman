// Stations: Tōkonto Central and the city stations are built, every shop, floor and platform door can be walked to from the street, the trains
// come, open up and go, and the whole hall stays within its weight.
//   PLAYWRIGHT=<path> node Game/tools/station-test.cjs [folder for pictures] [only these pictures, as a pattern]
// Runs on the shops' small bench page (shops-test.html) plus the station script, not the whole game.
const fs = require("node:fs"), path = require("node:path"), http = require("node:http"), assert = require("node:assert/strict"), { chromium } = require(process.env.PLAYWRIGHT || "playwright");
const web = path.resolve(__dirname, "../../Web"), vendor = path.resolve(__dirname, "../vendor"), shots = process.argv[2], only = new RegExp(process.argv[3] || "."), errors = [];
const types = { ".html": "text/html", ".js": "text/javascript", ".jpg": "image/jpeg", ".png": "image/png", ".json": "application/json" };
const page = () => fs.readFileSync(path.join(__dirname, "shops-test.html"), "utf8") + `<script>${fs.readFileSync(path.join(__dirname, "station-bench.js"), "utf8")}</script><script src="/vendor/GLTFLoader.js"></script><script src="/game/lib/meshopt_decoder.js"></script><script src="/game/foundry-hook.js"></script><script src="/game/station-city.js"></script>`;
const server = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split("?")[0]); if (u === "/") { r.writeHead(200, { "Content-Type": "text/html" }); return r.end(page()); } const f = u.startsWith("/vendor/") ? path.join(vendor, u.slice(8)) : path.join(web, u); fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { "Content-Type": types[path.extname(f)] || "application/octet-stream" }); r.end(d); }); });
// [name, station, camera x y z, looking at x y z]
const VIEWS = [
  ["central-dome", 0, 1.6, 1.7, 57.2, -2, 6.4, 40], ["central-dome-up", 0, 2, 7.6, 56, 0, 20, 44], ["central-hall-1f", 0, 1.5, 1.8, 35, -3, 2.6, 8], ["central-foodhall", 0, -19.5, 1.75, 57, -24, 1.6, 38], ["central-arcade", 0, 28.6, 1.75, 32, 31, 1.9, 14],
  ["central-gates", 0, 3, 7.9, 17, -1, 8.3, 2], ["central-concourse", 0, 15, 7.8, 6.6, -6, 8.0, -12], ["central-trainhall", 0, 3.5, 14.2, 4.8, -4, 8.5, -34], ["central-platform", 0, 15.6, 7.7, -10, 21, 8.3, -40], ["central-platform-door", 0, 9.9 - 6, 7.6, -14, 8.2, 7.0, -21],
  ["central-restaurants", 0, -28, 13.8, 46, -19, 14.0, 20], ["central-restaurants-2", 0, 15, 13.9, 57, 27, 14, 40],
  ["city-hall", 1, 2, 1.9, 28.5, -2, 3.6, 4], ["city-shops", 1, -12, 1.8, 24, -20, 1.9, 6], ["city-gates", 1, 4, 6.9, 7, -1, 6.9, -8], ["city-platform", 1, -14, 6.7, -14.6, 6, 6.5, -20],
  ["city2-hall", 2, 2, 1.9, 28.5, -2, 3.6, 4], ["city2-platform", 2, 14, 6.7, -14.2, -6, 6.6, -21], ["city3-hall", 3, 2, 1.9, 28.5, -2, 3.6, 4], ["city3-gates", 3, 4, 6.9, 7, -1, 6.9, -8]
];
(async () => {
  await new Promise(r => server.listen(0, "127.0.0.1", r));
  const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
  try {
    const p = await browser.newPage({ viewport: { width: 1120, height: 630 } }); p.on("pageerror", e => errors.push(String(e))); p.on("console", m => { if (/StationMall|StationCity/.test(m.text()) && m.type() === "warning") console.log(m.text()); }); p.setDefaultTimeout(240000);
    await p.goto(`http://127.0.0.1:${server.address().port}/`);
    const NAMES = ["Tōkonto Central", "Shirogane", "Hamaura", "Kitano"], use = process.argv[3] ? [...new Set(VIEWS.filter(v => only.test(v[0])).map(v => v[1]))] : [0, 1, 2, 3], looks = new Set();
    for (const i of use) {
      const r = await p.evaluate(([n, central]) => bench.build(n, central), [NAMES[i], !i]); assert.ok(r.city, `${NAMES[i]} fell back to the plain station: ${JSON.stringify(r.errors)}`);
      if (i) looks.add(r.look); const a = await p.evaluate(i => bench.audit(i), NAMES[i]); console.log(NAMES[i], JSON.stringify(r.rep), a.ok ? "all reachable" : "NOT REACHABLE " + a.bad.slice(0, 12).join(" | ") + " of " + a.bad.length);
      assert.ok(a.ok, `${NAMES[i]}: cannot be walked to: ${a.bad.length}`); assert.ok(r.rep.tris < (i ? 700000 : 2000000) && r.rep.draws < 320, `${NAMES[i]} is too heavy: ${JSON.stringify(r.rep)}`); assert.ok(r.rep.atlas[0] <= r.rep.atlas[1] && r.rep.atlas[2] <= r.rep.atlas[3], `${NAMES[i]}: its sign sheet is full`);
    }
    const tr = await p.evaluate(n => bench.trains(n), NAMES[use[0]]); assert.ok(tr.models >= 2, "no trains: " + JSON.stringify(tr)); assert.ok(tr.came && tr.left && tr.opened, "trains do not come and go: " + JSON.stringify(tr));
    if (shots) for (const v of VIEWS) { if (!only.test(v[0])) continue; const s = await p.evaluate(([v, n]) => bench.shot(v, n), [v, NAMES[v[1]]]); fs.mkdirSync(shots, { recursive: true }); fs.writeFileSync(path.join(shots, v[0] + ".jpg"), Buffer.from(s.url.split(",")[1], "base64")); console.log(v[0], s.calls, "draws", Math.round(s.tris / 1000) + "k triangles"); }
    const e = await p.evaluate(() => StationCity.errors.concat(StationMall.errors).filter(e => !/^no [a-zA-Z]+$/.test(e))); assert.deepEqual(e, []); assert.deepEqual(errors, []);
    console.log("PASS", use.length, "stations");
  } finally { if (errors.length) console.log(errors.slice(0, 5)); await browser.close(); server.close(); }
})().catch(e => { console.error("FAIL", e.message); process.exit(1); });
