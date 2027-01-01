// The message tray (Web/game/ui-kit.js + Web/art/ui.css), on a bare page: no game, a few seconds.
//   node Game/tools/ui-kit-test.cjs        (PLAYWRIGHT=/path/to/playwright if it is not installed here)
const assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path");
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
const WEB = path.resolve(__dirname, "../../Web"), read = f => fs.readFileSync(path.join(WEB, f), "utf8");
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  await p.setContent(`<style>${read("art/interface.css")}</style><style>${read("art/ui.css")}</style><body class="walking">
    <div id="hud"><div id="minimapwrap" style="position:absolute"><canvas id="minimap"></canvas><div id="radarbars"></div></div><div id="notifs"></div></div><div id="radiotoast"></div>`);
  await p.addScriptTag({ content: read("game/ui-kit.js") });
  const r = await p.evaluate(async () => {
    const wait = ms => new Promise(f => setTimeout(f, ms)), box = e => e.getBoundingClientRect(), cards = () => document.querySelectorAll("#notifs .slot.open").length, out = {};
    out.speech = UIKIT.said("Gondō: “The shift isn't over!”", 4); out.speech2 = UIKIT.said("“Watch it!”", 4); out.cardsAfterSpeech = cards();
    out.line = UIKIT.said("¥1,200 paid.", 60); UIKIT.said("¥1,300 paid.", 60); out.sameCard = cards(); out.text = document.querySelector("#notifs .notif span").textContent;
    const nav = Object.assign(document.createElement("div"), { id: "navhud", innerHTML: "<span class='nv-a'></span><span><span class='nv-t'>Turn left</span><span class='nv-s'>80 m</span></span>" });
    UIKIT.slot(nav); UIKIT.arrow(nav.querySelector(".nv-a"), "↰"); nav.classList.add("on");
    const ob = document.getElementById("objective"); ob.innerHTML = "<div class='ob'><i></i><span>Get to work</span></div>"; ob.classList.add("on");
    await wait(700);
    const map = box(document.getElementById("minimap")), n = box(nav), o = box(ob), c = box(document.querySelector("#notifs .notif"));
    out.order = map.top >= n.bottom && n.top >= o.bottom - 1 && o.top >= c.bottom - 1; out.left = [n.left, o.left, c.left];
    nav.classList.remove("on"); await wait(700); out.folded = box(nav).height; out.dropped = box(ob).top > o.top + 20;
    for (let i = 0; i < 9; i++) UIKIT.toast({ app: "Messages", title: "From " + "abcdefghi"[i], body: "Hello", secs: 60 }); out.max = cards();
    UIKIT.toast({ app: "Phone", title: "<img src=x>", body: "<b>x</b>", secs: 1.5 }); out.safe = !document.querySelector("#notifs img, #notifs span b");
    const before = cards(); await wait(2300); out.leaves = before - cards();
    return out;
  });
  await b.close();
  assert.deepEqual([r.speech, r.speech2, r.cardsAfterSpeech], [false, false, 0], "speech stays a subtitle");
  assert.ok(r.line); assert.equal(r.sameCard, 1, "a line whose numbers moved on updates its card"); assert.equal(r.text, "¥1,300 paid.");
  assert.ok(r.order, "map, directions, objective, messages, from the bottom up"); assert.ok(r.left.every(x => x === 20), "one left edge: " + r.left);
  assert.ok(r.folded < 1, "a closed card takes no room: " + r.folded); assert.ok(r.dropped, "what is above comes down");
  assert.equal(r.max, 4); assert.ok(r.safe, "text is text, not HTML"); assert.equal(r.leaves, 1, "a card goes when its time is up");
  console.log("ui-kit: ok");
})().catch(e => { console.error(e); process.exit(1); });
