// The title, pause and settings menus (Web/game/menus.js + Web/art/menus.css) on the real markup, without the game: a few seconds.
//   node Game/tools/menus-test.cjs        (PLAYWRIGHT=/path/to/playwright if it is not installed here)
const assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), http = require("node:http");
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
const WEB = path.resolve(__dirname, "../../Web"), html = fs.readFileSync(path.join(WEB, "konto.html"), "utf8");
const part = (a, b) => { const i = html.indexOf(a), j = html.indexOf(b, i); assert.ok(i > 0 && j > i, a); return html.slice(i, j); };
const tabsCode = part("const PAUSE_TABS = ", "function pauseRows()");
const mime = { ".css": "text/css", ".js": "text/javascript", ".webp": "image/webp", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
const page0 = `<!doctype html><style>${part("<style>", "</style>").slice(7)} #pause { position: fixed; inset: 0; display: flex; flex-direction: column; } #title { position: fixed; inset: 0; }</style><link rel="stylesheet" href="/art/fonts/konto-type.css"><link rel="stylesheet" href="/art/interface.css"><link rel="stylesheet" href="/art/ui.css"><link rel="stylesheet" href="/art/menus.css"><body class="paused">
<div id="hud"><div id="notifs"></div></div>${part('<div id="title" hidden>', '<div id="webview"')}${part('<div id="pause" hidden>', '<div id="onsenview"').replace("hidden", "")}
<script src="/game/ui-kit.js"></script><script>
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), clamp01 = v => clamp(v, 0, 1), two = n => String(n).padStart(2, "0"), yenText = n => "¥" + n, hm = m => m + " min";
const nav = { place: { street: "<b>Ginza</b>" } }, story = { m: 3, obj: { text: "Get to <b>SOTI</b>" } }, STORY_TITLES = { 3: "The Complaint Line" }, player = { mode: "walk" }, drive = {}, wanted = { stars: 0 };
const purse = { yen: 1200 }, vitals = { health: .8, stress: .2, awake: 60 }, record = { arrests: 0 }, garage = { cars: [] }, shops = { basket: [] }, phone = { gallery: [], device: "a" }, DEVICES = { a: { name: "So24" } };
const WHEEL_CATS = [{ id: "hand", name: "Hands", colour: "#e4a62f" }, { id: "food", name: "Food", colour: "#f08a2c" }], phoneTime = () => ({ h: 9, m: 5 });
const wheelList = c => c === "food" ? [{ id: "x", name: "<img src=x>", count: 3 }] : [{ id: "none", name: "Unarmed" }], wheelIcon = () => { };
window.oldFills = []; function fillPause(n) { oldFills.push(n); } function syncPauseRows() { } function drawBigMap() { }
${tabsCode}</script><script src="/game/menus.js"></script>`;
const srv = http.createServer((q, r) => {
  if (q.url === "/") { r.setHeader("Content-Type", "text/html; charset=utf-8"); return r.end(page0); }
  fs.readFile(path.join(WEB, decodeURIComponent(q.url.split("?")[0])), (e, d) => { if (e) { r.statusCode = 404; return r.end(); } r.setHeader("Content-Type", mime[path.extname(q.url)] || "application/octet-stream"); r.end(d); });
}).listen(0, async () => {
  const b = await chromium.launch(), errors = [], missing = [];
  try {
    const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
    p.on("pageerror", e => errors.push(String(e))); p.on("response", r => { if (r.status() >= 400) missing.push(r.url()); });
    await p.goto("http://localhost:" + srv.address().port + "/", { waitUntil: "load" });
    const r = await p.evaluate(async () => {
      const wait = ms => new Promise(f => setTimeout(f, ms)), $ = s => document.querySelector(s), out = { clear: [] };
      for (let i = 1; i < PAUSE_TABS.length; i++) {
        setPauseTab(i, true); await wait(60);
        // nothing of the page's own list under the bar and nothing wider than the window
        const pg = document.querySelector('.ppage[data-page="' + PAUSE_TABS[i] + '"]'), h = pg.querySelector("h2").getBoundingClientRect(); const bar = $("#pausetablist").getBoundingClientRect().bottom; out.clear.push(h.top > bar && pg.scrollWidth <= innerWidth ? "ok" : [h.top, bar, pg.scrollWidth].map(Math.round).join("/"));
      }
      const bg = getComputedStyle($("#pause")); out.see = /rgba\(/.test(bg.backgroundImage) && bg.backgroundColor === "rgba(0, 0, 0, 0)"; out.drawn = Array.from($("#pause").querySelectorAll("img")).map(i => i.id || i.src);
      setPauseTab(1, true); out.game = $("#pgamelive").textContent; out.gameSafe = !$("#pgamelive .mtile b b, #pgamelive .mdo b");
      setPauseTab(4, true); out.items = document.querySelectorAll(".mitem").length; out.safe = !$("#pinv img") && $(".mitem b").textContent === "<img src=x>"; out.count = $(".mitem em").textContent;
      oldFills.length = 0; setPauseTab(5, true); out.fallback = oldFills.join();          // the phone page's numbers are missing here: the old page is written instead
      setPauseTab(0, true);
      out.ids = ["mresume", "mupdate", "mtitle", "psettings", "pradio", "tnew", "tcontinue", "tsettings", "tspotify"].filter(i => !document.getElementById(i));
      out.names = Array.from(document.querySelectorAll(".ptab")).map(t => t.textContent.trim()).join();
      return out;
    });
    assert.deepEqual(errors, []); assert.deepEqual(missing, [], "every picture is there"); assert.deepEqual(r.ids, [], "the rows keep their ids");
    assert.equal(r.names, "Map,Game,Info,Stats,Items,Phone,Radio,Settings");
    assert.ok(r.see, "the game shows through behind the pages"); assert.deepEqual(r.drawn, ["pausesign"], "no drawn scenery in the menu, only the logo");
    assert.ok(r.clear.every(c => c === "ok"), "pages start under the bar: " + r.clear);
    assert.match(r.game, /Mission 3 of 50The Complaint LineGet to SOTI/); assert.ok(r.gameSafe && r.safe, "names are text, not HTML"); assert.equal(r.items, 1, "bare hands are not an item"); assert.equal(r.count, "3");
    assert.equal(r.fallback, "phone", "a page that fails falls back to the plain one");
    console.log("menus: ok");
  } catch (e) { console.error(e); process.exitCode = 1; }
  await b.close(); srv.close();
});
