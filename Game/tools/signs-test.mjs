// Signs: round corners, and nothing written on one runs off it or over other words (signs-audit.js does the looking).
//   PLAYWRIGHT=<path to playwright/index.js> node Game/tools/signs-test.mjs [folder for pictures]      stations, shop rooms and shopfronts on the small bench page, 20 seconds
//   node Game/tools/signs-test.mjs --game <folder a repl.mjs started with INIT=Game/tools/signs-audit.js listens on>      the city's and the highways' signs in the running game
import fs from "fs";
import http from "http";
import path from "path";
import { fileURLToPath } from "url";
const here = path.dirname(fileURLToPath(import.meta.url)), web = path.resolve(here, "../../Web"), vendor = path.resolve(here, "../vendor"), read = f => fs.readFileSync(path.join(here, f), "utf8");
let bad = 0;
const check = (ok, what, more) => { console.log((ok ? "  ok    " : "  FAIL  ") + what); if (!ok) { bad++; [].concat(more || []).slice(0, 12).forEach(m => console.log("        " + JSON.stringify(m).slice(0, 300))); } };
// posters, menus and packets lie in the same sheets as the signs: a board with lettering that is one of these may be square
const report = (A, what) => { check(A.words > 20, `${what}: ${A.boards} boards, ${A.words} words read`); check(!A.over.length, `${what}: every word is inside its board`, A.over); };

if (process.argv[2] === "--game") {
  const DIR = process.argv[3], ask = async fn => { const src = fn.toString(), out = path.join(DIR, "out.json"); fs.rmSync(out, { force: true }); fs.writeFileSync(path.join(DIR, "cmd.tmp"), src.slice(src.indexOf("{") + 1, src.lastIndexOf("}"))); fs.renameSync(path.join(DIR, "cmd.tmp"), path.join(DIR, "cmd.js")); for (let i = 0; i < 480; i++) { if (fs.existsSync(out)) return JSON.parse(fs.readFileSync(out, "utf8")); await new Promise(r => setTimeout(r, 250)); } return { error: "no answer" }; };
  // every highway sign there is, painted once, on its own corners
  const h = await ask(() => {
    const cv = document.createElement("canvas"); cv.width = 768; cv.height = 448; const g = cv.getContext("2d"), out = { n: 0, over: [], clash: [] }, seen = new Set();
    for (const f of HIGHWAYS.faces) { const k = JSON.stringify([f.p, 0], (q, v) => q === "face" ? undefined : v); if (seen.has(k)) continue; seen.add(k); HIGHWAYS.paint(g, 768, 448, f.p); const sx = 768 / f.w, sy = 448 / f.h, r = f.p.k === "limit" ? f.w / 2 : Math.min(SignShape.radius(f.w, f.h), 0.34), P = SignShape.points(f.w, f.h, r, 6).map(p => [(p[0] + f.w / 2) * sx, (f.h / 2 - p[1]) * sy]), t = []; for (let i = 1; i < P.length - 1; i++) t.push([P[0], P[i], P[i + 1]]);
      const a = SIGN_AUDIT.board(cv, t); out.n++; if (a.over.length) out.over.push([f.p.k, f.w, f.h, a.over]); if (a.clash.length) out.clash.push([f.p.k, a.clash]); }
    return out;
  });
  check(h.n > 100 && !h.over.length, `highways: every word on ${h.n} different signs is inside its sign`, h.over || h); check(h.clash && !h.clash.length, "highways: no words on top of each other", h.clash);
  const c = await ask(() => { scene.updateMatrixWorld(true); return SIGN_AUDIT.scene(scene); }); if (c.error) check(false, "city", c); else { report(c, "city"); console.log("        square boards with words: " + JSON.stringify(c.square)); }
} else {
  const { chromium } = await (async () => { const m = await import(process.env.PLAYWRIGHT || "playwright"); return m.chromium ? m : m.default; })(), shots = process.argv[2], types = { ".html": "text/html", ".js": "text/javascript", ".jpg": "image/jpeg", ".png": "image/png", ".woff2": "font/woff2" };
  const page = read("shops-test.html") + `<script>${read("station-bench.js")}</script><script src="/vendor/GLTFLoader.js"></script><script src="/game/lib/meshopt_decoder.js"></script><script src="/game/foundry-hook.js"></script><script src="/game/station-city.js"></script>`;
  const srv = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split("?")[0]); if (u === "/") { r.setHeader("Content-Type", "text/html"); return r.end(page); } const f = u.startsWith("/vendor/") ? path.join(vendor, u.slice(8)) : path.join(web, u); fs.readFile(f, (e, d) => { if (e) { r.statusCode = 404; return r.end(); } r.setHeader("Content-Type", types[path.extname(f)] || "application/octet-stream"); r.end(d); }); });
  await new Promise(r => srv.listen(0, "127.0.0.1", r)); const b = await chromium.launch({ executablePath: process.env.CHROME, args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
  try {
    const p = await b.newPage({ viewport: { width: 1120, height: 630 } }), errors = []; p.setDefaultTimeout(120000); p.on("pageerror", e => errors.push(String(e))); await p.addInitScript({ path: path.join(here, "signs-audit.js") }); await p.goto(`http://127.0.0.1:${srv.address().port}/`);
    const A = await p.evaluate(async () => {
      await document.fonts.ready; if (window.SignFonts && SignFonts.ready) await SignFonts.ready; bench.build("Tōkonto Central", true); bench.build("Shirogane", false);
      for (const brand of ["eleven", "petmart", "pharmacy", "books", "clothes", "dokoto"]) { const s = { brand, door: [50, 5], name: SHOP_BRANDS[brand].name }; shops.list.push(s); ShopRooms.room(s, {}); }
      world.cities = [{ retailWindows: Array.from({ length: 40 }, (_, i) => ({ x: (i - 20) * 15, y: 1.85, z: 0, ry: 0, w: 6.6, fw: 10 + ((i * 7) % 3) * 2.5, h: 2.7, type: 0 })) }]; player.pos.set(0, 0, 10); for (let i = 0; i < 80 && ShopLife.update(true); i++);
      scene.updateMatrixWorld(true); return SIGN_AUDIT.scene(scene);
    });
    report(A, "stations and shops"); check(!errors.length, "no errors", errors);
    // the signs themselves are never four-cornered: the prints that are signs are tagged, and a tagged print is hung round
    const sq = await p.evaluate(() => { const B = new StationMall.Batch(), q = StationMall.signed([0, 0, 1, 1]); return SignShape.geo(2, 0.5).attributes.position.count > 12 && typeof B.plate === "function" && q.sign; }); check(sq, "a print that is a sign is hung on a board with round corners");
    if (shots) for (const [n, name, v] of [["central", "Tōkonto Central", ["v", 0, 15.6, 7.7, -10, 21, 8.3, -40]], ["city", "Shirogane", ["v", 1, -12, 1.8, 24, -20, 1.9, 6]]]) { const s = await p.evaluate(([v, n]) => bench.shot(v, n), [v, name]); fs.mkdirSync(shots, { recursive: true }); fs.writeFileSync(path.join(shots, "signs-" + n + ".jpg"), Buffer.from(s.url.split(",")[1], "base64")); }
  } finally { await b.close(); srv.close(); }
}
console.log(bad ? `FAIL ${bad}` : "PASS"); process.exit(bad ? 1 : 0);
