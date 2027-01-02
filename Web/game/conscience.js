// What the tower does to him. (Duncan, 2027-01-02: "Through the game it will show his brain and moral decisions degrading as he navigates
// through the tough industry of white collar jobs.")
//
// Seiko breaks no locks and carries no gun. He signs things. This keeps one number, the wear on him (0 to 100), and lets it be seen:
//   it rises   with every mission at SOTI, whoever he tries to be, and much faster with every low choice (anything that costs honor at work)
//   it falls   with honest choices, with helping people in the street, and with a night in the family house in Mizuho
//
//   stage 0 Clear-headed · 1 Uneasy · 2 Making excuses · 3 Numb · 4 Someone else
//
//   in a conversation  (quest.js asks sway) the low answers come with an excuse; from stage 2 they come first; at 3 the honest ones fade;
//                      at 4 he has to reach for an honest answer twice
//   after a choice     a thought, and the thoughts change: guilt, then reasons, then nothing much
//   after work         small temptations, a few days apart, bigger with his rank. From stage 3 he has already done it before he notices, and
//                      the choice is whether to go back up and undo it
//   at night           he dreams about what he signed, and wakes up with stress still on him
//   from home          his parents notice before he does
//   on screen          cutscenes lose their colour, the edges of the picture close in, and Stats says how he is
//
// The endings are still decided by honor (saga.js). Nothing here blocks a choice: every answer can always be given.
// Console: conscience.status(), conscience.set(0-100), conscience.tempt(id), conscience.dream(). Off: ?conscience=0. Saved in story.career.mind.
(function () {
  "use strict";
  const C = window.career, Q = window.quest, G = C && C.saga;
  if (!C || !Q || !G) { console.warn("[Conscience] the story is not in this build"); return; }
  if (/[?&]conscience=0\b/.test(location.search)) { console.log("[Conscience] off"); return; }
  const M = window.conscience = { version: "1.0.0" };

  M.STAGES = [
    { at: 0, name: "Clear-headed", colour: "#35b36a" }, { at: 15, name: "Uneasy", colour: "#d6b23a" }, { at: 35, name: "Making excuses", colour: "#e0872e" },
    { at: 58, name: "Numb", colour: "#8a7f8f" }, { at: 80, name: "Someone else", colour: "#6d3a46" }];
  const PER_MISSION = 0.9;                                  // the job alone: Uneasy by mission 18, Making excuses by 40, with clean hands
  const LOW = 0.95, HIGH = 0.45;                            // a point of honor lost at work wears more than a point gained mends
  const floorOf = m => Math.min(44, Math.max(0, (m || 1) - 2) * PER_MISSION);
  const working = () => story.m >= 2 && !!story.career;

  function st() {
    const s = C.state();
    if (!s.mind) {
      // a save from before this existed: what he has already done counts
      const f = (s.saga && s.saga.flags) || {};
      s.mind = { v: Math.min(100, floorOf(story.m) + 6 * G.DIRTY.filter(k => f[k]).length), low: 0, good: 0, peak: 0, asked: {}, askDay: s.day || 0, dreamt: {}, restDay: -9 };
      s.mind.peak = stageOf(s.mind.v);
    }
    return s.mind;
  }
  M.state = st;
  const stageOf = v => { let i = 0; M.STAGES.forEach((x, k) => { if (v >= x.at) i = k; }); return i; };
  M.wear = () => working() ? st().v : 0;
  M.stage = () => stageOf(M.wear());
  M.name = () => M.STAGES[M.stage()].name;
  M.colour = () => M.STAGES[M.stage()].colour;
  const pick = (a, key) => { const t = pick.t, i = t[key] = ((t[key] === undefined ? Math.floor(Math.random() * a.length) : t[key]) + 1) % a.length; return a[i]; };
  pick.t = {};
  const think = (text, secs) => { M.last = text; UIKIT.toast({ app: "Seiko", body: "(" + text + ")", secs: secs || 5 }); };

  // ---- home notices -------------------------------------------------------------------------------------------------------------------------
  const HOME = [null,
    ["Mother", "You rang so late and hung up so early. Are you eating? You always say yes the same way now."],
    ["Father", "Your mother asked about the people you work with and you said it's just business. We grow rice, Seiko. Ring on Sunday."],
    ["Mother", "I told you old Hayashi had died and you said “noted”. Noted. I have been thinking about that word all day."],
    ["Father", "We are sending the money back. It is a lot of money. We did not know who it was from."]];
  function add(d) {
    if (!working() || !d) return;
    const s = st(), before = stageOf(s.v);
    s.v = Math.max(d < 0 ? Math.min(s.v, floorOf(story.m)) : 0, Math.min(100, s.v + d));
    const now = stageOf(s.v);
    if (now > s.peak) { s.peak = now; const h = HOME[now]; if (h) setTimeout(() => notify("Messages", h[0], h[1], 11), 14000); }
    if (now !== before) { C.emit("mind:stage", { stage: now, name: M.STAGES[now].name, from: before, wear: Math.round(s.v) }); show(); }
  }
  M.add = add;
  M.set = v => { const s = st(); s.v = Math.max(0, Math.min(100, v)); show(); return M.status(); };

  // ---- what he tells himself ---------------------------------------------------------------------------------------------------------------
  const AFTER_LOW = [
    ["I should have said something. I had the words. I had them ready.", "My hand did that. I watched it.", "Father would have asked me to say it again, slower.", "That was wrong. I know it was. I'll put it right tomorrow."],
    ["It was one thing. One thing isn't who you are.", "I'll make up for it. I'm keeping count.", "He'd have found somebody else to do it.", "Nobody was hurt. Nobody I could see."],
    ["Everyone on this floor has done worse.", "You can't help anyone from the street. You have to stay in to help.", "It's how it works. I didn't build it.", "If it were really wrong there would be a form for it."],
    ["Fine.", "What's for dinner.", "That used to take longer.", "They'll get over it. People do."],
    ["Next.", "He thanked me. They always thank you, if you do it slowly.", "I can't remember his face. It was four minutes ago.", "Akio was right. It's only heavy the first time."]];
  const AFTER_GOOD = [
    ["That was the right thing. It didn't even cost much.", "Be where you said you would be.", "I'd tell them about that one at home."],
    ["Good. I can still do that.", "My hands are shaking. Good.", "That felt like the boy on the train."],
    ["I nearly didn't. I want to remember that I nearly didn't.", "So I do still know what it looks like.", "There was an excuse right there and I left it on the table."],
    ["Where did that come from?", "Somebody said that in my voice. I think it was me.", "It hurt. I'd forgotten it's supposed to."],
    ["…Who was that?", "For a second the window had my face in it.", "I could still go home. There is still a train."]];
  let talkT = -99;
  const honorWas = Q.honor;
  Q.honor = function (d, label) {
    const r = honorWas.apply(this, arguments);
    try {
      if (working() && d && !/Kurogane-kai for life|Squeezed|Ran your places/.test(label || "")) {
        const s = st(), stage = M.stage();
        if (d < 0) { s.low++; s.lastLow = label || ""; } else s.good++;
        add(d < 0 ? -d * LOW : -d * HIGH);
        if (Math.abs(d) >= 2 && performance.now() - talkT > 9000) { talkT = performance.now(); setTimeout(() => think(pick((d < 0 ? AFTER_LOW : AFTER_GOOD)[stage], (d < 0 ? "l" : "g") + stage)), 5200); }
      }
    } catch (e) { console.warn("[Conscience]", e); }
    return r;
  };
  // kindness in the street mends him a little; the other thing doesn't help
  try {
    const H = window.standing && standing.honor;
    if (H && H.deed) { const deedWas = H.deed; H.deed = function () { const a = H.value, r = deedWas.apply(H, arguments), d = H.value - a; if (d) add(d > 0 ? -d * 0.35 : -d * 0.3); return r; }; }
  } catch (e) { /* standing off */ }
  C.on("mission:passed", d => { const s = st(); add(PER_MISSION); if (s.v < floorOf(d.mission + 1)) s.v = floorOf(d.mission + 1); show(); });

  // ---- how a choice looks to him --------------------------------------------------------------------------------------------------------------
  const EXCUSE = [[], ["just this once", "it's what he wants", "nobody would know"], ["it's only business", "everyone does it", "somebody has to", "they'd do the same"], ["easier", "quicker", "done by lunch"], ["of course", "obviously", "as always"]];
  const MONEY = ["", "you could send some home", "you've earned it", "take it", "small change"];
  const hash = t => { let h = 7; for (let i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) >>> 0; return h; };
  const reached = new WeakSet();
  M.sway = function (opts) {
    const g = M.stage(); if (!g || !opts || opts.length < 2) return opts;
    const seen = opts.map(o => {
      if (o.honor < 0) return Object.assign({}, o, { src: o, low: 1, note: o.note || (o.need ? "" : o.yen > 0 ? MONEY[g] : EXCUSE[g][hash(o.t) % EXCUSE[g].length]) });
      if (o.honor >= 2 && g >= 3) return Object.assign({}, o, { src: o, faint: true, hold: g >= 4 && !reached.has(o) });
      return o;
    });
    return g >= 2 ? seen.filter(o => o.low).concat(seen.filter(o => !o.low)) : seen;
  };
  // the first reach for an honest answer finds nothing there; the second finds it
  M.hesitate = function (o) {
    if (!o.src || reached.has(o.src)) return false;
    reached.add(o.src);
    think(pick(["The words won't come. I used to have them.", "I opened my mouth and the other thing nearly came out. Again.", "Say it. You know how it goes. Say it."], "h"), 3);
    return true;
  };

  // ---- small things, after work ---------------------------------------------------------------------------------------------------------------
  // { id, tier (the rank it starts at), who, say, low: {...}, good: {...}, mid?, done: what he finds he has already done (stage 3 on) }
  M.ASKS = [
    { id: "timecard", tier: 1, who: "Ishikawa", say: "I'll be late tomorrow. Tap my card when you come in? It's ten seconds. I'd do it for you.",
      low: { t: "“Leave it on my desk.”", honor: -2, why: "Clocked in for a friend who wasn't there" }, good: { t: "“I'll tell Gondō-san your train's bad. It is, isn't it?”", honor: 2, why: "Wouldn't fake a time card" },
      done: "Ishikawa's card is in your hand. You tapped it this morning. You don't remember deciding to." },
    { id: "taxi", tier: 1, who: "", say: "The expenses form has a line for taxi fares. You took the train. Nobody checks anything under two thousand yen.",
      low: { t: "Write ¥1,800.", honor: -2, yen: 1800, why: "Claimed for a taxi you never took" }, good: { t: "Write what the train cost.", honor: 2, yen: 320, why: "Claimed what you spent" },
      done: "The claim has already gone up. Taxi, ¥1,800. It's the same figure as last week. And the week before." },
    { id: "overtime", tier: 2, who: "Gondō", say: "The floor's overtime. We round it down to the half hour. We always have. It wants a manager's seal, and that's you now.",
      low: { t: "Seal it.", honor: -4, why: "Rounded your staff's overtime down" }, good: { t: "“I'll seal the real hours. They worked them.”", honor: 4, respect: 1, why: "Paid your staff for every minute" },
      done: "The overtime sheets are in the out tray, rounded down, and your seal is on every one. The ink is dry." },
    { id: "survey", tier: 2, who: "Mori", say: "Head office wants the floor's satisfaction at ninety. We're at eighty-six. If the one-star surveys were, you know, lost in the system…",
      low: { t: "“Things get lost.”", honor: -3, why: "Lost the bad surveys" }, good: { t: "“Eighty-six is good. Send eighty-six.”", honor: 3, why: "Sent the real number" },
      done: "Ninety-one percent. You look for the one-star surveys to read them. Then you remember where they went." },
    { id: "slide", tier: 3, who: "Kuroda", say: "That slide about the returns queue. Excellent. The president wants to know whose idea it was.",
      low: { t: "“Mine.”", honor: -4, favor: 1, why: "Took a junior's idea" }, good: { t: "“Satō's. Third floor, by the printer. He'd like to be asked.”", honor: 4, respect: 1, why: "Gave a junior his due" },
      done: "The minutes say the idea was yours. You read them through for mistakes, and initialled them." },
    { id: "reference", tier: 3, who: "HR", say: "Kimura has applied to Konto Mobile. They've asked us for a reference. She's the only one who can run the rota. If it were lukewarm, she'd stay.",
      low: { t: "Write “adequate”.", honor: -5, why: "Spoiled someone's way out to keep her" }, good: { t: "Write what she's worth.", honor: 5, respect: 1, why: "Wrote an honest reference" },
      done: "“Adequate.” It's a good word. It took you no time at all. Kimura said good morning to you today." },
    { id: "invoice", tier: 4, who: "Accounts", say: "The cleaning firm's invoice. Six people, a small outfit. If we sit on it until next quarter your department comes in under budget.",
      low: { t: "“Next quarter, then.”", honor: -6, yen: 120000, why: "Left a small firm unpaid to make your budget" }, good: { t: "“Pay it today. They clean this carpet.”", honor: 5, respect: 1, why: "Paid a small firm on time" },
      done: "Your bonus is in: under budget, three quarters running. Somebody else is cleaning the carpets now. You don't know since when." },
    { id: "clause", tier: 4, who: "Legal", say: "Page nine of the new phone contract. The price goes up after a year. It's in there. It's just… in grey. Customers don't read page nine.",
      low: { t: "“Leave it in grey.”", honor: -6, favor: 1, why: "Hid a price rise on page nine" }, good: { t: "“Page one. Black. Same size as the discount.”", honor: 6, respect: 2, why: "Put the price rise where people can see it" },
      done: "The contract went out with page nine in grey. An old lady from Mizuho has signed it. You recognise the village, not the name." },
    { id: "tip", tier: 5, who: "Kuroda", say: "Nothing in writing. The battery supplier will announce on Thursday. It won't be good for them. A man who sold on Wednesday would sleep very well.",
      low: { t: "“Wednesday.”", honor: -9, yen: 900000, why: "Traded on what you knew" }, good: { t: "“You didn't tell me that. And I'm telling Compliance that you did.”", honor: 7, respect: 2, reiko: 1, why: "Reported an inside tip" },
      done: "You sold on Wednesday. It was only when the money came in that you noticed you hadn't thought about it." },
    { id: "driver", tier: 5, who: "HR", say: "The van driver who collapsed. Ninety-one hours that week. The form has a box for “existing condition”. If it's ticked, it isn't ours.",
      low: { t: "Tick the box.", honor: -10, why: "Blamed a man's heart for his hours" }, good: { t: "Write “ninety-one hours”. Sign it. Ring his wife.", honor: 9, respect: 3, why: "Told the truth about a man who was worked sick" },
      done: "The form is closed: existing condition. Your signature is very neat. There's a voicemail from his wife you haven't played." },
    { id: "nakamura", tier: 6, who: "Secretary", say: "Nakamura from Procurement has been outside since four. He says he told you about the boilers in writing, twice. Shall I say you've gone?",
      low: { t: "“I've gone.”", honor: -7, why: "Hid from a man who warned you" }, good: { t: "“Send him in, and find me both letters.”", honor: 7, respect: 2, why: "Listened to a warning" },
      done: "You are on the back stairs. You always take the back stairs now. You had forgotten there was a reason." },
    { id: "widow", tier: 6, who: "Legal", say: "The family will take three million and sign that it wasn't the phone. They need it by Friday: the funeral. They haven't asked what the others were paid.",
      low: { t: "“Three million. Friday.”", honor: -12, favor: 2, why: "Bought a family's silence cheaply" }, good: { t: "“Pay what the others got. Nobody signs anything. And I'm going to the funeral.”", honor: 10, respect: 3, reiko: 1, why: "Did right by a family" },
      done: "Signed Friday. Three million. Legal sent a note that said “well handled”. You put it with the other notes that say that." }
  ];
  M.nodes = function (a) {
    const g = M.stage();
    const low = Object.assign({ end: true, score: 0 }, a.low), good = Object.assign({ end: true, score: 0 }, a.good);
    if (g < 3) return { start: { who: a.who, lines: [[a.who, a.say]], say: a.say, opts: g >= 1 ? [low, good] : [good, low] } };
    return { start: { lines: [["", a.done]], say: a.done, opts: [Object.assign(low, { t: "Leave it." }), Object.assign(good, { t: "Go back up and undo it.", yen: a.low.yen ? 0 : undefined })] } };
  };
  M.tempt = function (id) {
    const s = st(), a = M.ASKS.find(x => x.id === id); if (!a) return false;
    s.asked[a.id] = s.asked[a.id] || C.state().day || 1; s.askDay = C.state().day || 0;
    Q.talk(M.nodes(a), { score: 0, n: 0, flags: {} }, () => { try { saveGame(null, true); } catch (e) { /* none */ } }, M.stage() >= 3 ? "Before you go home" : a.who || "Before you go home");
    return true;
  };
  M.nextAsk = function () {
    const s = st(), t = G.tier(), day = C.state().day || 0;
    if (day - s.askDay < 3) return null;
    return M.ASKS.filter(a => a.tier <= t && !s.asked[a.id]).sort((a, b) => b.tier - a.tier)[0] || null;
  };

  // ---- at night -------------------------------------------------------------------------------------------------------------------------------
  const DREAMS = {
    did_favor: "He is carrying the bag to the port again. It gets heavier every street. When he opens it, it is full of rice.",
    hirata_signed: "Hirata is signing his name, over and over. Each time he looks up to ask if that one will do.",
    shredded: "The shredder is running. He can hear a voice in it, reading the pages aloud, very patiently, before they go.",
    lied_press: "Every camera in the room has his father behind it.", gave_bonuses: "He is handing out envelopes on the third floor. They thank him. Every envelope is empty.",
    sold_bad: "A schoolbag is ticking on the seat across from him. The train does not stop at his station.",
    shimizu_fired: "Shimizu is still at the desk. There is no chair, and no desk. Shimizu is still typing.",
    took_bribe: "The coins are warm. He puts them in his mouth so that nobody will hear them.",
    bribed_inspector: "Line three is running. There is a guard missing, and it is the one that was meant to be him.",
    stole_bribe: "He opens the fruit basket. It is full of hands.", perjured: "Three sentences. He says them at dinner, at the temple, at his own wedding. They are all he has left.",
    took_offer: "Fifty million yen, in old notes. He counts it. He counts it again. It is always one short, and the one is him.", haggled_offer: "Akio bows to him. Lower. Lower. There is a mirror on the floor.",
    sold_list: "A telephone is ringing in every house in Mizuho, and every one of them is his mother's.",
    betrayed_nakano: "Nakano walks ahead of him and doesn't look round. He calls her name. It comes out as his own.",
    voted_layoffs: "Six hundred people file past with cardboard boxes. In each box there is a smaller box."
  };
  const PLAIN = [null, ["He is on the train from Mizuho. Nobody has told him the stop.", "He is late. He is running up the stairs of the tower, and there is always one more floor."],
    ["Somebody is reading out a list of names. He is waiting to hear his. He is holding the list.", "The lift goes down past the lobby. It goes on going down. Everyone in it is facing the door."],
    ["An office, at night. All the chairs turn round. They are empty, and they are disappointed.", "He tries to tell his mother what he does all day. She nods. Her face is a form."],
    ["He sleeps without dreaming. It is the best sleep he has had in years.", "A boy gets off the train from Mizuho and asks him the way. He sends him the wrong way. It is quicker."]];
  M.dream = function (force) {
    const s = st(), g = M.stage(), f = G.state().flags || {};
    if (!g && !force) return null;
    const k = Object.keys(DREAMS).find(k => f[k] && !s.dreamt[k]);
    let text = null;
    if (k) { s.dreamt[k] = 1; text = DREAMS[k]; } else if (force || ((C.state().day || 0) - (s.dreamDay || -9)) >= 4) text = pick(PLAIN[Math.max(1, g)], "d" + g);
    if (!text) return null;
    s.dreamDay = C.state().day || 0;
    css();
    let el = document.getElementById("minddream"); if (!el) { el = document.createElement("div"); el.id = "minddream"; el.appendChild(document.createElement("p")); document.body.appendChild(el); }
    el.firstChild.textContent = text; el.classList.add("on");
    clearTimeout(M.dreamT); M.dreamT = setTimeout(() => el.classList.remove("on"), 3200 + text.length * 42);
    M.last = text; return text;
  };
  const sleepWas = C.sleep;
  C.sleep = function () {
    const r = sleepWas.apply(this, arguments);
    try {
      const g = M.stage(), d = M.dream();
      if (g) setTimeout(() => { try { if (typeof stressSetRaw === "function") stressSetRaw(0.05 * g + (d ? 0.04 : 0)); } catch (e) { /* older build */ } }, 1100);      // (a bad night leaves some of it on him)
    } catch (e) { console.warn("[Conscience] night:", e); }
    return r;
  };
  // a night in the house he grew up in
  const actWas = window.homeAct;
  if (typeof actWas === "function") window.homeAct = function () {
    let bed = false; try { const a = homeActs()[home.sel]; bed = !!a && a.id === "sleep" && !home.cur; } catch (e) { /* no home */ }
    const r = actWas.apply(this, arguments);
    try { if (bed && working() && (C.state().day || 0) - st().restDay >= 2) { st().restDay = C.state().day || 0; add(-9); setTimeout(() => think(M.stage() >= 3 ? "Mother had put my old blanket out. I didn't know what to say, so I said thank you, and it sounded like me." : "Rice steam. The stair that creaks. Nobody here wants anything signed.", 7), 2500); } } catch (e) { console.warn("[Conscience] home:", e); }
    return r;
  };

  // ---- on the screen -------------------------------------------------------------------------------------------------------------------------
  function css() {
    if (document.getElementById("mindcss")) return;
    const s = document.createElement("style"); s.id = "mindcss";
    s.textContent = `
#mindveil{position:fixed;inset:0;z-index:1;pointer-events:none;opacity:0;transition:opacity 4s;background:radial-gradient(ellipse at 50% 48%,rgba(10,12,18,0) 46%,rgba(10,12,18,.62) 100%)}
body[data-mind="2"] #mindveil{opacity:.3}
body[data-mind="3"] #mindveil{opacity:.6}
body[data-mind="4"] #mindveil{opacity:1}
body.titleup #mindveil{opacity:0}
body.cutscene[data-mind="2"]:not(:has(#cutover.dream)) canvas{filter:saturate(1.02) contrast(1.05)}
body.cutscene[data-mind="3"]:not(:has(#cutover.dream)) canvas{filter:saturate(.66) contrast(1.06) brightness(.98)}
body.cutscene[data-mind="4"]:not(:has(#cutover.dream)) canvas{filter:saturate(.34) contrast(1.1) brightness(.95)}
#minddream{position:fixed;inset:0;z-index:95;display:flex;align-items:center;justify-content:center;background:#050608;opacity:0;pointer-events:none;transition:opacity .9s}
#minddream.on{opacity:1}
#minddream p{width:min(620px,82vw);margin:0;text-align:center;color:#d9dce2;font:500 24px/1.5 'Konto Text','Konto Sans','Segoe UI',system-ui,sans-serif}
`;
    document.head.appendChild(s);
    const v = document.createElement("div"); v.id = "mindveil"; v.setAttribute("aria-hidden", "true"); document.body.appendChild(v);
  }
  function show() { css(); const g = String(M.stage()); if (document.body.dataset.mind !== g) document.body.dataset.mind = g; }

  // ---- the frame -----------------------------------------------------------------------------------------------------------------------------
  let t = 0, calm = 0;
  const tickWas = window.storyTick;
  if (typeof tickWas === "function") window.storyTick = function (dt) {
    tickWas.apply(this, arguments);
    t -= dt; if (t > 0) return; t = 0.5;
    try {
      show();
      if (!working()) return;
      const so = story.soti, free = story.step === "c:home" && story.m <= C.FINAL && so && player.placed && player.mode === "walk" && !interior.active && !cut.active && !C.menuState.on && !Q.active() && !drive.car && !drive.train && !phone.open && !paused && !wanted.stars &&
        Math.hypot(player.pos.x - so.door[0], player.pos.z - so.door[1]) < 60;
      calm = free ? calm + 0.5 : 0;
      if (calm >= 3) { calm = 0; const a = M.nextAsk(); if (a) M.tempt(a.id); }
    } catch (e) { console.warn("[Conscience] tick:", e); }
  };
  M.status = () => ({ stage: M.stage(), name: M.name(), wear: Math.round(M.wear() * 10) / 10, floor: floorOf(story.m), state: working() ? st() : null });
  console.log("[Conscience] " + M.version + " · " + M.ASKS.length + " temptations");
})();
