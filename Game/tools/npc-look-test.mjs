// NPC looks (Web/game/npc-look.js) check, in the small viewer page rather than the whole game (about half a minute):
// shaders compile, a person looks the same each time, people differ, places and weather change what they wear, and the live weather is heard.
//   node Game/tools/npc-look-test.mjs [picture.png]      (PLAYWRIGHT=<path> if it is not installed)
import fs from "fs"; import http from "http"; import path from "path"; import { fileURLToPath } from "url";
let chromium;
try { ({ chromium } = await import("playwright")); } catch (e) { const m = await import(process.env.PLAYWRIGHT || "playwright"); chromium = m.chromium || m.default.chromium; }
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../.."), MIME = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".glb": "model/gltf-binary", ".jpg": "image/jpeg", ".png": "image/png" };
const srv = http.createServer((q, r) => { const f = path.join(ROOT, decodeURIComponent(q.url.split("?")[0])); fs.readFile(f, (e, b) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { "content-type": MIME[path.extname(f)] || "application/octet-stream" }); r.end(b); }); });
await new Promise(r => srv.listen(0, r));
const browser = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] }), page = await browser.newPage({ viewport: { width: 1000, height: 440 } }), errors = [];
page.on("pageerror", e => errors.push(String(e.stack || e).slice(0, 400)));
page.on("console", m => { const t = m.text(); if (/THREE\.WebGLProgram|shader error|ERROR: 0:|kept the cast/i.test(t)) errors.push(t.slice(0, 400)); });
let bad = 0; const ok = (name, pass, more) => { console.log((pass ? "ok    " : "FAIL  ") + name + (more !== undefined ? "  (" + more + ")" : "")); if (!pass) bad++; };
await page.goto(`http://localhost:${srv.address().port}/Web/engine/street-cast.html?style=shopping&n=6&bodies=man_01,man_02,salaryman_02,woman_01,woman_03,officelady_02`);
await page.waitForFunction("window.__done", null, { timeout: 170000 });
ok("the viewer starts", await page.evaluate("window.__done === true"), await page.evaluate("String(window.__done).slice(0, 200)"));
const r = await page.evaluate(() => {
  const NL = NPC_LOOK, P = pplLib.ready, out = {}, N = 400, force = NL.force;
  const crowd = (style, temp, rain, hour, month) => { NL.force = { style, hour: hour || 13, weather: { cloud: rain ? 0.9 : 0.1, rain: rain || 0, storm: 0, wind: 2 } }; if (temp !== null) NL.force.temp = temp; if (month !== undefined) NL.force.month = month;
    const cl = NL.climate(0, 0), L = []; for (let i = 0; i < N; i++) L.push(NL.plan(P[i % P.length], { seed: 1000 + i * 7919, climate: cl })); return Object.assign(L, { cl }); };
  const share = (L, f) => +(L.filter(f).length / L.length).toFixed(3), coat = L => share(L, p => /long|trench|puff|parka|jacket/.test(p.kit.coat || ""));
  const shop = crowd("shopping", 18, 0), again = crowd("shopping", 18, 0), strip = L => JSON.stringify(L);
  out.same = strip([...shop]) === strip([...again]);
  out.unique = new Set(shop.map(p => [p.face, p.hair, p.col.top, p.col.bottom, p.build, p.kit.coat, p.kit.hat].join())).size / N;
  out.skins = new Set(shop.map(p => p.skin.map(v => v.toFixed(2)).join())).size;
  out.hot = coat(crowd("shopping", 30, 0)); out.cold = coat(crowd("shopping", 3, 0)); out.scarf = share(crowd("shopping", 3, 0), p => p.kit.neck === "scarf"); out.scarfHot = share(crowd("shopping", 30, 0), p => p.kit.neck === "scarf");
  const wet = crowd("shopping", 16, 0.7); out.ready = share(wet, p => p.brolly || p.kit.coat === "rain"); out.rainDry = share(shop, p => p.kit.coat === "rain"); out.rainWet = share(wet, p => p.kit.coat === "rain");
  out.hard = [share(crowd("works", 20, 0), p => p.kit.hat === "hard"), share(crowd("office", 20, 0), p => p.kit.hat === "hard")]; out.straw = [share(crowd("farm", 24, 0), p => p.kit.hat === "straw"), share(shop, p => p.kit.hat === "straw")]; out.packs = [share(crowd("campus", 20, 0), p => p.kit.bag === "pack"), share(crowd("port", 20, 0), p => p.kit.bag === "pack")];
  out.months = [crowd("office", null, 0, 13, 0).cl.temp, crowd("office", null, 0, 13, 7).cl.temp, crowd("office", null, 0.7, 13, 7).cl.temp];
  // in the game nothing is forced: the sky comes from the engine the game runs (window.shigoto)
  NL.force = { style: "office" }; window.shigoto = { engine: { weather: { cur: { rain: 0 }, target: { cloud: 0.9, rain: 0.65, storm: 0, wind: 5 } } } }; out.live = NL.climate(0, 0).rain; delete window.shigoto; out.none = NL.climate(0, 0).rain;
  const e = P[0]; NL.force = { style: "office", temp: 3, hour: 12 }; const k = NL.plan(e, { seed: 5, climate: NL.climate(0, 0), clothes: false }); out.keep = k.keep === true && !k.kit.coat;
  NL.force = force; return out;
});
ok("the same person is dressed the same every time", r.same);
ok("people differ from each other", r.unique > 0.97 && r.skins >= 30, r.unique + ", " + r.skins + " skin tones");
ok("coats come out in the cold and go away in the heat", r.cold > 0.8 && r.hot < 0.02, r.cold + " at 3 °C, " + r.hot + " at 30 °C");
ok("scarves too", r.scarf > 0.3 && r.scarfHot === 0, r.scarf);
ok("rain: umbrellas and raincoats, and no raincoats when dry", r.ready > 0.85 && r.rainWet > 0.08 && r.rainDry === 0, r.ready + " ready, " + r.rainWet + " in raincoats");
ok("places dress differently", r.hard[0] > 0.2 && r.hard[1] === 0 && r.straw[0] > 0.2 && r.straw[1] === 0 && r.packs[0] > 0.4 && r.packs[1] < 0.1, `hard hats ${r.hard}, straw hats ${r.straw}, rucksacks ${r.packs}`);
ok("January is colder than August, and rain cools August", r.months[0] < 12 && r.months[1] > 26 && r.months[2] < r.months[1], r.months.map(t => t.toFixed(1)).join(", "));
ok("the game's live weather is heard", r.live === 0.65 && r.none === 0, r.live);
ok("uniforms and story clothes are left alone", r.keep);
for (const o of [{ style: "shopping", temp: 3 }, { style: "works", temp: 20 }, { style: "coast", temp: 17, rain: 0.7 }, { style: "ryujima", temp: 24, hour: 19 }, { style: "kohana", temp: 30 }]) await page.evaluate(o => { cast(o); }, o);
const drawn = await page.evaluate(() => { const a = cast({ style: "office", temp: 12, rain: 0.7 }); return { n: a.length, rep: NPC_LOOK.report() }; });
ok("everybody is dressed, umbrellas are drawn", drawn.n === 6 && drawn.rep.kits > 10 && drawn.rep.brollies > 2, JSON.stringify(drawn.rep));
ok("no page or shader errors", !errors.length, errors.slice(0, 2).join(" | ") || 0);
if (process.argv[2]) await page.screenshot({ path: process.argv[2] });
await browser.close(); srv.close(); console.log(bad ? bad + " failed" : "npc looks: all good"); process.exit(bad ? 1 : 0);
