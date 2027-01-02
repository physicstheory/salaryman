// Building exteriors (Web/game/exteriors.js): the designs add up and both shaders compile, at full and at low graphics, in a bare page.
// Takes seconds; the game takes minutes to get as far.
//   node Game/tools/exteriors-test.mjs [picture.png]
import fs from "fs"; import path from "path"; import { fileURLToPath } from "url";
let chromium;
try { ({ chromium } = await import("playwright")); } catch (e) { const m = await import(process.env.PLAYWRIGHT || "playwright"); chromium = m.chromium || m.default.chromium; }
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..") + "/";
const browser = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const page = await browser.newPage({ viewport: { width: 1200, height: 700 } }), fails = [];
await page.route("http://game/**", r => { const f = ROOT + "Web" + new URL(r.request().url()).pathname; return fs.existsSync(f) && fs.statSync(f).isFile() ? r.fulfill({ path: f }) : r.fulfill({ status: 200, contentType: "text/html", body: "<body style='margin:0'><canvas id=c width=1200 height=700></canvas>" }); });
await page.goto("http://game/");
for (const f of ["Game/vendor/three.min.js", "Web/game/clay.js", "Web/game/exteriors.js"]) await page.addScriptTag({ content: fs.readFileSync(ROOT + f, "utf8") });
const res = await page.evaluate(async () => {
  const T = THREE, bad = [], ok = (c, t) => { if (!c) bad.push(t); };
  const R = window.renderer = new T.WebGLRenderer({ canvas: document.getElementById("c"), preserveDrawingBuffer: true, antialias: true }); R.debug.checkShaderErrors = true;
  const cerr = console.error; console.error = (...a) => { bad.push("shader: " + (/ERROR: [^\n]*/.exec(a.join(" ")) || [a.join(" ").slice(0, 300)])[0]); cerr(...a); };
  Object.assign(window, { nightState: { lit: 0 }, facadeCache: {}, FACADE_STYLES: { office: {} }, bubbleFog: () => {}, gfx: { high: true, tier: "high" }, facadeRoofMaterial: () => new T.MeshLambertMaterial({ color: 0x777777 }) });
  // a street: one building of each kind, side by side, then a pair touching
  const boxes = [], styles = ["office", "shop", "flats", "civic", "glass"];
  for (let i = 0; i < 40; i++) { const st = styles[i % 5]; boxes.push({ c: [i * 31, (i >> 3) * 7], size: [14 + i % 4 * 2, 12 + i % 3 * 3], yaw: 0, y: 0, h: st === "glass" ? 90 : 9 + (i * 7) % 34, style: st }); }
  const a = { c: [0, 500], size: [12, 14], yaw: 20, y: 0, h: 20, style: "shop" }, s = Math.sin(20 * Math.PI / 180), c = Math.cos(20 * Math.PI / 180);
  const b = { c: [12.3 * c, 500 - 12.3 * s], size: [12, 14], yaw: 20, y: 0, h: 24, style: "shop" }; boxes.push(a, b);
  EXTERIORS.prepare(boxes);
  ok(a.exOpen[2] === 0 && b.exOpen[3] === 0, "two touching buildings should have blank party walls: " + a.exOpen + " / " + b.exOpen);
  ok(a.exOpen[0] === 1 && a.exOpen[1] === 1 && a.exOpen[3] === 1, "the other sides should be open: " + a.exOpen);
  for (const q of boxes) { const d = q.ex; ok(Math.abs(d.gh + d.n * d.fh - q.h) < .01, "storeys do not add up to the height"); ok(d.n === 0 || (d.fh > 2 && d.fh < 6.2), d.id + ": a storey of " + d.fh.toFixed(1) + " m"); ok(q.exOpen[d.front] === 1, "the front door faces a wall"); ok(d.sill + d.wh <= 1, "a window taller than its storey"); }
  const first = JSON.stringify(boxes[3].ex); boxes[3].ex = null; ok(JSON.stringify(EXTERIORS.design(boxes[3])) === first, "a building's design should not change");
  ok(new Set(boxes.map(q => q.ex.wall.join())).size > 20, "the walls are all one colour");
  // nothing of the built half may reach past a corner into next door, or leave a first window lower than a shop's name board (4.3 m over the street)
  for (const q of boxes) { const d = q.ex, m = EXTERIORS.build(q).children[0]; if (!m) continue; const o = m.geometry.attributes.iOff.array, z = m.geometry.attributes.iSize.array, side = [[2, 3], [0, 1]];
    for (let i = 0; i < o.length; i += 3) { const ax = Math.abs(o[i]) + z[i] / 2 - q.size[0] / 2, az = Math.abs(o[i + 2]) + z[i + 2] / 2 - q.size[1] / 2; if (Math.min(ax, az) > d.proud + .08) { ok(false, d.id + ": a piece sticks out past the corner"); break; }
      if (d.open[2] === 0 && o[i] + z[i] / 2 - q.size[0] / 2 > .1 || d.open[3] === 0 && -o[i] + z[i] / 2 - q.size[0] / 2 > .1) { ok(false, d.id + ": a piece reaches into the building next door"); break; } }
    if (q.style === "shop" && d.n) ok(d.gh + d.sill * d.fh > 1.05 + 4.2, d.id + ": the first windows are behind the shop's sign"); }
  const S = new T.Scene(); S.background = new T.Color(0x8fb4d8); S.fog = new T.Fog(0x8fb4d8, 200, 2000);
  const sun = new T.DirectionalLight(0xfff2dd, 1); sun.position.set(-50, 80, 90); S.add(sun, new T.HemisphereLight(0xa8c6e0, 0x6b665b, .5)); R.outputEncoding = T.sRGBEncoding;
  const env = new T.Scene(); env.background = new T.Color(0x9fc0e0); const sky = new T.PMREMGenerator(R).fromScene(env).texture;
  const cam = new T.PerspectiveCamera(45, 12 / 7, .5, 3000); cam.position.set(70, 14, 75); cam.lookAt(130, 16, 0); let most = 0;
  for (const high of [true, false]) for (const lit of [0, 1]) {
    gfx.high = high; gfx.tier = high ? "high" : "low"; gfx.env = high ? sky : null; nightState.lit = lit; delete facadeCache.exterior;
    const g = new T.BoxGeometry(1, 1, 1), im = new T.InstancedMesh(g, EXTERIORS.materials().mats, boxes.length), m = new T.Matrix4(); EXTERIORS.attributes(g, boxes); im.frustumCulled = false;
    boxes.forEach((q, i) => { m.makeRotationY(q.yaw * Math.PI / 180); m.scale(new T.Vector3(q.size[0], q.h, q.size[1])); m.setPosition(q.c[0], q.y + q.h / 2, q.c[1]); im.setMatrixAt(i, m); });
    const near = boxes.map(q => { const o = EXTERIORS.build(q); most = Math.max(most, o.children[0] ? o.children[0].geometry.instanceCount : 0); return o; });
    S.add(im, ...near); EXTERIORS.tick(340); R.render(S, cam); await new Promise(r => setTimeout(r, 1200)); R.render(S, cam);
    if (!high || lit) S.remove(im, ...near); else { await new Promise(r => setTimeout(r, 50)); window.__first = document.getElementById("c").toDataURL(); S.remove(im, ...near); }
  }
  ok(most < 4000, "a building of " + most + " pieces");
  return { bad: [...new Set(bad)], most, kinds: Object.keys(EXTERIORS.kinds).length, pic: window.__first };
});
if (process.argv[2]) fs.writeFileSync(process.argv[2], Buffer.from(res.pic.split(",")[1], "base64"));
await browser.close();
if (res.bad.length) { console.log("exteriors: FAILED\n- " + res.bad.slice(0, 8).join("\n- ")); process.exit(1); }
console.log("exteriors: ok (" + res.kinds + " kinds of building, at most " + res.most + " pieces on one)");
