// The international airport's halls: each terminal's landside hall and its concourse of gates are built, everything in them can be walked to, and
// they stay within their weight.
//   PLAYWRIGHT=<path> node Game/tools/airport-hall-test.cjs [folder for pictures] [only these pictures, as a pattern] [terminal 1-3]
// Runs on the shops' small bench page, not the whole game (seconds, not minutes). The whole airport in the game: airporttest.mjs.
const fs = require("node:fs"), path = require("node:path"), http = require("node:http"), assert = require("node:assert/strict"), { chromium } = require(process.env.PLAYWRIGHT || "playwright");
const web = path.resolve(__dirname, "../../Web"), vendor = path.resolve(__dirname, "../vendor"), shots = process.argv[2], only = new RegExp(process.argv[3] || "."), errors = [];
const types = { ".html": "text/html", ".js": "text/javascript", ".jpg": "image/jpeg", ".png": "image/png", ".json": "application/json" };
const page = () => fs.readFileSync(path.join(__dirname, "shops-test.html"), "utf8") + `<script>${fs.readFileSync(path.join(__dirname, "station-bench.js"), "utf8")}</script><script src="/vendor/GLTFLoader.js"></script><script src="/game/lib/meshopt_decoder.js"></script><script src="/game/foundry-hook.js"></script><script src="/game/station-city.js"></script><script src="/game/airport-city.js"></script>`;
const server = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split("?")[0]); if (u === "/") { r.writeHead(200, { "Content-Type": "text/html" }); return r.end(page()); } const f = u.startsWith("/vendor/") ? path.join(vendor, u.slice(8)) : path.join(web, u); fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { "Content-Type": types[path.extname(f)] || "application/octet-stream" }); r.end(d); }); });
// [name, hall (0 landside, 1 airside), camera x y z, looking at x y z]
const VIEWS = [
  ["arrivals", 0, 2, 1.8, 31, -6, 2.6, 4], ["arrivals-doors", 0, 14, 1.8, 1, -4, 2.4, -15], ["arrivals-desks", 0, -10, 1.8, 12, -40, 2, 27],
  ["departures", 0, 24, 9.6, 22.5, -12, 9.5, -6], ["departures-wide", 0, 20, 14.2, -3, -14, 9, 24], ["departures-side", 0, -61, 11, -1, 20, 10, 16], ["checkin", 0, -28, 7.7, 20, -36, 8, 4], ["security", 0, 2, 7.8, 1, -2, 8, -14],
  ["platform", 0, -26, 7.7, 25.4, 10, 8, 31], ["lane", 0, 30, 13.7, -12.6, 2, 14, -17.6], ["bridge", 0, 9, 13.8, -12.4, -6, 13, -18], ["flightdeck", 0, 14, 13.8, -27.6, -20, 9, -60], ["roof", 0, 0, 8, 22, 6, 21, 0], ["tree", 0, 20, 7.8, 23, 30, 17, 16],
  ["gates", 1, 6, 1.8, 10, -30, 3, -12], ["gate-seats", 1, -48, 1.8, -5, -62, 2.6, -24], ["belts", 1, 9, 1.8, 2.5, 60, 2, 1], ["dutyfree", 1, 2, 3.4, 13, 0, 3, -18], ["gates-high", 1, -40, 7, 12, 20, 2, -20]
];
(async () => {
  await new Promise(r => server.listen(0, "127.0.0.1", r));
  const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
  try {
    const p = await browser.newPage({ viewport: { width: 1120, height: 630 } }); p.on("pageerror", e => errors.push(String(e))); p.on("console", m => { if (/StationMall|StationCity|AirportCity/.test(m.text()) && m.type() === "warning") console.log(m.text()); }); p.setDefaultTimeout(0);
    await p.goto(`http://127.0.0.1:${server.address().port}/`);
    const terms = process.argv[4] ? [+process.argv[4]] : process.argv[3] ? [1] : [1, 2, 3];
    for (const t of terms) {
      const q = await p.evaluate(t => { const s = { name: "Tōkonto International Airport", brand: "airport", term: t, ap: { big: true, code: "TKO" }, door: [0, 0] }, a = AirportCity.landside(s, "airport:TKO:" + t); interior.rooms["airport:TKO:" + t] = a; const b = AirportCity.airside(a); window.halls = [a, b]; bench.rooms = { 0: a, 1: b }; return { rep: AirportCity.report().filter(r => r.key.startsWith("airport:TKO:" + t)), audit: [AirportCity.audit(a), AirportCity.audit(b)], spots: a.spots.map(s => s.act).concat(b.spots.map(s => s.act)) }; }, t);
      console.log("Terminal", t, JSON.stringify(q.rep)); q.audit.forEach((a, i) => { console.log(i ? "  concourse" : "  hall", a.ok ? "all reachable" : "NOT REACHABLE " + a.bad.slice(0, 14).join(" | ") + " of " + a.bad.length); assert.ok(a.ok, "cannot be walked to: " + a.bad.length); });
      for (const act of ["ticketoffice", "kiosk", "security", "gate", "landside", "rideFrom", "store"]) assert.ok(q.spots.includes(act), "no " + act);
      q.rep.forEach(r => { assert.ok(r.tris < 2600000 && r.draws < 420, "too heavy: " + JSON.stringify(r)); assert.ok(r.atlas[0] <= r.atlas[1] && r.atlas[2] <= r.atlas[3], "a sheet of signs is full: " + r.atlas); });
      if (shots) for (const v of VIEWS) { if (!only.test(v[0])) continue; const s = await p.evaluate(v => bench.shot(v, v[1]), v); fs.mkdirSync(shots, { recursive: true }); fs.writeFileSync(path.join(shots, (terms.length > 1 || t > 1 ? "t" + t + "-" : "") + v[0] + ".jpg"), Buffer.from(s.url.split(",")[1], "base64")); console.log("  " + v[0], s.tris, s.calls); }
    }
    const e = await p.evaluate(() => AirportCity.errors.concat(StationCity.errors, StationMall.errors).filter(e => !/^no [a-zA-Z]+$/.test(e))); assert.deepEqual(e, []); assert.deepEqual(errors, []);
    console.log("PASS", terms.length, "terminals");
  } finally { if (errors.length) console.log(errors.slice(0, 5)); await browser.close(); server.close(); }
})().catch(e => { console.error("FAIL", e.message); process.exit(1); });
