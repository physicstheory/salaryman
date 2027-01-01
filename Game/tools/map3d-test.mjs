// The 3D map's own parts: every shop has an icon and words, every landmark builds plain and painted, and nothing is too heavy for the minimap.
//   node Game/tools/map3d-test.mjs
// Runs without a browser. In the game, the console has KMAP.report().
import fs from "node:fs"; import path from "node:path"; import vm from "node:vm"; import assert from "node:assert/strict"; import { fileURLToPath } from "node:url";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../.."), read = f => fs.readFileSync(path.join(root, f), "utf8");
const win = { console, performance, Path2D: class { constructor() { return new Proxy(this, { get: () => () => {} }); } } }; win.window = win.self = win; vm.createContext(win);
for (const f of ["Game/vendor/three.min.js", "Web/game/map3d-data.js", "Web/game/map3d-models.js"]) vm.runInContext(read(f), win, { filename: f });
win.THREE = win.THREE || win.exports && win.exports.THREE; const D = win.KONTO_MAP_DATA, K = win.KONTO_MAP_MODELS, html = read("Web/konto.html"), life = read("Web/game/shop-life.js"), map = read("Web/game/map3d.js");

// every chain in the game is explained and has a picture of its own
const cut = (from, to) => { const i = html.indexOf(from); return html.slice(i, html.indexOf(to, i)); }, keys = s => [...s.matchAll(/(?:^|[\s,{])([a-z]\w*)\s*:\s*\{\s*name\s*:/gi)].map(m => m[1]), insides = ["vending", "station", "street", "soti"];   // rooms and machines, not shops on the map
const brands = [...keys(cut("const SHOP_BRANDS = {", "\n};")), ...keys(cut("assign(SHOP_BRANDS", "\n})")), ...[...html.matchAll(/^SHOP_BRANDS\.(\w+)\s*=/gm)].map(m => m[1])].filter(b => !insides.includes(b));
assert.ok(brands.length >= 12, `only ${brands.length} brands read from konto.html: ${brands}`);
for (const b of brands) { const c = D.chains[b]; assert.ok(c, `chain ${b} has no description`); assert.ok(c[0] && c[1] && c[2].length > 20 && c[3].length, `chain ${b} is not fully described`); assert.ok(D.icons[b], `chain ${b} has no icon`); }

// so is every small shop on the street
const t = life.slice(life.indexOf("const TRADES = [")), trades = [...new Set([...t.slice(0, t.indexOf("\n  ];")).matchAll(/^\s*(?:\[|\{\s*\w+:\s*)"(\w+)"/gm)].map(m => m[1]))];
assert.ok(trades.length >= 20, `only ${trades.length} trades read from shop-life.js`);
for (const k of trades) { assert.ok(D.trades[k] && D.trades[k][2], `trade ${k} has no description`); assert.ok(D.icons["t_" + k], `trade ${k} has no icon`); }
for (const k in D.icons) assert.ok(/^#[0-9a-f]{6}$/i.test(D.icons[k].body) && D.icons[k].layers.length, `icon ${k} is empty`);
for (const k in D.places) assert.ok(D.places[k].length >= 3 && D.places[k][2].length > 5, `landmark ${k} does not say how to visit it`);

// landmarks: real shapes, no broken numbers, light enough
let heavy = 0; for (const kind of Object.keys(K.M)) { const g = K.build(kind, {}).geometry(), p = g.attributes.position.array, n = g.index.count / 3; assert.ok(n > 60, `${kind} is bare (${n} triangles)`); assert.ok(n < 26000, `${kind} is too heavy (${n} triangles)`); heavy = Math.max(heavy, n);
  for (const q of p) assert.ok(Number.isFinite(q), `${kind} has a broken corner`); for (const i of g.index.array) assert.ok(i < p.length / 3, `${kind} points at a corner it does not have`); }

// the page loads them in order, and the old map stays as the way back
const at = f => html.indexOf(`<script src="game/${f}.js">`); assert.ok(at("map3d-data") > 0 && at("map3d-data") < at("map3d-models") && at("map3d-models") < at("map3d"), "map scripts are missing or out of order");
assert.ok(html.includes("art/map3d.css") && map.includes("oldMini.apply") && map.includes("oldBig.apply"), "the old map is no longer the fallback");
assert.ok(/SHUT = \{/.test(map) && /OPEN = \{/.test(map) && map.includes("openDoors()"), "buildings no longer show which ones can be entered");
console.log(`PASS ${brands.length} chains and ${trades.length} small trades described, ${Object.keys(D.icons).length} icons, ${Object.keys(K.M).length} landmark models, heaviest ${heavy} triangles`);
