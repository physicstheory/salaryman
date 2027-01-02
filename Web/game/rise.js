// ---- Seiko's rise: the one list of what each rank at SOTI gives him ------------------------------------------------------------------------
// Duncan, 2027-01-02: "The story will focus on his rise to the top in which his safehouse will move from his starting apartment to the top of
// the most expensive apartment building in the country. His stage in his journey to the top will be [shown] by which office he has in [the]
// tower. Which floor he works on. His watch. His suits and ties. His car. His house."
//
// The story's ladder (career.saga, seven ranks) decides where he is; this file decides what that looks like. RISE.stage() is the answer, and
// RISE.sync() makes the world agree with it: a new home with its own street door, a better company car at SOTI's kerb, a suit and a tie in the
// wardrobe, and his own office on a higher floor, which he walks into before the day's work. Watches come from game/luxury.js (GIFTS.soti).
//
//   RISE.stage()      { n, rank, name, floor, office, home, car, suit, tie, fallen }     n = 1 (3F, shared desk) to 7 (58F, president)
//   RISE.sync(loud)   after a promotion, a jump or a load. Nothing happens when it already agrees.
//   RISE.show(n)      console: see a stage without playing to it (career.jump(m) moves the story itself)
// The rooms are game/rise-rooms.js, the tower he ends up on top of is game/rise-tower.js. Off: ?rise=0. Test: node Game/tools/rise-test.mjs
(function () {
  "use strict";
  const C = window.career; if (!C || !C.commute || !C.saga || /[?&]rise=0\b/.test(location.search)) return;
  const K = C.commute, G = C.saga, M = window.RISE = { version: "1.0.0", errors: [] };
  const fail = (e, w) => { M.errors.push(w + ": " + String(e).slice(0, 160)); console.warn("[Rise] " + w + ":", e); };

  // ---- the seven stages ------------------------------------------------------------------------------------------------------------------------
  const STAGES = M.STAGES = [
    { n: 1, rank: "agent", name: "Customer service", floor: 3, office: "A shared desk, 3F", home: null, car: null, suit: null },
    { n: 2, rank: "floor_manager", name: "Floor manager", floor: 3, office: "The manager's desk, 3F", home: null, car: "hatch", suit: "rise_2" },
    { n: 3, rank: "section_chief", name: "Section chief", floor: 12, office: "A small office with a door, 12F", home: "court", car: "sedan", suit: "rise_3" },
    { n: 4, rank: "dept_head", name: "Department head", floor: 27, office: "An office with a meeting table, 27F", home: "park", car: "saloon", suit: "rise_4" },
    { n: 5, rank: "director", name: "Director", floor: 41, office: "A corner office, 41F", home: "tenjo31", car: "lc500", suit: "rise_5" },
    { n: 6, rank: "md", name: "Managing director", floor: 52, office: "The width of the building, 52F", home: "tenjo47", car: "p918", suit: "rise_6" },
    { n: 7, rank: "president", name: "President of SOTI", floor: 58, office: "The president's office, 58F", home: "tenjotop", car: "chiron", suit: "rise_7" }
  ];
  const CARS = M.CARS = {
    hatch: { name: "white hatchback", colour: [0.93, 0.93, 0.91] }, sedan: { name: "silver sedan", colour: [0.3, 0.31, 0.33] }, saloon: { name: "black saloon", colour: [0.008, 0.008, 0.01] },
    lc500: { name: "blue LC 500 coupé", colour: [0.004, 0.012, 0.06] }, p918: { name: "green 918 Spyder", colour: [0.006, 0.035, 0.022] }, chiron: { name: "graphite Chiron", colour: [0.02, 0.013, 0.01] }
  };
  const HOMES = M.HOMES = {
    first: { name: "Hoshizora Heights 203", size: "One room, 25 m²", floor: 2 },
    court: { name: "Sakura Court 904", jp: "さくらコート", en: "SAKURA COURT", size: "One bedroom, 48 m²", floor: 9, near: [800, 2600], kinds: /^(flats|midrise|tower)$/, min: 24, colour: 0xd9b8b0, arrive: "Home. One bedroom, one real kitchen, nine floors up.", eat: "Rice, miso soup and a grilled mackerel. Cooked sitting nowhere near his bed." },
    park: { name: "Parkside Ōte 2103", jp: "パークサイド大手", en: "PARKSIDE OTE", size: "Two bedrooms, 92 m²", floor: 21, near: [300, 1500], kinds: /^(tower|midrise|flats|office|glass)$/, min: 45, colour: 0x3b4248, arrive: "Home. The twenty-first floor. The lift knows him now.", eat: "Steak, salad, a glass of something French. Eaten standing at the island." },
    tenjo31: { name: "Tenjō Residence 3101", tenjo: true, size: "Three bedrooms, 165 m²", floor: 31, arrive: "Tenjō Residence. The doorman bows before the door has finished opening.", eat: "The fridge was filled by somebody while he was out. He heats what is at the front." },
    tenjo47: { name: "Tenjō Residence 4702", tenjo: true, size: "Four bedrooms, 225 m²", floor: 47, arrive: "The forty-seventh floor. Very quiet. The piano came with the flat.", eat: "A chef's dinner in lacquer boxes, for one, at a table for eight." },
    tenjotop: { name: "Tenjō Residence, the penthouse", tenjo: true, size: "The whole top floor, 384 m²", floor: 56, arrive: "The top of Tenjō. There is nothing in the country above this floor but weather.", eat: "Whatever he likes, whenever he likes it. Tonight: cup noodles." }
  };

  // ---- where he is -------------------------------------------------------------------------------------------------------------------------------
  let peek = null;
  const on = () => typeof story === "object" && story.m >= 2 && !!story.career;
  const S = () => { const s = C.state(); return s.rise || (s.rise = {}); };
  M.fallen = () => !!(on() && story.career.saga && story.career.saga.ending === "fired");
  M.stage = function () {
    if (M.fallen()) return Object.assign({}, STAGES[0], { fallen: true, rank: "outsider", name: "No longer at SOTI", floor: 0, office: "None", car: null });
    const id = on() ? G.rankId() : "agent", i = Math.max(0, STAGES.findIndex(s => s.rank === id)); return Object.assign({ fallen: false }, STAGES[peek === null ? i : peek - 1]);
  };
  // the highest he has ever been: what is in his wardrobe stays his, whatever happens to the title
  M.best = () => Math.max(M.stage().n, (on() && S().best) || 1);

  // ---- homes ------------------------------------------------------------------------------------------------------------------------------------------
  const roof = p => { let h = 0; if (typeof solids === "undefined") return 30; for (const b of solids) if (b.h && Math.abs(b.c[0] - p.centre[0]) < p.size[0] / 2 && Math.abs(b.c[1] - p.centre[1]) < p.size[1] / 2) h = Math.max(h, b.h); return h; };
  function nearestStation(x, z) { let best = null, d = 1e9; ((world.cities[0] || {}).stations || []).forEach(s => { const q = Math.hypot(s.centre[0] - x, s.centre[1] - z); if (q < d) { d = q; best = s; } }); return best && { name: best.name, at: best.centre.slice(), d }; }
  const clearDoor = d => !(typeof insideBuilding === "function" && insideBuilding(d[0], d[1], 0.4)) && world.sampleHeight(d[0], d[1]) > 0.3;
  M.place = function (key) {
    const H = HOMES[key], so = story.soti, city = world.cities[0]; if (!H || !so || !city) return null;
    const out = (door, yaw, at, half) => { const st = nearestStation(door[0], door[1]); return { home: key, name: H.name, area: "Tōkonto", station: st ? st.name : "", stationAt: st ? st.at : door.slice(), door: door.slice(), yaw, at: at.slice(), out: half + 5 }; };
    if (H.tenjo && window.TENJO && TENJO.at) return out(TENJO.at.door, TENJO.at.yaw, TENJO.at.at, TENJO.half);
    const near = H.near || [300, 1900], kinds = H.kinds || /^(tower|glass|midrise)$/, min = H.min || 60; let best = null, score = -1e9;
    for (const p of city.plots || []) {
      if (p.shop || p.absorbed || p.tenjo || !kinds.test(p.kind)) continue;
      const d = Math.hypot(p.centre[0] - so.at[0], p.centre[1] - so.at[1]); if (d < near[0] || d > near[1]) continue;
      const st = nearestStation(p.centre[0], p.centre[1]), h = roof(p), sc = -(st ? Math.min(900, st.d) : 900) * 0.12 - Math.abs(h - min) * 1.6 - (p.kind === "flats" ? 0 : 12) - Math.abs(d - (near[0] + near[1]) / 2) * 0.015;
      if (sc <= score) continue;
      if (typeof plotFaceRoad === "function") try { plotFaceRoad(city, p); } catch (e) { /* as it was */ }
      const yaw = p.yaw * Math.PI / 180, half = p.size[1] * 0.5 + 1.4, door = [p.centre[0] + Math.sin(yaw) * half, p.centre[1] + Math.cos(yaw) * half];
      if (!clearDoor(door)) continue; score = sc; best = out(door, yaw, p.centre, half);
    }
    return best;
  };
  function moveHome(key) {
    const s = C.state(), r = S(); if (!s.flat) return false;
    if (!s.flat.home && !r.first) r.first = Object.assign({}, s.flat);
    const now = s.flat.home || null; if (now === key) return false;
    const next = key ? M.place(key) : r.first; if (!next) return false;
    s.flat = Object.assign({}, next); K._shop = null;
    if (K.entrance) { scene.remove(K.entrance); K.entrance.traverse(o => { if (o.isMesh) o.geometry.dispose(); }); K.entrance = null; }
    K.buildEntrance(); return true;
  }
  M.homeOf = () => { const f = story.career && story.career.flat; return f ? HOMES[f.home || "first"] : null; };
  // the door in the street: a canopy, planters and the name for an ordinary block; Tenjō has an entrance of its own
  const entranceWas = K.buildEntrance;
  K.buildEntrance = function () {
    const f = C.state().flat; if (!f || !f.home) return entranceWas.apply(this, arguments); if (K.entrance) return;
    const H = HOMES[f.home], g = new THREE.Group(); g.name = "home entrance"; g.position.set(f.door[0], world.surfaceY(f.door[0], f.door[1]), f.door[1]); g.rotation.y = f.yaw; scene.add(g); K.entrance = g;
    if (H.tenjo && window.TENJO && TENJO.at) return;
    try {
      const B = ShopRooms.batch(), A = ShopRooms.ownAtlas(1024, 256), dark = f.home === "park";
      ShopRooms.scope(A, () => {
        const uv = window.StationMall.signed(ShopRooms.print("rise|door|" + f.home, 512, 110, (x, w, h) => { x.fillStyle = dark ? "#23272b" : "#f4ece4"; x.fillRect(0, 0, w, h); x.fillStyle = dark ? "#e8dcc2" : "#7a4a44"; x.textAlign = "center"; SignShape.text(x, H.jp, w / 2, 56, w * 0.84, 50, "700 {}px " + (typeof JP === "string" ? JP : "sans-serif")); SignShape.text(x, H.en, w / 2, 91, w * 0.84, 23, "600 {}px " + (typeof UI === "string" ? UI : "sans-serif")); }));
        const k = dark ? "granite" : "limestone", c = dark ? 0x6a7076 : 0xf0e4da;
        B.box(k, 5.4, 0.14, 3.0, 0, 0.05, -0.5, { c }); B.box("darksteel", 5.8, 0.2, 2.8, 0, 3.15, -0.4); B.box("warmled", 5.0, 0.03, 2.0, 0, 3.04, -0.4);
        for (const s of [-1, 1]) { B.box(k, 0.5, 3.1, 0.5, s * 2.5, 1.55, 0.6, { c }); B.box(k, 1.2, 0.6, 0.6, s * 3.5, 0.3, 0.4, { c }); for (let i = 0; i < 4; i++) B.geo("leaf", new THREE.SphereGeometry(1, 10, 8), s * 3.5 + (i - 1.5) * 0.28, 0.82, 0.4, { sc: [0.24, 0.3, 0.24], c: 0x67874f }); }
        B.box(k, 5.0, 3.0, 0.2, 0, 1.5, -1.5, { c }); B.box("darksteel", 2.5, 2.6, 0.08, 0, 1.3, -1.38); for (const s of [-1, 1]) { B.box("warmled", 1.1, 2.4, 0.02, s * 0.6, 1.3, -1.33, { c: 0xffe3bd }); B.quad("glass", 1.1, 2.4, s * 0.6, 1.3, -1.3, null); B.box("chrome", 0.03, 0.9, 0.05, s * 0.1, 1.15, -1.28); }
        B.quad("goods", 2.6, 0.56, 0, 2.86, 1.02, uv); B.plate("darksteel", 2.7, 0.64, 0.03, 0, 2.86, 1.0); B.box("steel", 0.34, 0.6, 0.06, 1.85, 1.35, -1.36);
        B.build(g, "home entrance");
      });
    } catch (e) { fail(e, "entrance"); }
  };
  // the rooms: the first flat is career-commute's, the rest are rise-rooms'
  const roomWas = window.interiorRoom;
  window.interiorRoom = function (s, opts) {
    let R = null;
    if (s && s.brand === "flat" && window.RISE_ROOMS) { const f = C.state().flat; if (f && f.home) R = RISE_ROOMS.home(f.home); }
    else if (s && s.brand === "riseoffice" && window.RISE_ROOMS) R = RISE_ROOMS.office(M.stage().n);
    if (!R) return roomWas.apply(this, arguments);
    dress2(R); return R;
  };
  function dress2(R) { try { R.look(); } catch (e) { fail(e, "view"); } if (!R.tick) { let t = 0; R.tick = dt => { t += dt; if (t > 4) { t = 0; try { R.look(); } catch (e) { fail(e, "view"); } } }; } }
  if (INTERIOR_BRANDS.indexOf("riseoffice") < 0) INTERIOR_BRANDS.push("riseoffice");

  // ---- the company car --------------------------------------------------------------------------------------------------------------------------------
  function swapCar(kind) {
    const s = C.state(); if (!s.car) return false;
    const r = K.car(); if ((s.car.kindName || "hatch") === (kind || "") && !s.carGone && (!r || r.kindName === kind)) return false;
    if (drive.car && drive.car.rec && drive.car.rec === r) return false;           // not out from under him
    const i = drive.parked.indexOf(r); if (i >= 0) drive.parked.splice(i, 1);
    if (!kind) { s.carWas = s.car; s.car = null; s.carGone = true; return true; }
    s.carGone = false; s.car.kindName = kind; s.car.fuel = Math.max(s.car.fuel || 0, 30); s.car.warned = 0; K.giveCar(null, true); return true;
  }
  // career-commute asks what to park
  M.carSpec = function () { const s = C.state(), k = (s.car && s.car.kindName) || "hatch", c = CARS[k] || CARS.hatch; return { kindName: k, kind: carKindIndex(k), colour: c.colour.slice(), name: k === "hatch" ? "SOTI company car" : "SOTI company car, " + c.name }; };

  // ---- suits and ties ------------------------------------------------------------------------------------------------------------------------------------
  // The cloth is woven by Tools/characters/build_rise_suits.py on the two realistic suits' bodies; the tie is painted here, over its own folds.
  const SUITS = M.SUITS = [
    { id: "rise_2", n: 2, name: "Navy twill, off the peg", base: "suit_charcoal", tie: "stripe" }, { id: "rise_3", n: 3, name: "Grey flannel, two fittings", base: "suit_charcoal", tie: "grenadine" },
    { id: "rise_4", n: 4, name: "Navy chalk stripe, made to measure", base: "suit_charcoal", tie: "silver" }, { id: "rise_5", n: 5, name: "Glen check, double vents", base: "suit_check", tie: "dots" },
    { id: "rise_6", n: 6, name: "Midnight herringbone, bespoke", base: "suit_check", tie: "bronze" }, { id: "rise_7", n: 7, name: "Ink stripe, the president's tailor", base: "suit_check", tie: "crimson" }
  ];
  const dia = (g, W, H, step, wide, cols) => { g.save(); g.translate(W / 2, H / 2); g.rotate(-0.7); for (let x = -W; x < W; x += step) cols.forEach(([c, o, w]) => { g.fillStyle = c; g.fillRect(x + o * step, -W, w * wide, W * 2); }); g.restore(); };
  const weave = (g, W, H, a) => { for (let y = 0; y < H; y += 2) for (let x = (y / 2) % 2 * 2; x < W; x += 4) { g.fillStyle = "rgba(255,255,255," + a + ")"; g.fillRect(x, y, 2, 1); g.fillStyle = "rgba(0,0,0," + a + ")"; g.fillRect(x, y + 1, 2, 1); } };
  const dots = (g, W, H, s, r, c) => { g.fillStyle = c; for (let y = 0, j = 0; y < H; y += s, j++) for (let x = (j % 2) * s; x < W; x += s * 2) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); } };
  const TIES = M.TIES = {
    stripe: { n: 2, name: "Burgundy stripe", base: "#5e1b2a", draw: (g, W, H) => dia(g, W, H, 26, 1, [["#d8cdb4", 0, 3], ["#2a3350", 0.4, 7]]) },
    grenadine: { n: 3, name: "Navy grenadine", base: "#1d2946", draw: (g, W, H) => weave(g, W, H, 0.16) },
    silver: { n: 4, name: "Silver blue silk", base: "#8799ad", draw: (g, W, H) => { weave(g, W, H, 0.07); dia(g, W, H, 15, 1, [["rgba(255,255,255,.22)", 0, 3]]); } },
    dots: { n: 5, name: "Wine, pin dots", base: "#54132a", draw: (g, W, H) => dots(g, W, H, 8, 1.5, "#ecdcc4") },
    bronze: { n: 6, name: "Bronze silk", base: "#86613a", draw: (g, W, H) => { weave(g, W, H, 0.1); dots(g, W, H, 11, 2.6, "rgba(56,34,16,.55)"); } },
    crimson: { n: 7, name: "Crimson silk", base: "#96101f", draw: (g, W, H) => { weave(g, W, H, 0.05); dia(g, W, H, 9, 1, [["rgba(0,0,0,.12)", 0, 2]]); } }
  };
  const CROP = { suit_charcoal: [788, 1777, 1218, 2042, "tie_charcoal.png"], suit_check: [788, 1796, 1218, 2042, "tie_check.png"] };
  M.unlocked = o => { const s = SUITS.find(q => q.id === (o.id || o)); return !s || s.n <= M.best(); };
  // the wardrobe's list as it arrives: his suits go in after the ones from the shops (konto.html, where wardrobe.list is set)
  M.outfits = function (list) {
    if (!list || !list.length) return list;
    SUITS.forEach(s => { const b = list.find(o => o.id === s.base); if (b && !list.some(o => o.id === s.id)) { list.push({ id: s.id, name: s.name, file: b.file, rise: true }); if (typeof SUIT_IDS !== "undefined" && SUIT_IDS.indexOf(s.id) < 0) SUIT_IDS.push(s.id); } });
    return list;
  };
  const img = url => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error("missing " + url)); i.src = url; });
  let turn = 0, worn = null;
  M.tieOf = id => { const s = SUITS.find(q => q.id === id); if (!s) return null; const t = on() && S().tie; return t && TIES[t] && TIES[t].n <= M.best() ? t : s.tie; };
  function cloth(id) {
    const base = id && CROP[id] ? id : (SUITS.find(s => s.id === id) || {}).base; if (!base || !player.obj) return null; const key = base === "suit_check" ? /^m016_body/i : /^m020_body/i; let hit = null;
    player.obj.traverse(o => { if (o.isMesh) [].concat(o.material).forEach(m => { if (!hit && m && key.test(m.name || "")) hit = m; }); }); return hit;
  }
  // after Seiko has changed: a rise suit gets its cloth and its tie, and a shop suit on the same body gets its own cloth back
  M.dress = async function (id) {
    const t = ++turn, s = SUITS.find(q => q.id === id), m = cloth(id); if (!m) { if (s) fail("no body material", "suit"); return false; }
    const own = m.userData.riseOwn || (m.userData.riseOwn = m.map);
    if (!s) { if (m.map !== own) { m.map = own; m.needsUpdate = true; } return true; }
    try {
      const c = CROP[s.base], tie = TIES[M.tieOf(id)], dir = "people/real/suits/", [a, k] = await Promise.all([img(dir + id + ".jpg"), img(dir + c[4])]); if (t !== turn) return false;
      const lean = window.GPU_GUARD && GPU_GUARD.on, N = lean ? 1024 : 2048, q = N / 2048, cv = document.createElement("canvas"); cv.width = cv.height = N; const g = cv.getContext("2d"); g.drawImage(a, 0, 0, N, N);
      const w = c[2] - c[0], h = c[3] - c[1], tc = document.createElement("canvas"); tc.width = w; tc.height = h; const x = tc.getContext("2d"); x.fillStyle = tie.base; x.fillRect(0, 0, w, h); tie.draw(x, w, h); x.globalCompositeOperation = "hard-light"; x.globalAlpha = 0.3; x.drawImage(k, 0, 0, w, h); x.globalAlpha = 1; x.globalCompositeOperation = "destination-in"; x.drawImage(k, 0, 0, w, h);
      g.drawImage(tc, c[0] * q, c[1] * q, w * q, h * q);
      const T = new THREE.CanvasTexture(cv); T.encoding = THREE.sRGBEncoding; T.flipY = own ? own.flipY : false; if (own) { T.wrapS = own.wrapS; T.wrapT = own.wrapT; T.anisotropy = Math.max(4, own.anisotropy || 1); }
      if (worn && worn !== m.map) worn.dispose(); const old = m.map; m.map = T; m.needsUpdate = true; if (old && old !== own) old.dispose(); worn = T; M.wearing = { id, tie: M.tieOf(id) }; return true;
    } catch (e) { fail(e, "suit"); return false; }
  };
  // the ties, from the wardrobe
  M.tieMenu = function () {
    const mine = Object.keys(TIES).filter(k => TIES[k].n <= M.best()), now = M.tieOf(player.outfit);
    if (!now) { say("A tie wants one of his SOTI suits under it.", 3); return; }
    const close = () => { interior.modal = null; interior.cardEl.classList.remove("on"); };
    interior.modal = { kind: "custom", head: "Ties", body: "Now: " + TIES[now].name + ".", sel: Math.max(0, mine.indexOf(now)), opts: mine.map(k => [k, TIES[k].name + (k === now ? "  ✓" : ""), () => { close(); S().tie = k; M.dress(player.outfit); say(TIES[k].name + ".", 2.5); saveGame(null, true); }]).concat([["close", "Close", close]]) };
    player.speed = 0; if (interior.prompt) interior.prompt.classList.remove("on"); interiorModalDraw();
  };
  M.wardrobeExtra = close => M.best() >= 2 && SUITS.some(s => s.id === player.outfit) ? [["ties", "Change his tie…", () => { close(); M.tieMenu(); }]] : [];
  // the morning after a promotion he puts on the suit that goes with it, unless he dressed himself in something that is not a suit
  function newSuit() { const r = S(), st = M.stage(); if (!r.suit || st.fallen) return; const id = r.suit; r.suit = null; const L = (typeof wardrobe === "object" && wardrobe.list) || []; if (!L.some(o => o.id === id)) return; if (!storyWearingSuit() && player.outfit !== "office") return; r.tie = null; story.wearing = id; seikoOutfit(id, true); setTimeout(() => notify("Wardrobe", "A new suit", SUITS.find(s => s.id === id).name + ". " + TIES[SUITS.find(s => s.id === id).tie].name + " tie.", 7), 2600); }

  // ---- his own office --------------------------------------------------------------------------------------------------------------------------------------
  const GREET = { 3: "12F. A door that closes, and a window.", 4: "27F. Somebody has sharpened all the pencils.", 5: "41F. From here the trains make no sound.", 6: "52F. The carpet starts at the lift.", 7: "58F. It was Akio's. It is his now." };
  const officeShop = () => { const so = story.soti; return { brand: "riseoffice", name: "SOTI Tower " + M.stage().floor + "F", door: so.door, yaw: so.yaw, city: "Tōkonto", built: true, safe: false }; };
  M.enterOffice = function () {
    const st = M.stage(); if (st.n < 3 || !window.RISE_ROOMS || !story.soti || interior.active) return false;
    if (!interiorEnter(officeShop())) return false;
    say("*ding*  " + GREET[st.n], 4); C._doorCool = Infinity; M._hold = true; return true;
  };
  const working = () => story.step === "c:toWork" || story.step === "c:floor";
  const arriveWas = C.arrive;
  C.arrive = function () {
    const m = gameMinutes(), st = M.stage();
    if (M._through || st.n < 3 || !working() || (story.step === "c:toWork" && (m < 6 * 60 || m > 20 * 60)) || interior.active) return arriveWas.apply(this, arguments);
    if (!M.enterOffice()) return arriveWas.apply(this, arguments);
    M._in = m;                                                              // on time is when he walked in, not when he put his cup down
    storyObjective("Start the day: your desk, " + st.floor + "F", "The office is yours. The work is still everybody's."); return true;
  };
  // at his desk: down in the lift to whatever the day is
  M.startDay = function () {
    if (!working()) { say(st0() + " Nothing on the desk that can't wait until morning.", 3.5); return; }
    interiorLeave(true); M._through = true; C.clockedIn = M._in; C._doorCool = clock + 4; M._hold = false;
    try { C.arrive(); } catch (e) { fail(e, "arrive"); } finally { M._through = false; C.clockedIn = null; M._in = null; }
  };
  const st0 = () => hhmmNow() + "."; const hhmmNow = () => { const m = Math.floor(gameMinutes()); return Math.floor(m / 60) % 24 + ":" + String(m % 60).padStart(2, "0"); };
  C.prompts.push({
    text: () => { const so = story.soti; if (!on() || !so || drive.car || drive.train || !player.placed || player.mode !== "walk" || (working() && !M._hold) || (!working() && !/^(c:home|free)$/.test(story.step)) || M.stage().n < 3) return null; return Math.hypot(player.pos.x - so.door[0], player.pos.z - so.door[1]) < 4.2 ? "Your office · " + M.stage().floor + "F" : null; },
    use: () => { if (working()) { M._hold = false; C._doorCool = 0; return C.arrive() !== false; } return M.enterOffice(); }
  });
  // the president's office is where the president's scenes are played (game/quest.js asks storyOfficeRoom for the room)
  let his = false;
  if (window.quest && typeof storyOfficeRoom === "function") {
    const Q = window.quest, officeWas = Q.office, leaveWas = Q.officeLeave, oldRoom = window.storyOfficeRoom;
    window.storyOfficeRoom = function () { if (his && window.RISE_ROOMS) { const R = RISE_ROOMS.office(7); if (R) { dress2(R); return R; } } return oldRoom.apply(this, arguments); };
    Q.office = function (lines, o, then) { his = !!(o && o.behindDesk && o.noAkio); return officeWas.apply(this, arguments); };
    Q.officeLeave = function () { const R = interior.rooms["rise:office7"]; if (Q.inOffice && R) R.group.visible = false; his = false; return leaveWas.apply(this, arguments); };
  }

  // ---- the things in the rooms ---------------------------------------------------------------------------------------------------------------------------------
  const spotWas = window.interiorSpotAct;
  window.interiorSpotAct = function (sp) {
    if (!sp || typeof sp.act !== "string" || sp.act.indexOf("rise:") !== 0) return spotWas.apply(this, arguments);
    player.speed = 0; if (interior.prompt) interior.prompt.classList.remove("on"); const a = sp.act.slice(5);
    if (a === "work") M.startDay();
    else if (a === "eat") { const H = M.homeOf(); vitals.stress = clamp01((vitals.stress || 0) - 0.08); vitals.health = Math.min(1, (vitals.health || 1) + 0.08); if (window.eat && eat.fill) eat.fill(0.5); else if (vitals.food !== undefined) vitals.food = Math.min(1, vitals.food + 0.5); say(H && H.eat || "Dinner.", 4); }
  };
  // what he says coming through his own door (career-commute's prompt)
  M.welcome = function () { const H = M.homeOf(); if (!H || !H.arrive) return false; say(H.arrive, 4); if (story.step === "c:home") storyObjective("Get some sleep", "Tomorrow: SOTI by 9:00."); return true; };
  const goHomeWas = C.goHome;
  C.goHome = function () {
    const r = goHomeWas.apply(this, arguments), s = C.state(), f = s.flat; if (!f || !f.home) return r;
    const so = story.soti, d = so ? Math.hypot(f.door[0] - so.door[0], f.door[1] - so.door[1]) : 0, H = HOMES[f.home];
    storyObjective("Go home: " + f.name, (d < 1100 ? "About " + Math.max(3, Math.round(d / 80)) + " minutes on foot from the tower" : "Nearest station: " + f.station.replace(/ Station$/, "")) + (s.car ? ", or the car." : ".") + " " + ord(H.floor) + " floor."); saveGame(null, true); return r;
  };
  const ord = n => n + (n % 10 === 1 && n !== 11 ? "st" : n % 10 === 2 && n !== 12 ? "nd" : n % 10 === 3 && n !== 13 ? "rd" : "th");

  // ---- making the world agree -----------------------------------------------------------------------------------------------------------------------------------
  M.sync = function (loud) {
    if (!on() || !world || !world.cities || !story.soti) return false;
    const st = M.stage(), r = S(), was = r.n || 1; let moved = false, car = false;
    try { moved = moveHome(st.home); } catch (e) { fail(e, "home"); }
    try { if (st.fallen ? C.state().car : st.n >= 2) car = swapCar(st.car); } catch (e) { fail(e, "car"); }
    if (st.n > (r.best || 1)) r.best = st.n;
    if (r.n !== st.n || !!r.fallen !== st.fallen) { if (st.n > was && st.suit) r.suit = st.suit; r.n = st.n; r.fallen = st.fallen; M.news(st, loud, moved, car); }
    return moved || car;
  };
  M.news = function (st, loud, moved, car) {
    if (!loud) return; const f = C.state().flat, q = []; const H = st.home && HOMES[st.home];
    if (st.fallen) q.push(["Messages", moved ? "Tenjō Residence, front desk" : "SOTI Fleet", moved ? "Your belongings have been sent on. The keys to your old flat in " + f.area + " still work." : "The company car has been collected. Thank you."]);
    else { if (st.n >= 3) q.push(["Messages", "SOTI General Affairs", "Your new office is ready: " + st.office.toLowerCase().replace(/(\d+)f$/, "$1F") + ". Use the tower's door."]); if (moved && H) q.push(["Messages", "SOTI Housing", "You have been moved. " + H.name + ", " + ord(H.floor) + " floor. " + H.size + ". Your things are already there."]); if (car && st.n >= 3) q.push(["Messages", "SOTI Fleet", "Your " + CARS[st.car].name + " is outside the tower. The old one has gone back."]); }
    q.forEach((n, i) => setTimeout(() => notify(n[0], n[1], n[2], 9), 9500 + i * 5200));
  };
  const jumpedWas = G.jumped; G.jumped = function () { const r = jumpedWas.apply(this, arguments); M.sync(false); return r; };      // career.jump wakes him in the right home
  let loudNext = false; C.on("promotion", () => { M.sync(true); }); C.on("ending", d => { if (d.ending === "fired") loudNext = true; });
  const startWas = C.startDay; C.startDay = function () { const r = startWas.apply(this, arguments); try { M.sync(false); newSuit(); } catch (e) { fail(e, "morning"); } return r; };
  let beat = 0; const tickWas = window.storyTick;
  window.storyTick = function (dt) {
    const r = tickWas.apply(this, arguments); beat += dt || 0;
    if (M._hold && !interior.active && story.soti && Math.hypot(player.pos.x - story.soti.door[0], player.pos.z - story.soti.door[1]) > 8) { M._hold = false; C._doorCool = 0; }
    if (beat > 1.5) { beat = 0; if (on() && !cut.active && !interior.active && !(typeof title === "object" && title.on)) { M.sync(loudNext); loudNext = false; } }
    return r;
  };
  M.show = function (n) { peek = n ? Math.max(1, Math.min(7, n | 0)) : null; if (peek) { S().best = Math.max(S().best || 1, peek); if (!C.state().flat) K.assignFlat(null, true); if (peek >= 2 && !C.state().car) K.giveCar(null, true); } M.sync(false); return M.stage(); };

  // ---- the climb, on the pause menu's Stats page -------------------------------------------------------------------------------------------------------------
  M.card = function () {
    if (!on()) return ""; const st = M.stage(), esc = t => String(t).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])), f = C.state().flat, H = M.homeOf();
    const L = (typeof wardrobe === "object" && wardrobe.list) || [], o = L.find(q => q.id === player.outfit), w = window.luxury && luxury.watch && luxury.watch(), tie = M.tieOf(player.outfit), car = C.state().car;
    const row = (a, b) => "<div><span>" + a + "</span><b>" + esc(b) + "</b></div>", next = st.fallen ? null : STAGES[st.n];
    return '<div class="mtile mwide mrise"><span>The climb</span><b>' + esc(st.name) + '</b><ol aria-label="Floors he has worked on">' + STAGES.map(q => q.n === 2 ? "" : '<li class="' + (st.fallen ? "" : q.floor < st.floor ? "done" : q.floor === st.floor ? "now" : "") + '">' + (q.floor + "F") + "</li>").join("") + "</ol><section>" +
      row("Office", st.office) + row("Home", f ? f.name + (H ? ", " + H.size.split(", ").pop() : "") : "A capsule for the night") + row("Car", car ? CARS[car.kindName || "hatch"].name.replace(/^./, c => c.toUpperCase()) : "The train") + row("Watch", w ? (w.name || w.model || "On his wrist") : "None") + row("Suit", o ? o.name : "His own clothes") + row("Tie", tie ? TIES[tie].name : "None") + "</section>" +
      (next ? "<p>Next: " + esc(next.name.toLowerCase().replace("soti", "SOTI")) + ", " + next.floor + "F" + (next.home ? ", and " + esc(HOMES[next.home].name) : "") + ".</p>" : "") + "</div>";
  };
  const style = document.createElement("style"); style.textContent = `
#pstats .mrise{grid-column:1/-1;row-gap:12px}#pstats .mrise>b{font-size:30px}
.mrise ol{list-style:none;display:flex;gap:6px;margin:0;padding:0}.mrise li{flex:1;padding:7px 0;text-align:center;border-radius:10px;background:rgba(255,255,255,.1);color:rgba(255,255,255,.55);font:600 14px/1.2 var(--ui);font-variant-numeric:tabular-nums}
.mrise li.done{background:rgba(255,255,255,.22);color:#fff}.mrise li.now{background:var(--m-hot,#f6f1e7);color:var(--m-ink,#191c28)}
#pstats .mrise section{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:12px 26px}#pstats .mrise section b{display:block;font:600 16px/1.35 var(--ui)}#pstats .mrise section span{display:block;font-size:13px}
.mrise p{margin:0;font:400 14px/1.4 var(--ui);color:rgba(255,255,255,.72)}`; document.head.appendChild(style);

  console.log("[Rise] " + M.version + " · seven stages, from 3F to 58F");
})();
