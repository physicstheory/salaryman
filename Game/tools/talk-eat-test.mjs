// Talking to people and eating (Web/game/talk.js, eat.js, yatai.js), in the real game: a whole conversation, a gift, insults that end in a
// shove or a scene, an apology, food eaten a bite at a time, a stall's menu, hunger and the save. Time is stepped by hand.
//   PLAYWRIGHT=/opt/node-tools/node_modules/playwright/index.js node Game/tools/talk-eat-test.mjs <out-dir>
import http from "http";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
const here = path.dirname(fileURLToPath(import.meta.url));
const WEB = path.resolve(here, "../../Web"), VENDOR = path.resolve(here, "../vendor");
const DIR = path.resolve(process.argv[2] || "/tmp/talk-eat-test"); fs.mkdirSync(DIR, { recursive: true });
let chromium;
try { ({ chromium } = await import("playwright")); } catch (e) { const m = await import(process.env.PLAYWRIGHT || "playwright"); chromium = m.chromium || (m.default && m.default.chromium); }
const mime = { ".css": "text/css", ".ogg": "audio/ogg", ".html": "text/html", ".glb": "model/gltf-binary", ".jpg": "image/jpeg", ".png": "image/png", ".js": "text/javascript", ".json": "application/json", ".wasm": "application/wasm" };
const srv = http.createServer((q, r) => {
  let f = path.join(WEB, decodeURIComponent(q.url.split("?")[0]));
  if (f.endsWith(path.sep) || f === WEB) f = path.join(WEB, "konto.html");
  fs.readFile(f, (e, d) => { if (e) { r.statusCode = 404; r.end(); return; } r.setHeader("Content-Type", mime[path.extname(f)] || "application/octet-stream"); r.end(d); });
}).listen(0);
process.on("uncaughtException", e => { console.log("[talk-eat-test]", String(e).slice(0, 300)); process.exit(1); });
const port = srv.address().port;
const browser = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const ctx = await browser.newContext({ viewport: { width: +(process.env.VW || 960), height: +(process.env.VH || 540) } });
// TIER=high|ultra boots at that graphics tier (switching later with applyTier skips what only boot builds, such as the reflection map)
if (process.env.TIER) await ctx.addInitScript(t => { try { localStorage.setItem("konto.tier", t); localStorage.setItem("konto.tierPicked", "1"); } catch (e) {} }, process.env.TIER);
const page = await ctx.newPage();
page.on("pageerror", e => console.log("[pageerror]", String(e).slice(0, 200)));
await page.route("**/three.min.js", r => r.fulfill({ path: path.join(VENDOR, "three.min.js"), contentType: "text/javascript" }));
await page.route("**/GLTFLoader.js", r => r.fulfill({ path: path.join(VENDOR, "GLTFLoader.js"), contentType: "text/javascript" }));
await page.route("**/RGBELoader.js", r => r.fulfill({ path: path.join(VENDOR, "RGBELoader.js"), contentType: "text/javascript" }));
await page.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
const wait = ms => page.waitForTimeout(ms), ev = (f, a) => page.evaluate(f, a);
await page.goto(`http://localhost:${port}/konto.html${process.env.QS ?? "?persist=0&perf=0"}`, { waitUntil: "commit" });
for (let i = 0; i < 120; i++) { try { if (/titleup/.test(await ev(() => document.body.className))) break; } catch (e) {} await wait(5000); }
console.log("title"); fs.writeFileSync(path.join(DIR, "state"), "title");

let bad = 0;
const ok = (name, pass, got) => { if (!pass) bad++; console.log((pass ? "  ok  " : "  FAIL ") + name + "  " + JSON.stringify(got)); };
page.on("pageerror", () => bad++);
const shot = async name => { if (process.env.SHOTS) try { await page.screenshot({ path: path.join(DIR, name + ".png"), timeout: 120000 }); console.log("saved " + name); } catch (e) { console.log("no shot " + name); } };

