// Stopping to talk to people (2027-01-02). Anyone on the street, in a shop or in a station can be spoken to.
//
// Hold Z (L2 / LT) to face someone. What he can do with them is listed bottom right (actions.js): greet, offer them something out of his
// bag, bow, disrespect. Greet them and they are in a conversation: the first lines become things to ask (how they are, where to eat round
// here, which goes on the map, what people are saying, which depends on his honor) and the bow becomes goodbye.
// Once a conversation is going Z can be let go for a while; walking off ends it. Near somebody, a small "Talk" says that it is possible.
//
// What they answer depends on who they are (temper, age, job, all from the realism engine), the weather and the hour, what Seiko has done
// (honor: a bad name gets short answers, a very bad one none), and whether they have met. Disrespect builds: the timid leave, the polite
// are hurt, the proud threaten to call the police and do, the short-tempered shove him. While somebody is angry E is "Apologise", and a
// bow counts as one too. Every step moves honor or respect through the one deed table in standing-hook.js.
//
// The lines are in talk-data.js, all recorded. Off switch: ?talk=0. Console: shigoto.talk().
(function () {
  "use strict";
  const S = window.standing, L = window.TALK_LINES;
  if (!S || !S.person || !L || /[?&]talk=0\b/.test(location.search)) return;
  const T = S.talk = window.talk = { version: "1.0.0", c: null, met: {}, q: [], log: [], stats: { talks: 0, gifts: 0, insults: 0, sorry: 0 }, hintT: 0, last: {} };
  const rnd = Math.random, pick = a => a[(rnd() * a.length) | 0];
  // a line of a kind, not the same one twice running
  function line(who, kind) {
    const a = (L[who] || {})[kind]; if (!a || !a.length) return "";
    let l = pick(a); for (let k = 0; k < 4 && a.length > 1 && l === T.last[kind]; k++) l = pick(a);
    return (T.last[kind] = l);
  }
  const secs = l => 0.7 + l.length * 0.052;                                   // about how long a line takes to say
  const later = (t, fn) => T.q.push({ t: t, fn: fn });

  // ---- who is speaking ----------------------------------------------------------------------------------------------------------------
  function seiko(kind) { const l = line("seiko", kind); if (!l) return 0; say("Seiko: “" + l + "”", secs(l) + 0.6); T.log.push("Seiko: " + l); return secs(l); }
  function they(p, kind) {
    const l = line("npc", kind); if (!l) return 0;
    const r = real(p), name = r && T.met[r.name] ? r.name : "";               // you learn their name by talking to them
    const sub = (name ? name + ": " : "") + "“" + l + "”";
    if (window.VO && VO.bark && typeof sayRaw === "function") { sayRaw(sub, secs(l) + 1); VO.bark(p, l, { subtitle: false }); } else say("“" + l + "”", secs(l) + 1);
    T.log.push((name || S.who(p)) + ": " + l); if (T.log.length > 40) T.log.splice(0, 20);
    return secs(l);
  }
  const real = p => { try { return window.realism && realism.who ? realism.who(p) : null; } catch (e) { return null; } };

  // ---- people indoors: shops (shop-rooms.js), stations (station-city.js) and the older rooms keep their own lists. Each person there is
  // given the few things the street's people have, and stands still (w.hold) while spoken to ------------------------------------------------
  function adopt(R, w) {
    const f = w.f;
    Object.defineProperties(f, {
      x: { get: () => R.ox + w.x, configurable: true }, z: { get: () => R.oz + w.z, configurable: true },
      y: { get: () => f.holder.getWorldPosition(new THREE.Vector3()).y, configurable: true },
      yaw: { get: () => f.holder.rotation.y, set: v => { if (!w.sit && !(w.sitT > 0)) { if (w.yaw !== undefined) w.yaw = v; f.holder.rotation.y = v; } }, configurable: true }
    });
    f.h = f.h || 1; f.t = 0; f.state = "room"; f._w = w;
    f._stop = () => { if (!w.hold) { w.hold = true; w._clip = f.clip; } };
    f._room = () => { w.hold = false; f.state = "room"; if (w._clip) pedPlay(f, w._clip === "walk" && !(w.path && w.path.length) ? "idle" : w._clip, 0.35); w._clip = null; };
    return f;
  }
  T.indoor = function () {
    const R = interior.room; if (!R) return [];
    const src = R.folk || R.walkers || R.crowd || [], out = [];
    for (const w of src) { if (!w.f || !w.f.holder || w.x === undefined || w.gone || w.away > 0 || w.ride || w.f.holder.visible === false) continue; out.push(w.f._w === w ? w.f : adopt(R, w)); }
    return out;
  };
  // indoors, only when he is simply walking about (not at a counter, a till, a lift, a bed)
  T.roomFree = () => !(interior.card || interior.sit || interior.modal || interior.lift || interior.pod || interior.bridge || (typeof rob === "object" && rob.on) || (typeof home === "object" && home.inside) || (window.career && career.menuState && career.menuState.on));

  // ---- how they feel about him --------------------------------------------------------------------------------------------------------
  const TEMPER = { polite: 0.35, meek: 0.2, proud: -0.12, hothead: -0.35 };
  function stance(p) {
    const ps = S.person(p), r = real(p);
    const s = S.honor.value / 100 + TEMPER[ps.temper] + S.respect.value / 220 + (r && T.met[r.name] ? 0.25 * Math.sign(T.met[r.name].w || 1) : 0) - (p._anger || 0) * 0.45;
    return s > 0.45 ? "warm" : s > -0.18 ? "plain" : s > -0.6 ? "wary" : "cold";
  }
  const hour = () => (gameMinutes() / 60) % 24;
  const part = () => { const h = hour(); return h >= 4 && h < 11 ? "morning" : h < 17 && h >= 11 ? "day" : "evening"; };
  function how(p) {
    const r = real(p), w = (window.shigoto && shigoto.engine && shigoto.engine.weather && shigoto.engine.weather.cur) || {}, h = hour(), out = [];
    const job = ((r && r.job) || "").toLowerCase(), inside = interior.active;
    if (inside && p._w && p._w.sit && !p._w.read) return "how_eating";
    if (r && r.age >= 65) out.push("how_old");
    if (/student|pupil|school/.test(job)) out.push("how_student"); else if (p.commuter || (r && r.business) || (p._w && p._w.staff)) out.push("how_work");
    if (!inside) {
      if (w.rain > 0.15) out.push("how_rain", "how_rain");
      else if (typeof SHIGOTO.retailTemperature === "function") { const t = SHIGOTO.retailTemperature(h, w); if (t > 28) out.push("how_hot"); else if (t < 9) out.push("how_cold"); }
    }
    if (h >= 5 && h < 9) out.push("how_morning"); else if (h >= 17 && h < 22) out.push("how_evening"); else if (h >= 22 || h < 4) out.push("how_night");
    out.push("how_any"); return pick(out);
  }
  // the nearest place to eat that is not a vending machine
  const EATS = { ramen: "eat_ramen", sushi: "eat_sushi", sushiya: "eat_sushi", kaiten: "eat_sushi", eleven: "eat_shop", petmart: "eat_shop" };
  function eats() {
    const at = interior.active && interior.ret ? interior.ret : player.pos; let best = null, bd = 420;
    for (const s of shops.list) { if (!EATS[s.brand] || !s.door || s.safe || s.vend) continue; const d = Math.hypot(s.door[0] - at.x, s.door[1] - at.z) * (/eat_shop/.test(EATS[s.brand]) ? 1.8 : 1); if (d < bd) { bd = d; best = { kind: EATS[s.brand], x: s.door[0], z: s.door[1], name: (SHOP_BRANDS[s.brand] || {}).name || s.name || "A place to eat" }; } }
    if (window.yatai) { const y = yatai.nearest(at.x, at.z, Math.min(bd, 300)); if (y) best = { kind: "eat_stall", x: y.x, z: y.z, name: "Street food stall" }; }
    return best;
  }

  // ---- the conversation ------------------------------------------------------------------------------------------------------------------
  const STEP = { how: "Ask how they are", food: "Ask where to eat", news: "Ask for the gossip", bye: "Say goodbye" };
  const near = p => S.dist(p) < 4.2 && !/^(dead|down|flee|call)$/.test(p.state);
  T.partner = () => (T.c && near(T.c.p) ? T.c.p : null);
  const target = () => S.regard || T.partner();
  function keep(p, pose, t) { S.hold(p, pose, t || 9); p._faceSeiko = true; }
  function begin(p) { if (T.c && T.c.p === p) return T.c; if (T.c) finish(); T.stats.talks++; return (T.c = { p: p, idle: 0, busy: 0, steps: null, n: 0 }); }
  function finish() { const c = T.c; T.c = null; if (c && c.p.state === "greet") { c.p._greetFor = Math.min(c.p._greetFor, c.p.t + 0.6); } }
  T.finish = finish;
  function remember(p, w) { const r = real(p); if (!r) return; const m = T.met[r.name] || (T.met[r.name] = { n: 0, w: 0 }); m.n++; m.w = Math.max(-3, Math.min(3, m.w + w)); const k = Object.keys(T.met); if (k.length > 80) delete T.met[k[0]]; }

  // what E would do to this person now: [button, what it does]
  function next(p) {
    if (p._anger) return ["Apologise", sorry];
    const c = T.c && T.c.p === p ? T.c : null;
    if (!c || !c.steps) return ["Say hello", hello];
    const s = c.steps[0]; return [STEP[s], () => ask(s)];
  }
  // the lines of the list (actions.js). The two questions keep their buttons: when one has been asked, only its place is filled again
  T.rows = function (p, row) {
    const c = T.c && T.c.p === p ? T.c : null, near4 = S.dist(p) <= 4, dim = !!(c && c.busy > 0), do_ = fn => () => { if (T.c && T.c.busy > 0) return; begin(p); fn(); }, l = [], it = present();
    if (near4) {
      if (!p._anger && c && c.steps) {
        const left = c.steps.filter(k => k !== "bye"), sl = c.slots = (c.slots || [null, null]).map(k => left.includes(k) ? k : null);
        for (let i = 0; i < 2; i++) if (!sl[i]) sl[i] = left.find(k => !sl.includes(k)) || null;
        sl.forEach((k, i) => { if (k) l.push(row(i, STEP[k], do_(() => ask(k)), { dim: dim })); });
        if (!sl[1] && it) l.push(row(1, "Offer " + it.name.toLowerCase(), T.give, { dim: dim }));
        l.push(row(2, STEP.bye, do_(() => ask("bye")), { dim: dim })); l.push(S.plainRows(row)[1]); return l;
      }
      l.push(row(0, p._anger ? "Apologise" : "Greet", T.say, { dim: dim })); if (it) l.push(row(1, "Offer " + it.name.toLowerCase(), T.give, { dim: dim }));
    }
    return l.concat(S.plainRows(row));
  };
  // E
  T.say = function () {
    const p = target(); if (!p || !S.onFoot() || (p.state === "ask" || p.state === "follow")) return false;
    if (T.c && T.c.busy > 0) return true;                                                // let them finish
    if (S.dist(p) > 4) { S.face(p, player.pos.x, player.pos.z); say("Step closer to talk.", 2); return true; }
    begin(p); next(p)[1](); return true;
  };
  function turn(clip, t) { const was = S.regard; if (!S.regard && T.c) S.regard = T.c.p; S.gesture(clip, t); S.regard = was; }
  // he says something, they answer, and what follows happens as they answer
  function exchange(mine, reply, after, pose) {
    const c = T.c, p = c.p; keep(p, null, 14); pedPlay(p, "idle", 0.3);
    const t = mine ? seiko(mine) : 0; c.busy = t + 0.4; c.idle = 0; if (mine) turn("gesture", Math.min(2.2, t + 0.3));
    later(t + 0.25, () => {
      if (!near(p)) { if (T.c === c) T.c = null; return; }
      const k = typeof reply === "function" ? reply() : reply, d = they(p, k);
      c.busy = Math.min(1.6, d * 0.6); c.idle = 0; c.n++;
      if (pose !== null && p.acts && p.acts[pose || "chatting"] && !(p._w && (p._w.sit || p._w.sitT > 0))) { pedPlay(p, pose || "chatting", 0.3); later(d, () => { if (p.state === "greet" && p.clip === (pose || "chatting")) pedPlay(p, "idle", 0.4); }); }
      if (after) after(c, p, d);
    });
  }
  function hello() {
    const c = T.c, p = c.p, r = real(p), again = r && T.met[r.name] && T.met[r.name].w >= 0, st = stance(p), staff = p._w && p._w.staff;
    exchange("hello_" + part(), st === "cold" ? "hello_cold" : st === "wary" ? "hello_wary" : staff ? "hello_staff" : again ? "hello_again" : "hello_" + st, (c, p, d) => {
      if (st === "cold") { p._cold = true; remember(p, 0); later(d, finish); return; }
      S.deed("courtesy"); remember(p, 0.5);
      const more = ["how", "food", "news"].sort(() => rnd() - 0.5);
      c.steps = st === "wary" ? ["bye"] : (st === "warm" ? more : more.slice(0, 2)).concat("bye");
    });
  }
  function ask(s) {
    const c = T.c; c.steps = c.steps.filter(k => k !== s);
    if (s === "bye") { goodbye(); return; }
    if (s === "how") exchange("ask_how", () => how(c.p));
    else if (s === "news") { const v = S.honor.value; exchange("ask_news", v > 35 ? "news_good" : v < -20 ? "news_bad" : "news_plain"); }
    else {
      const e = eats();
      exchange("ask_food", e ? e.kind : "eat_none", () => {
        if (!e) return;
        const free = !nav.waypoint && !(typeof story === "object" && story.blips && story.blips.length); if (free) { nav.waypoint = { x: e.x, z: e.z }; nav.route = null; }
        UIKIT.toast({ app: "Maps", title: e.name, body: free ? "Marked on your map." : "Close by. Your own route is still set.", secs: 6 });
      }, "point");
    }
  }
  function goodbye() {
    const c = T.c, p = c.p, warm = c.n > 2, seated = p._w && (p._w.sit || p._w.sitT > 0);
    exchange("bye", warm ? "bye_warm" : "bye_plain", (c, p, d) => { if (!seated) pedPlay(p, "bow", 0.3); if (warm) S.earn(0.8, "A good conversation"); remember(p, 1); later(Math.min(2, d), finish); }, null);
  }
  function sorry() {
    const c = T.c, p = c.p, ps = S.person(p);
    const yes = rnd() < ({ meek: 0.9, polite: 0.85, proud: 0.6, hothead: 0.5 }[ps.temper] || 0.7) - ((p._anger || 1) - 1) * 0.2 + S.honor.value / 300;
    T.stats.sorry++; turn("bow", 2.0); forgive(c, p, yes);
  }
  function forgive(c, p, yes) {
    exchange("sorry", yes ? "sorry_yes" : "sorry_no", (c, p, d) => {
      if (yes) { p._anger = 0; c.steps = ["bye"]; S.deed("amends"); pedPlay(p, "nod", 0.3); }
      else { p._cold = true; remember(p, -0.5); later(d, () => { p._anger = 0; finish(); }); }
    }, yes ? "nod" : "folded");
  }

  // ---- bow and disrespect: standing-hook.js decides the reply; this adds the words and what it leads to -----------------------------------
  T.lead = function (kind, p) {
    if (kind === "bow") return 0;
    T.stats.insults++; return seiko(p._anger ? "insult_more" : "insult") * 1000 * 0.85;
  };
  T.react = function (kind, p, r) {
    const c = begin(p); c.idle = 0; c.busy = 0;
    if (kind === "bow") {
      if (!p._anger) return false;
      forgive(c, p, rnd() < 0.7); return true;                                          // bowing to someone you have insulted is an apology
    }
    const temper = S.person(p).temper, a = p._anger = (p._anger || 0) + 1, room = !!p._room; c.steps = null; remember(p, -1);
    if (temper === "hothead" && a >= 2) { shove(p); return true; }
    if (r === "flee" || (temper === "meek" && a >= 2)) { later(0.2, () => they(p, "insult_hurt")); T.c = null; S.away(p); return true; }
    if (r === "backsdown" || r === "flinch") return false;
    if (a >= 3) {
      they(p, "insult_last"); T.c = null;
      if (room) { S.hold(p, "phone", 4); S.deed("disturb"); } else { keep(p, "square", 1.4); later(1.4, () => { if (/^(greet|walk|wander|idle|commute)$/.test(p.state)) { pedSet(p, "call"); p.crime = "disturb"; } }); }
      return true;
    }
    they(p, a === 1 && temper === "polite" ? "insult_hurt" : a >= 2 && temper !== "polite" ? "insult_last" : "insult_back");
    keep(p, temper === "polite" ? "folded" : "square", 9);
    if (a >= 2) stress(0.03);
    return true;
  };
  const stress = d => { vitals.stress = Math.min(1, vitals.stress + d); };
  function shove(p) {
    they(p, "shove"); keep(p, "shoving", 1.0); T.c = null;
    later(0.35, () => {
      if (S.dist(p) < 2.6) {
        const dx = player.pos.x - p.x, dz = player.pos.z - p.z, d = Math.hypot(dx, dz) || 1, nx = player.pos.x + dx / d * 0.7, nz = player.pos.z + dz / d * 0.7;
        if (!interior.active && !insideBuilding(nx, nz, 0.4)) { player.pos.x = nx; player.pos.z = nz; }
        vitals.health = Math.max(0.05, vitals.health - 0.06); stress(0.08); rumble(0.9, 0.4, 180); turn("stagger", 1.0);
        try { if (window.barks) barks.say("hurt", { x: player.pos.x, y: player.pos.y, z: player.pos.z, female: false, _bv: "~m0" }, { subtitle: false, gap: 0 }); } catch (e) { /* quiet */ }
      }
      later(0.7, () => { p._anger = 0; p._cold = true; if (p.state === "greet") S.hold(p, "square", 1.6); });
    });
  }
  // a scene in the street is something a patrol comes to look at
  if (typeof CRIMES === "object" && !CRIMES.disturb) CRIMES.disturb = { stars: 1, what: "Causing a scene in the street" };

  // ---- sharing food ------------------------------------------------------------------------------------------------------------------------
  function present() {                                                                    // the cheapest thing he could part with
    let best = null, bv = 9; for (const id in bag.counts) { const it = ITEM[id]; if (!it || (it.cat !== "food" && it.cat !== "drink") || !bag.counts[id]) continue; const v = (it.health || 0) - (it.stress || 0); if (v < bv) { bv = v; best = it; } } return best;
  }
  T.give = function () {
    const p = target(), it = present(); if (!p || !it || !S.onFoot() || S.dist(p) > 4 || p.state === "ask" || p.state === "follow") return false;
    if (T.c && T.c.busy > 0) return true;
    const c = begin(p), ps = S.person(p), no = (p._anger || 0) > 1 || stance(p) === "cold" || (ps.temper === "hothead" && rnd() < 0.5);
    exchange("gift", no ? "gift_no" : it.cat === "drink" ? "gift_drink" : "gift_yes", (c, p, d) => {
      if (no) return;
      if (!bagTake(it.id)) return;
      T.stats.gifts++; p._anger = 0; S.deed("share_food", { note: it.name }); remember(p, 2); c.steps = c.steps || ["how", "bye"];
      if (!(p._w && p._w.sit)) { keep(p, "munch", 12); if (window.eat) eat.handTo(p, it.id, 6); later(6, () => { if (p.clip === "munch") pedPlay(p, "idle", 0.3); }); }
    }, no ? "folded" : null);
    return true;
  };

  // ---- is there somebody to talk to -------------------------------------------------------------------------------------------------------
  T.hint = () => T.hintT > 0.5;
  function hintTick(dt) {
    const up = document.querySelector("#prompt.on, #iprompt.on") || (typeof wheel === "object" && wheel.open) || (S.req && S.dist(S.req.p) < 6);
    let ok = false;
    if (!up && !T.c && player.speed < 0.6 && S.onFoot()) for (const p of S.folk()) { const d = S.dist(p); if (d < 2.3 && !p._cold && !/^(dead|down|flee|call|cower|hands|greet)$/.test(p.state)) { const f = (p.x - player.pos.x) * -Math.sin(yaw) + (p.z - player.pos.z) * -Math.cos(yaw); if (f > 0.3 * d) { ok = true; break; } } }
    T.hintT = ok ? Math.min(1.2, T.hintT + dt) : Math.max(0, Math.min(0.9, T.hintT) - dt * 2);
  }

  T.tick = function (dt) {
    for (let i = 0; i < T.q.length; i++) { const j = T.q[i]; j.t -= dt; if (j.t <= 0) { T.q.splice(i--, 1); try { j.fn(); } catch (e) { console.warn("[talk]", e); } } }
    hintTick(dt);
    const c = T.c; if (!c) return;
    c.busy -= dt; c.idle += dt;
    if (!near(c.p) || (S.regard && S.regard !== c.p) || c.idle > 11 || !S.onFoot()) { if (!(S.regard === c.p && c.idle > 11)) finish(); else c.idle = 9; }
  };

  // ---- gestures -----------------------------------------------------------------------------------------------------------------------------
  const sc = window.storySeikoClips, pc = window.storyPeoplePoses;
  if (typeof sc === "function") window.storySeikoClips = function (make) {
    sc(make);
    const a = { UpperArmR: [0.35, 0, 0.16], ForearmR: [0, 0, 1.25], Neck: [0.04, 0, 0.03] }, b = { UpperArmR: [0.45, 0, 0.28], ForearmR: [0, 0, 1.0], Neck: [-0.03, 0, -0.03], Spine: [-0.03, 0, 0] };
    make("gesture", 2.2, [{ t: 0, pose: {} }, { t: 0.35, pose: a }, { t: 0.8, pose: b }, { t: 1.25, pose: a }, { t: 1.6, pose: b }, { t: 2.2, pose: {} }], false);
    make("stagger", 1.0, [{ t: 0, pose: {} }, { t: 0.14, pose: { Spine: [0.3, 0, 0], Chest: [0.16, 0, 0], Neck: [-0.25, 0, 0], UpperArmR: [0.3, 0, 0.7], UpperArmL: [0.3, 0, -0.7], ThighR: [-0.35, 0, 0], ShinR: [-0.3, 0, 0], ThighL: [0.25, 0, 0] }, drop: 0.04, shift: -0.08 }, { t: 0.5, pose: { Spine: [-0.15, 0, 0], UpperArmR: [0.2, 0, 0.35], UpperArmL: [0.2, 0, -0.35], ThighR: [-0.15, 0, 0], ShinR: [-0.15, 0, 0] }, drop: 0.02 }, { t: 1.0, pose: {} }], false);
  };
  if (typeof pc === "function") window.storyPeoplePoses = function (make) {
    pc(make);                                                                  // on the upper arm x lifts it out to the side, z forward (the left arm: -z)
    make("chatting", { UpperArmR: [0.4, 0, 0.2], ForearmR: [0, 0, 1.25], Neck: [0.03, 0, 0.05], Spine: [-0.02, 0, 0] });
    make("point", { UpperArmR: [1.6, -0.5, 0.6], ForearmR: [0.2, 0, -0.2], Neck: [0, -0.35, 0] });
    make("shoving", { UpperArmR: [0.1, 0, 1.2], ForearmR: [0.2, 0, 0.5], UpperArmL: [0.1, 0, -1.2], ForearmL: [0.2, 0, -0.5], Spine: [-0.22, 0, 0], ThighR: [0.3, 0, 0], ShinR: [-0.2, 0, 0] });
    make("munch", { UpperArmR: [0.25, 0, 0.5], ForearmR: [0, 0, 2.1], Neck: [-0.16, 0, 0] });
  };

  // ---- saving ------------------------------------------------------------------------------------------------------------------------------------
  const snap = window.snapshotSave, app = window.applySave, ng = window.newGameBackup;
  if (typeof snap === "function") window.snapshotSave = function () { const s = snap.apply(this, arguments); s.talk = { met: T.met }; return s; };
  if (typeof app === "function") window.applySave = function (s) { const r = app.apply(this, arguments); T.met = (s && s.talk && s.talk.met) || {}; return r; };
  if (typeof ng === "function") window.newGameBackup = function () { T.met = {}; return ng.apply(this, arguments); };
  T.stance = stance; T.next = p => next(p)[0]; T.how = how; T.eats = eats;
  window.shigoto = window.shigoto || {};
  window.shigoto.talk = () => ({ with: T.c ? S.who(T.c.p) : null, steps: T.c && T.c.steps, met: Object.keys(T.met).length, stats: T.stats, log: T.log.slice(-10) });
  console.log("[talk] " + T.version + ": people will talk to you");
})();