await ev(() => {
  setTitle(false); title.on = false; title.started = true; story.step = "free"; cut.active = false; runCheat("GOTOKONTO"); setPaused(false); player.mode = "walk"; player.placed = true; window.present = () => {};
  window.Z = t => new Promise(r => setTimeout(r, t)); window.step = (t, d) => { d = d || 0.1; for (let i = 0, n = Math.ceil(t / d); i < n; i++) tick(d); };
  window.meet = p => { const S = standing; player.pos.x = p.x + Math.sin(p.yaw) * 1.5; player.pos.z = p.z + Math.cos(p.yaw) * 1.5; player.pos.y = world.footY(player.pos.x, player.pos.z); yaw = Math.atan2(-(p.x - player.pos.x), -(p.z - player.pos.z)); S.keyRegard = true; S.regard = p; S.hold(p, null, 30); step(0.2); };
  window.turnDone = () => { for (let i = 0; i < 120 && talk.c && (talk.q.length || talk.c.busy > 0); i++) step(0.1); };
});
const plan = await ev(async () => { const t = performance.now(); while (performance.now() - t < 90000 && !(yatai.ready && standing.folk().length > 2)) { tick(0.05); await Z(0); } return { stalls: yatai.list.length, folk: standing.folk().length, err: yatai.err || null }; });
ok("food stalls stand in the city and people are about", plan.stalls >= 30 && plan.folk > 2 && !plan.err, plan);

const someone = () => { window.P = standing.folk().filter(q => /walk|wander|idle|commute/.test(q.state)).sort((a, b) => standing.dist(a) - standing.dist(b))[0]; };
await ev(`window.someone = ${someone}`);
const chat = await ev(() => { someone(); P._temper = "polite"; standing.person(P); P._temper = "polite"; standing.honor.value = 20; talk.log.length = 0; const h = standing.honor.value, steps = []; meet(P); for (let i = 0; i < 6; i++) { steps.push(talk.next(P)); talk.say(); turnDone(); if (!talk.c) break; } return { steps, lines: talk.log.length, dh: standing.honor.value - h, over: !talk.c }; });
ok("a conversation runs from hello to goodbye and lifts honor", chat.steps[0] === "Say hello" && /goodbye/.test(chat.steps[chat.steps.length - 1]) && chat.lines === chat.steps.length * 2 && chat.dh > 0 && chat.over, chat);
const gift = await ev(() => { bag.counts = { onigiri: 1 }; const h = standing.honor.value; step(3); meet(P); const r = talk.give(); for (let i = 0; i < 120 && P.clip !== "munch"; i++) step(0.1); return { r, left: bag.counts.onigiri || 0, dh: standing.honor.value - h, holds: eat.others.length, clip: P.clip }; });
ok("offering food takes it from the bag, they eat it, honor rises", gift.r && !gift.left && gift.dh >= 2 && gift.holds === 1 && gift.clip === "munch", gift);
const rude = await ev(async () => { step(7); talk.finish(); P._temper = "polite"; P._anger = 0; meet(P); const h = standing.honor.value; standing.bowUntil = 0; standing.greet("antagonize"); const t = performance.now(); while (!P._anger && performance.now() - t < 9000) await Z(100); step(1); const a = P._anger, dh = standing.honor.value - h, next = talk.next(P); const h1 = standing.honor.value = 90; meet(P); talk.say(); turnDone(); return { a, dh, next, after: P._anger, up: standing.honor.value - h1, said: talk.log.slice(-1) }; });
ok("disrespect costs honor and angers them, an apology mends it", rude.a >= 1 && rude.dh < 0 && rude.next === "Apologise" && !rude.after && rude.up > 0, rude);
const shove = await ev(() => { talk.finish(); P._temper = "hothead"; P._anger = 1; meet(P); const hp = vitals.health = 0.8, d = standing.dist(P); talk.react("antagonize", P, "glare"); step(0.6); return { hp: vitals.health - hp, d: standing.dist(P) - d }; });
ok("a hot-tempered stranger shoves him", shove.hp < -0.03 && shove.d > 0.3, shove);


const meal = await ev(() => { standing.keyRegard = false; step(1); bag.counts = { sando: 1 }; vitals.food = 0.3; vitals.stress = 0.5; const r = eat.quick(), seen = [], held = () => !!(phoneHand.held && phoneHand.held.parent); let hand = false; for (let i = 0; i < 300 && eat.m; i++) { if (i % 20 === 0) eat.quick(); step(0.05, 0.05); hand = hand || held(); if (eat.m && seen[seen.length - 1] !== eat.m.k) seen.push(eat.m.k); } return { r, seen, hand, food: vitals.food, stress: vitals.stress, left: bag.counts.sando || 0, err: eat.err || null }; });
ok("a sandwich is eaten in bites from his hand and fills him", meal.r && meal.hand && meal.seen.length >= 4 && Math.abs(meal.food - 0.58) < 0.03 && meal.stress < 0.5 && !meal.left && !meal.err, meal);
const wait1 = await ev(() => { bag.counts = { sando: 1 }; eat.part = {}; eat.quick(); step(4, 0.05); const k1 = eat.m && eat.m.k, rows = ACTS.rows.map(r => r.label); const K = c => window.dispatchEvent(new KeyboardEvent("keydown", { code: c, bubbles: true, cancelable: true })); K("KeyJ"); step(3, 0.05); const k2 = eat.m && eat.m.k; K("KeyX"); step(0.3); const away = !eat.m && bag.counts.sando === 1; eat.quick(); const k3 = eat.m && eat.m.k; eat.stop(true); return { k1, rows, k2, away, k3 }; });
ok("he waits for each bite, and puts it away half eaten", wait1.k1 === 1 && wait1.k2 === 2 && wait1.away && wait1.k3 === 2 && /bite/.test(wait1.rows[0]) && /away/.test(wait1.rows[1]), wait1);
const list = await ev(() => {
  const K = (c, t) => window.dispatchEvent(new KeyboardEvent(t || "keydown", { code: c, bubbles: true, cancelable: true })), L = () => ACTS.rows.map(r => r.key.slice(3) + " " + r.label), out = {};
  step(1); bag.counts = { onigiri: 1, tea: 1 }; someone(); standing.person(P); P._temper = "polite"; P._anger = 0; standing.honor.value = 60; talk.finish(); standing.keyRegard = false; standing.regard = null; step(0.2); K("KeyE"); step(0.2); out.noHold = !talk.c;
  meet(P); standing.keyRegard = false; K("KeyZ"); step(0.3); out.first = L(); out.on = document.getElementById("acts").className; const r = document.getElementById("acts").getBoundingClientRect(); out.corner = [Math.round(innerWidth - r.right), Math.round(innerHeight - r.bottom)];
  K("KeyE"); turnDone(); step(0.3); out.talking = L(); if (ACTS.rows.length < 4) return Object.assign(out, { held: standing.regardHeld, same: standing.regard === P, c: !!talk.c, state: P.state, foot: standing.onFoot(), stall: !!ACTS.stall(), d: standing.dist(P), err: ACTS.err, log: talk.log.slice(-3) }); const second = ACTS.rows[1].label; K("KeyE"); turnDone(); step(0.2); out.kept = (ACTS.rows[1] || {}).label === second; if (!out.kept) Object.assign(out, { held: standing.regardHeld, same: standing.regard === P, c: !!talk.c, state: P.state, foot: standing.onFoot(), mode: player.mode, cut: cut.active, d: standing.dist(P), rows: L(), log: talk.log.slice(-4) }); K("KeyB"); turnDone(); step(0.5); out.over = !talk.c; K("KeyZ", "keyup"); step(0.3); out.gone = !document.getElementById("acts").classList.contains("full"); return out;
});
ok("holding Z lists what he can do, bottom right, and the keys do it", list.noHold && /^E Greet,G Offer [a-z ]+,B Bow,N Disrespect$/.test(list.first.join()) && /full/.test(list.on) && list.corner.join() === "0,0" && list.talking.length === 4 && /Ask/.test(list.talking[0]) && list.talking[2] === "B Say goodbye" && list.kept && list.over && list.gone, list);
const padded = await ev(() => {
  const g = { index: 0, id: "DualSense 054c", connected: true, mapping: "standard", axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }, real = navigator.getGamepads, set = (b, v) => { g.buttons[PAD[b]].pressed = !!v; g.buttons[PAD[b]].value = v; }; navigator.getGamepads = () => [g]; pad.index = 0; pad.name = g.id;
  someone(); standing.person(P); P._temper = "polite"; P._anger = 0; meet(P); standing.keyRegard = false; const J = FEEL.jump, R = window.useRide; let jumps = 0, rides = 0; FEEL.jump = () => { jumps++; }; window.useRide = () => { rides++; };
  const go = t => { for (let i = 0; i < t * 10; i++) { pollPad(0.1); tick(0.1); } }; set("LT", 1); go(0.4); const html = document.getElementById("acts").innerText.replace(/\n+/g, " "); set("X", 1); go(0.2); set("X", 0); const talking = !!talk.c; turnDone(); go(0.3); set("Y", 1); go(0.2); set("Y", 0); set("A", 0); go(0.1); const run = pad.run; set("LT", 0); go(0.4); set("X", 1); go(0.1); set("X", 0); go(0.1); const after = jumps; set("LT", 1); go(0.3); const up = standing.regardHeld; navigator.getGamepads = () => []; go(0.3); const unplugged = up && !standing.regardHeld;
  FEEL.jump = J; window.useRide = R; navigator.getGamepads = real; pad.index = -1; talk.finish(); return { html, talking, rides, after, run, unplugged };
});
ok("on a PlayStation pad L2 opens it and the face buttons belong to it", /□/.test(padded.html) && /△/.test(padded.html) && padded.talking && !padded.rides && padded.after === 1 && padded.unplugged, padded);
const scene = await ev(() => { step(3); someone(); standing.person(P); P._temper = "proud"; P._anger = 2; meet(P); talk.react("antagonize", P, "glare"); step(1.7); return { state: P.state, crime: P.crime }; });
ok("a proud one calls the police after the third insult", scene.state === "call" && scene.crime === "disturb", scene);
const all = await ev(() => { const bad = []; for (const id in eat.food) { try { const g = eat.model(id); g.userData.eaten(2, 4); let n = 0; g.traverse(o => { if (o.isMesh) n++; }); if (n < 2 || !ITEM[id]) bad.push(id); } catch (e) { bad.push(id + " " + e); } } return bad; });
ok("every food and drink has a model", !all.length, all);
const stall = await ev(async () => { const o = yatai.list[0]; player.pos.set(o.front[0], world.footY(o.front[0], o.front[1]), o.front[1]); const t = performance.now(); while (performance.now() - t < 20000 && !o.g) { step(0.3); await Z(0); } purse.yen = 2000; vitals.food = 0.3; updatePrompt(); yaw = o.yaw; standing.keyRegard = false; step(0.3); const pr = ACTS.rows.map(r => r.label).join(); standing.keyRegard = true; step(0.3); const L = ACTS.rows.map(r => r.label + " " + r.note), y0 = purse.yen; ACTS.key("KeyE"); step(0.3); const quick = { paid: y0 - purse.yen, id: eat.m && eat.m.id }; eat.stop(true); standing.keyRegard = false; step(0.3); useRide(); const M = career.menuState, a = M.on && M.opts.length, f = M.opts[0].fn; career.menuClose(); f(); const b = M.on && M.opts.map(q => q.label), g = M.opts[0].fn; career.menuClose(); g(); return { pr, L, quick, a, b, yen: purse.yen, eating: !!eat.m }; });
ok("a stall sells food to eat there and then", stall.pr === "Buy food" && stall.L.length === 2 && stall.quick.paid > 0 && !!stall.quick.id && stall.a === 2 && stall.b && stall.b.length === 2 && stall.yen < 2000 && stall.eating, stall);
const save = await ev(() => { eat.stop(true); vitals.food = 0.41; talk.met = { A: { n: 1, w: 1 } }; const s = JSON.parse(JSON.stringify(snapshotSave())); return { food: s.vitals.food, met: !!(s.talk && s.talk.met.A) }; });
ok("hunger and the people he has met are saved", save.food === 0.41 && save.met, save);
const hunger = await ev(() => { vitals.food = 0.5; eat.stop(true); updateVitals(0); advanceGameMinutes(90); updateVitals(0.016); return vitals.food; });
ok("he gets hungry with the hours", hunger < 0.42 && hunger > 0.38, hunger);
console.log(bad ? bad + " FAILED" : "all passed"); await browser.close(); srv.close(); process.exit(bad ? 1 : 0);
