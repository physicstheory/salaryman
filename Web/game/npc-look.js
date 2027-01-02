// ---- NPC looks: nobody in Tōkonto shares a face or a wardrobe -------------------------------------------------------------------------
// Duncan, 2027-01-01: "make NPCs have variation in there faces and clothing and that changes in different regions and on different
// weather days". The cast is 25 bodies with seven heads between them; this file makes each person who wears one of them somebody else.
//
//   face      the head is re-sculpted (jaw, chin, cheekbones, nose, eyes, brow, mouth, ears, hair volume) into a set of different faces,
//             made once per head and shared; on top of that each person has their own skin tone, hair colour, stubble, moustache,
//             lipstick, mole, and the lines and grey of their age
//   build     slim, ordinary or heavy
//   clothes   the body's own clothes are dyed (people/real/looks: which part of each colour map is jacket, shirt, tie, trousers) and
//             patterned, and real garments are cut to fit the body they go on: coats, parkas, raincoats, happi, yukata, aprons,
//             high-visibility vests, hats, hoods, scarves, towels, glasses, masks, bags, boots
//   place     every ward and town dresses its own way (STYLES): suits in Nijubashi, hard hats in Kurotani, straw hats and towels in
//             Mizuho, rubber boots on the coast, long padded coats in Seoul, flowered shirts on Kohana, yukata at Ryūjima's hot spring
//   weather   a temperature is worked out from the month, the hour, the place and the sky, and people dress for it. When rain starts
//             the umbrellas go up along the street; on a hot clear day there are parasols and sun hats
//
// The same person (the realism engine's census seed) always has the same face and taste; only what they put on follows the day.
// Story people are never touched: pplFigure(e, h, { look: false }). Cost: one extra draw for somebody's garments, one for an umbrella.
//
// API   NPC_LOOK.at(x, z) the style of a place   .climate(x, z) { style, temp, rain, sun, hour }   .plan(e, opts) what somebody would wear
//       p.look on everyone in peds.list: { seed, age, skin, kit, brolly, describe }   NPC_LOOK.report()
// Test  node Game/tools/npc-look-test.mjs   Viewer  Web/engine/street-cast.html   Off  ?npclook=0   Force weather  shigoto.weather("rain")
(function () {
  "use strict";
  if (typeof THREE === "undefined") return;
  const NL = window.NPC_LOOK = { version: "1.0.0", on: !/[?&]npclook=0\b/.test(location.search), force: null, stats: { looks: 0, faces: 0, kits: 0, kitMs: 0, brollies: 0 } };
  if (!NL.on) { console.log("[NPC looks] off"); return; }
  const V3 = THREE.Vector3, clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t;
  const sst = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const tier = () => typeof gfx !== "undefined" && gfx.tier || "high";
  const base = (document.currentScript && document.currentScript.src || "").replace(/game\/npc-look\.js.*$/, "");
  function rng(seed) { let a = (seed >>> 0) ^ 0x9e3779b9; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const lin = {}; const colour = hex => lin[hex] || (lin[hex] = new THREE.Color(hex).convertSRGBToLinear());

  // ================================================================ where: how each place dresses
  // biz: the share in office clothes; old: how far the crowd leans to the old (-1 to 1); dye: bleached or coloured hair; the rest are chances
  const C = {
    suits: ["#1c1f2b", "#15161a", "#2b2d33", "#23304a", "#3a3c42", "#2e2722", "#454b57", "#1f2a2a"], suitsW: ["#1d1e24", "#2a2f3f", "#6d5f55", "#8a8178", "#3b3f4a", "#a79a8b", "#5a3038", "#c9bfb0"],
    shirts: ["#f2f2ee", "#f2f2ee", "#f2f2ee", "#c4d4e8", "#e9d5da", "#dfe3e8"], ties: ["#7a1f2a", "#1f2f5c", "#31523f", "#5b3a73", "#8a5a1e", "#39414d", "#2f6d86"],
    city: ["#ece8df", "#22242a", "#8a9099", "#b9a68a", "#4d5b4a", "#2f4260", "#a04a3c", "#d9c7a8", "#6a4a5e", "#7d9bb5"], bright: ["#b9584c", "#c79a45", "#45807b", "#5675a6", "#efece4", "#b27c95", "#736aa0", "#1c1d22", "#859c6c"],
    flash: ["#17171b", "#5c1228", "#d9b24a", "#3a1f5c", "#f1eee8", "#0f3d4a", "#c43a6a", "#2a2a30"], earth: ["#6b5a42", "#3d4a3a", "#7c7260", "#2c3a56", "#8f7d60", "#a7a08c", "#54402f", "#49586b"],
    work: ["#4a5a6a", "#3f5a78", "#6d7468", "#8b8f8c", "#2f3f55", "#7a6a4c"], sea: ["#1f3d63", "#f0eee6", "#2f6e8c", "#b33a32", "#dfe7ea", "#3a4f66", "#e3b23c"],
    seoul: ["#efece6", "#d8cdbd", "#1a1b1f", "#a9adb5", "#b8c7d9", "#8f7f70", "#f5dfe2", "#50565f"], isle: ["#dd7a60", "#3c98a1", "#e3c26c", "#f4f1e8", "#4b8a65", "#c2608a", "#486fb0", "#dd9a58"],
    denim: ["#3a5676", "#2b3f5a", "#6f8cab", "#1d2635", "#8ea3b8"], slacks: ["#23242a", "#4a4640", "#8d7c62", "#5d6470", "#37413a", "#b3a68f"], field: ["#3c4a5e", "#5a5345", "#474f3e", "#2c3443", "#6e6350"],
    coats: ["#33363f", "#34415a", "#6b6a6f", "#b08f63", "#57443b", "#858a93"], coatsW: ["#c9a87c", "#d9d0c2", "#3a3c44", "#8b5a5a", "#6e7687", "#a33d3d", "#4b5f52"], puffs: ["#34373e", "#3f6450", "#33497a", "#b9432f", "#d8a62e", "#737a82", "#ece9e2"],
    rain: ["#f2c521", "#3a7fbf", "#2f4b3c", "#e8743b", "#c9ced6", "#22324d"], wool: ["#8c2f2f", "#d8cfc0", "#2c3a56", "#6f7a5a", "#b07a3c", "#55585f", "#caa0a8"], yukata: ["#e9edf2", "#24375e", "#eadfcb", "#39506e", "#f0dfe3", "#4f6b62"], obi: ["#8a1f2d", "#d9a52e", "#1d2130", "#5b7f4f"]
  };
  const STYLES = {
    office:   { name: "the office wards", biz: 0.9, old: 0, dye: 0.03, top: C.city, bottom: C.slacks, bag: 0.3, mask: 0.18, glasses: 0.34, cap: 0.01 },
    shopping: { name: "the shopping streets", biz: 0.22, old: -0.25, dye: 0.28, top: C.city.concat(C.bright), bottom: C.denim.concat(C.slacks), bag: 0.45, mask: 0.15, glasses: 0.2, cap: 0.12, beret: 0.08, pattern: 0.3 },
    night:    { name: "the bar streets", biz: 0.45, old: -0.2, dye: 0.34, top: C.flash, bottom: ["#17171b", "#26262c", "#3a1f2c", "#4b4f58"], bag: 0.15, mask: 0.1, glasses: 0.12, shades: 0.08, cap: 0.06, pattern: 0.28 },
    campus:   { name: "the university", biz: 0.06, old: -0.9, dye: 0.3, top: C.city.concat(C.bright), bottom: C.denim, bag: 0.8, backpack: 1, mask: 0.14, glasses: 0.36, cap: 0.16, pattern: 0.34 },
    home:     { name: "the residential wards", biz: 0.18, old: 0.35, dye: 0.08, top: C.city.concat(C.earth), bottom: C.denim.concat(C.slacks), bag: 0.3, mask: 0.2, glasses: 0.3, cap: 0.1, apron: 0.1, pattern: 0.2 },
    works:    { name: "the works", biz: 0.1, old: 0.15, dye: 0.08, top: C.work, bottom: C.field, bag: 0.1, mask: 0.16, glasses: 0.2, hardhat: 0.45, hivis: 0.55, boots: 0.25, towel: 0.25, cap: 0.3 },
    port:     { name: "the docks", biz: 0.08, old: 0.25, dye: 0.05, top: C.work.concat(C.sea), bottom: C.field, bag: 0.08, mask: 0.08, glasses: 0.15, hardhat: 0.2, hivis: 0.35, boots: 0.5, towel: 0.35, cap: 0.35, apron: 0.1 },
    shrine:   { name: "the gardens and shrines", biz: 0.1, old: 0.5, dye: 0.08, top: C.city, bottom: C.slacks, bag: 0.4, mask: 0.12, glasses: 0.3, cap: 0.12, sunhat: 0.1, yukata: 0.22 },
    bay:      { name: "the bay islands", biz: 0.5, old: -0.15, dye: 0.14, top: C.city.concat(C.sea), bottom: C.denim.concat(C.slacks), bag: 0.4, mask: 0.12, glasses: 0.25, cap: 0.12, pattern: 0.25 },
    farm:     { name: "the farming villages", biz: 0.04, old: 0.85, dye: 0.01, top: C.earth, bottom: C.field, bag: 0.08, mask: 0.05, glasses: 0.25, straw: 0.42, towel: 0.5, boots: 0.45, apron: 0.2, cap: 0.3, pattern: 0.4, weave: true, tan: 0.35 },
    coast:    { name: "the fishing towns", biz: 0.06, old: 0.5, dye: 0.05, top: C.sea, bottom: C.field.concat(C.denim), bag: 0.12, mask: 0.05, glasses: 0.18, boots: 0.45, towel: 0.4, cap: 0.3, happi: 0.16, apron: 0.18, straw: 0.1, pattern: 0.4, tan: 0.3 },
    seoul:    { name: "Seoul", biz: 0.35, old: -0.5, dye: 0.36, top: C.seoul, bottom: C.seoul.concat(C.denim), bag: 0.5, mask: 0.22, glasses: 0.26, cap: 0.16, beret: 0.08, long: true, pattern: 0.12, tan: -0.15 },
    kohana:   { name: "the Kohana Islands", biz: 0, old: 0, dye: 0.14, top: C.isle, bottom: ["#e9dcc0", "#f2efe6", "#6f8cab", "#3a5676", "#c9a97a"], bag: 0.35, mask: 0, glasses: 0.08, shades: 0.42, sunhat: 0.3, straw: 0.12, cap: 0.14, pattern: 0.75, floral: true, tan: 0.45 },
    ryujima:  { name: "Ryūjima", biz: 0.03, old: 0.3, dye: 0.1, top: C.earth.concat(C.sea), bottom: C.denim.concat(C.field), bag: 0.3, backpack: 0.6, mask: 0.03, glasses: 0.2, cap: 0.22, towel: 0.4, yukata: 0.4, pattern: 0.2, tan: 0.15 }
  };
  NL.STYLES = STYLES;
  const WARD = { Core: "office", Station: "office", Office: "office", Civic: "office", Retail: "shopping", Night: "night", Campus: "campus", Mansion: "home", House: "home", Suburb: "home", Works: "works", Port: "port", Palace: "shrine", Park: "shrine", Shrine: "shrine", Water: "bay", Fill: "bay" };
  const cells = new Map(); let cellsFor = null;
  // the style of a place: the island it is on, the town, or the ward of the capital
  NL.at = function (x, z) {
    if (NL.force && NL.force.style) return NL.force.style;
    if (typeof world === "undefined" || !world || !world.cities) return "shopping";
    if (cellsFor !== world) { cells.clear(); cellsFor = world; }
    const key = Math.round(x / 40) + "," + Math.round(z / 40); let s = cells.get(key); if (s) return s;
    const isle = typeof DEST !== "undefined" && DEST.sites.find(d => Math.abs(x - d.cx) < d.hx && Math.abs(z - d.cz) < d.hz);
    if (isle) s = STYLES[isle.id] ? isle.id : "coast";
    else {
      const c = typeof cityAt === "function" ? cityAt(x, z) : null, site = c && c.site || {};
      if (site.capital) { let b = null, bd = 1e18; (c.wards || []).forEach(w => { const d = (w.centre[0] - x) ** 2 + (w.centre[1] - z) ** 2; if (d < bd) { bd = d; b = w; } }); s = b && WARD[b.kind] || "home"; }
      else s = site.village ? "farm" : c ? "coast" : "home";
    }
    if (cells.size > 4000) cells.clear();
    cells.set(key, s); return s;
  };

  // ================================================================ when: the month, the hour and the sky
  const MONTH = [5.4, 6.1, 9.4, 14.3, 18.8, 21.9, 25.7, 26.9, 23.3, 18, 12.5, 7.7], MONTH_SEOUL = [-2, 0.7, 6.1, 12.6, 18.2, 22.7, 25.3, 26.1, 21.6, 15, 7.5, 0.2], MONTH_ISLE = [18, 18.5, 20, 22.6, 25, 28, 29.6, 29.4, 28.2, 25.8, 22.6, 19.4];
  NL.climate = function (x, z) {
    const style = NL.at(x, z), F = NL.force || {}, hour = F.hour !== undefined ? F.hour : typeof gameMinutes === "function" ? gameMinutes() / 60 : 12;
    let date = new Date(Date.UTC(2026, 3, 6)); try { date = new Date(Date.UTC(2026, 3, 6) + Math.floor((TIME.startMin + clock * TIME.rate) / 1440) * 864e5); } catch (e) { /* the viewer has no clock */ }
    const m = F.month !== undefined ? F.month : date.getUTCMonth(), d = F.month !== undefined ? 15 : date.getUTCDate();
    const T = style === "seoul" ? MONTH_SEOUL : style === "kohana" ? MONTH_ISLE : MONTH, a = T[m], k = (d - 15) / 30, b = T[(m + (k < 0 ? 11 : 1)) % 12];
    const S = window.shigoto && shigoto.engine && shigoto.engine.weather, W = F.weather || (S && S.target) || { cloud: 0.1, rain: 0, storm: 0, wind: 2 };
    const day = Math.cos((hour - 14) / 24 * Math.PI * 2);                                   // warmest at two in the afternoon
    let t = lerp(a, b, Math.abs(k)) + day * 4.5 * (1 - 0.6 * W.cloud) + (style === "farm" ? -3.5 : style === "coast" || style === "port" ? -1 : 0);
    t -= W.rain * 4.5 + (W.storm || 0) * 1.5 + Math.max(0, (W.wind || 0) - 3) * 0.3; if (W.cloud < 0.3 && hour > 9 && hour < 17) t += 2;
    if (F.temp !== undefined) t = F.temp;
    return { style, temp: t, rain: W.rain, wind: W.wind || 0, sun: hour > 7 && hour < 18 ? 1 - W.cloud : 0, hour, month: m };
  };

  // ================================================================ the cast: which body suits which weather
  // 0 bare arms, 1 a shirt or thin top, 2 a jacket or jumper
  const WARM = { m008: 2, m005: 2, m020: 2, m015: 1, m016: 2, m025: 1, m018: 1, m017: 0, m024: 2, m009: 2, m014: 0, m002: 0, f016: 2, f014: 2, f015: 2, f020: 2, f003: 0, f011: 2, f013: 0, f001: 0, f005: 2, f008: 0 };
  const bodyId = e => e.npcBody || (e.npcBody = (() => { let n = ""; e.root.traverse(o => { if (o.isMesh && /_body$/.test(o.material.name)) n = o.material.name.slice(0, 4); }); return n; })());
  const pick = (L, r) => L[Math.min(L.length - 1, (r() * L.length) | 0)];
  const headId = e => e.npcHead || (e.npcHead = (() => { let n = ""; e.root.traverse(o => { if (o.isMesh && /_head$/.test(o.material.name)) n = o.material.name.slice(-9); }); return n; })());
  // another body for the day's weather; known: somebody we have met keeps their own head
  function recast(e, cl, r, free, known) {
    if (typeof pplLib === "undefined") return e;
    const st = STYLES[cl.style], biz = free ? r() < st.biz : !!e.business, pool = pplLib.ready.filter(q => !!q.female === !!e.female && !!q.business === biz && (!known || headId(q) === headId(e)));
    if (!pool.length) return e;
    const want = cl.temp > 24 ? 0.3 : cl.temp > 19 ? 0.9 : 1.8, w = pool.map(q => (cl.temp < 19 && bodyId(q) === "m002" ? 0.02 : 1) * Math.exp(-1.1 * Math.abs((WARM[bodyId(q)] === undefined ? 1 : WARM[bodyId(q)]) - want)));
    let t = r() * w.reduce((a, b) => a + b, 0); for (let i = 0; i < pool.length; i++) { t -= w[i]; if (t <= 0) return pool[i]; }
    return e;
  }

  NL.recast = recast;

  // ================================================================ who: one person's looks, worked out from their seed and the day
  const HAIR = ["#14110f", "#1a1512", "#221a15", "#2b1f18", "#33251c"], DYED = ["#5a3a22", "#7a4e2a", "#9a6a3a", "#c9a063", "#8a2f2a", "#6b6f7a", "#b8b2a8", "#3b4a7a", "#a85a7a"];
  NL.plan = function (e, o) {
    o = o || {};
    const seed = (o.seed === undefined ? Math.random() * 4294967295 : o.seed) >>> 0, r = rng(seed), q = rng(seed ^ 0x51ed270b), cl = o.climate, st = STYLES[cl.style], fem = !!e.female, biz = !!e.business;
    const L = { seed, style: cl.style, kit: {}, col: {} };
    let age = o.age; if (!age) { age = 19 + Math.pow(r(), 1.15 - 0.5 * st.old) * 60; if (st.old < -0.5) age = 18 + r() * 12; if (biz) age = 22 + r() * 42; }
    L.age = age; const old = sst(48, 74, age);
    L.face = (r() * 997) | 0; L.build = r() < 0.16 + old * 0.1 ? 1 : r() < 0.3 ? -1 : 0; L.wide = (r() - 0.5) * 0.07;
    const tan = (r() - 0.5) * 0.34 - (fem && biz ? 0.24 : 0.12) + (st.tan || 0) * (0.5 + 0.5 * r()); L.skin = tan > 0 ? [1 - tan * 0.34, 1 - tan * 0.52, 1 - tan * 0.66] : [1 - tan * 0.22, 1 - tan * 0.42, 1 - tan * 0.55];
    const grey = clamp(old * 1.25 + (r() - 0.62) * 0.5, 0, 1); L.grey = age > 38 ? grey : 0;
    L.dyed = age < 45 && r() < st.dye * (biz ? 0.1 : 1); L.hair = L.dyed ? pick(DYED, r) : pick(HAIR, r);
    L.buzz = !fem && r() < (age > 55 ? 0.24 : 0.12); L.stubble = fem || r() > 0.42 ? 0 : 0.25 + r() * 0.5; L.tash = fem ? 0 : r() < 0.06 + old * 0.12 ? 0.9 : 0; L.goatee = fem || biz ? 0 : r() < 0.1 ? 0.85 : 0;
    L.lips = fem ? pick([null, "#b5484e", "#c4625a", "#a83246", "#d0807a", "#8e2f3a"], r) : null; L.lip = 0.15 + r() * 0.5;
    L.mole = r() < 0.3 ? [(r() - 0.5) * 0.08, (r() - 0.35) * 0.06] : null;
    // ---- their own clothes, dyed
    if (biz) {
      const s = pick(fem ? C.suitsW : C.suits, r); L.col.top = s; L.col.bottom = s; L.col.inner = pick(C.shirts, r); L.col.tie = pick(C.ties, r);
      if (WARM[bodyId(e)] === 1) { L.col.top = bodyId(e) === "m015" ? s : pick(C.shirts, r); L.col.bottom = pick(C.suits, r); }
    } else {
      L.col.top = pick(st.top, r); L.col.bottom = pick(st.bottom, r); L.col.inner = pick(["#eceae4", "#1f2126", "#8f959c", "#c7b594"], r); L.col.tie = pick(C.ties, r);
      if (r() < (st.pattern || 0)) L.pattern = st.floral ? 3 : st.weave ? (r() < 0.6 ? 4 : 2) : r() < 0.5 ? 1 : 2;
    }
    L.pat2 = pick(st.floral ? ["#fff6e6", "#ffe08a", "#1d6f6a"] : ["#f0ede4", "#20232a", "#c9a87c"], r);
    // ---- what today calls for
    if (o.clothes === false) { L.keep = true; return L; }
    const K = L.kit, T = cl.temp + (q() - 0.5) * 6 - old * 2.5, wet = cl.rain > 0.1, hot = cl.temp > 23 && cl.sun > 0.5, seated = !!o.seated, bare = (WARM[bodyId(e)] || 0) < 2;
    L.feels = T;
    const yuk = (st.yukata || 0) * (cl.hour > 16 || cl.style === "ryujima" ? 1 : 0.4);
    const coat = (type, pal, d) => { K.coat = type; L.col.coat = pick(pal, q); L.col.trim = d || pick(["#20222a", "#d8d2c4", "#6b4a2c"], q); };
    if (!biz && !wet && T > 15 && !seated && q() < yuk) { coat("yukata", C.yukata, pick(C.obi, q)); K.pattern = pick([0, 1, 4], q); L.build = Math.min(L.build, 0); }
    else if (wet && !seated && q() < (biz ? 0.1 : cl.style === "farm" || cl.style === "coast" || cl.style === "port" || cl.style === "works" ? 0.55 : 0.2)) { coat("rain", biz ? ["#22324d", "#2a2d33", "#c9ced6"] : C.rain); if (q() < 0.75) K.hat = "hood"; }
    else if (!biz && !seated && q() < (st.hivis || 0)) { coat("vest", ["#f26a1b", "#d6e021"], "#dfe3e6"); if (T < 12) L.col.inner = "#39424e"; }
    else if (T < 8.5) coat(biz ? "long" : q() < (st.long ? 0.75 : 0.25) ? "parka" : q() < 0.68 ? "puff" : "long", biz ? (fem ? C.coatsW : C.coats) : st.long ? C.seoul : q() < 0.75 ? C.puffs : fem ? C.coatsW : C.coats);
    else if (T < 13.5) { if (q() < 0.82) coat(q() < (biz ? 0.85 : 0.3) ? "trench" : q() < 0.4 ? "puff" : "jacket", biz ? ["#b08f63", "#c3a878", "#2a3347", "#23252b"] : q() < 0.5 ? C.puffs : st.top); }
    else if (T < 17.5 && bare) { if (q() < 0.62) coat("jacket", biz ? C.suits : st.top); }
    else if (!biz && !wet && !seated && q() < (st.happi || 0)) { coat("happi", ["#1f3a70", "#a32c2c", "#24324a"], "#f0ece2"); }
    if (seated && K.coat && K.coat !== "vest") K.coat = K.coat === "puff" ? "puff" : "jacket";
    if (!K.coat && !biz && q() < (st.apron || 0)) coat("apron", ["#27406b", "#3a3f36", "#e9e4d8", "#7a3a35", "#4d6a58"]);
    if (T < 10 && q() < 0.62 - T * 0.02) { K.neck = "scarf"; L.col.neck = pick(C.wool, q); }
    else if (!biz && T > 9 && K.coat !== "yukata" && q() < (st.towel || 0)) { K.neck = "towel"; L.col.neck = pick(["#f3f1ea", "#f3f1ea", "#9fc0dc", "#e8d9a8"], q); }
    if (!K.hat && !seated) {
      const u = q();
      if (!biz && u < (st.hardhat || 0)) { K.hat = "hard"; L.col.hat = pick(["#f4f4f0", "#f2c521", "#f4f4f0", "#3a7fbf"], q); }
      else if (T < 7 && !biz && u < 0.55) { K.hat = "beanie"; L.col.hat = pick(C.wool, q); }
      else if (cl.sun > 0.35 && T > 11 && u < (st.hardhat || 0) + (st.straw || 0)) { K.hat = "straw"; L.col.hat = "#d9bd84"; }
      else if (hot && !biz && q() < (st.sunhat || 0) + (fem ? 0.18 : 0.04)) { K.hat = fem ? "sunhat" : "bucket"; L.col.hat = pick(["#e9dcc0", "#f2efe6", "#2a2f3f", "#c9a97a"], q); }
      else if (!biz && T < 22 && q() < (st.beret || 0)) { K.hat = "beret"; L.col.hat = pick(C.wool, q); }
      else if (!biz && q() < (st.cap || 0) * (fem ? 0.5 : 1.3)) { K.hat = "cap"; L.col.hat = pick(C.bright.concat(C.work), q); }
    }
    if (hot && q() < (st.shades || 0) + 0.06) K.eyes = "shades"; else if (q() < (st.shades || 0) * 0.15) K.eyes = "shades"; else if (q() < (st.glasses || 0) + old * 0.2) K.eyes = "glasses";
    L.col.eyes = pick(["#17181c", "#2b1f18", "#8a8d92", "#a07b3a"], q);
    if (q() < (st.mask || 0) * (T < 12 ? 1.5 : 1)) { K.mask = 1; L.col.mask = q() < 0.72 ? "#eef1f3" : pick(["#1f2126", "#cfe0ec", "#e9c9cf"], q); }
    if (!seated && K.coat !== "yukata" && q() < (st.bag || 0)) { K.bag = q() < (st.backpack || (biz ? 0.35 : 0.3)) ? "pack" : "sling"; L.col.bag = pick(["#1f2126", "#3a4a3c", "#6b4a2c", "#26385c", "#8a8f96", "#b5432f"], q); }
    if (!seated && !biz && K.coat !== "yukata" && (q() < (st.boots || 0) || (wet && q() < 0.2))) { K.boots = 1; L.col.boots = pick(wet && fem ? C.rain : ["#22252a", "#2f4b3c", "#f0efe9", "#22324d"], q); }
    // ---- under what
    if (K.coat !== "rain") L.brolly = q() < 0.93 ? (q() < 0.5 ? { kind: "clear", col: "#eef4f6" } : { kind: "cloth", col: pick(biz ? ["#17181c", "#1f2a44", "#17181c", "#3a2f2a"] : ["#17181c", "#1f2a44", "#8c2f2f", "#3d6b5c", "#c9a03a", "#8a5f86", "#cfd6dc"], q) }) : null;
    if (fem && K.hat !== "sunhat" && K.hat !== "straw" && !st.hardhat && q() < 0.2 + old * 0.25) L.parasol = { kind: "cloth", col: pick(["#f1ece0", "#1c1d22", "#d9c3c8", "#c8d3dd"], q) };
    return L;
  };

  // ================================================================ the head, re-sculpted
  const isHead = n => /_head$|_opacity$|_glasses$/.test(n), isBody = n => /_body$/.test(n);
  function meshesOf(root) { const out = { heads: [], body: null }; root.traverse(o => { if (!o.isSkinnedMesh) return; const n = o.material.name || ""; if (isBody(n)) out.body = o; else if (isHead(n)) out.heads.push(o); }); return out; }
  // The cast's vertices are written z up, facing -y. Everything here is worked out y up, facing -z (their left at -x): mine() and theirs() turn
  // a point from one to the other, and TURN is the same thing for a garment's bind matrix.
  const mine = p => p.set(-p.x, p.z, p.y), theirs = p => p.set(-p.x, p.z, p.y), TURN = new THREE.Matrix4().set(-1, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 1);
  // where a rig's bones stand, in that space, in metres
  function rig(e) {
    if (e.npcRig) return e.npcRig;
    const M = meshesOf(e.root), sk = M.body.skeleton, P = {}, ix = {}, m = new THREE.Matrix4(), bi = M.body.bindMatrix.clone().invert();
    sk.bones.forEach((b, i) => { const n = b.name.replace(/^Bip01_/, ""); ix[n] = i; P[n] = new V3().setFromMatrixPosition(m.copy(sk.boneInverses[i]).invert()).applyMatrix4(bi); mine(P[n]); });
    return (e.npcRig = { M, P, ix });
  }
  const G3 = (x, y, z, cx, cy, cz, rx, ry, rz) => Math.exp(-0.5 * (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 + ((z - cz) / rz) ** 2));
  function faceParams(k) {
    const r = rng(7919 * (k + 1)), n = s => { const v = (r() + r() + r()) / 1.5 - 1; return (v * 1.25 + Math.sign(v) * 0.15) * s; };
    return { w: n(0.06), h: n(0.05), jaw: n(0.17), chinY: n(0.0085), chinZ: n(0.007), cheek: n(0.0055), full: n(0.007), noseZ: n(0.0065), noseW: n(0.34), noseY: n(0.0048), bridge: n(0.004), eye: n(0.17), gap: n(0.0024), tilt: n(0.2), browZ: n(0.0036), browY: n(0.0036), mouthW: n(0.2), lip: n(0.34), mouthY: n(0.0035), ear: n(0.006), hair: n(0.055) + 0.022, top: n(0.05) };
  }
  // where a point of the head goes in face F; fat and old push it further
  function sculptor(R, F, fat, old) {
    const P = R.P, eye = P.LEye, mo = P.MUpperLip.y * 0.5 + P.MBottomLip.y * 0.5, mz = P.MUpperLip.z, nose = P.MNose, hz = P.Head.z, brow = P.LInnerEyebrow.y, ck = P.LCheek, ms = P.LMasseter, ex = Math.abs(eye.x), ey = eye.y, lid = P.LEyeBlinkTop.z, full = F.full + fat * 0.006;
    return (p) => {
      let x = p.x, y = p.y, z = p.z; const w = sst(mo - 0.078, mo - 0.036, y); if (w <= 0) return p;
      const s = x < 0 ? -1 : 1, x0 = x, y0 = y, z0 = z;
      let dx = 0, dy = 0, dz = 0, g;
      dx += x0 * (F.w + fat * 0.03 + F.jaw * (1 - sst(mo + 0.002, nose.y + 0.02, y0))); dy += (y0 - ey) * F.h;
      g = Math.exp(-0.5 * ((Math.abs(x0) - Math.abs(ck.x) * 1.25) / 0.016) ** 2) * G3(0, y0, z0, 0, ck.y + 0.006, ck.z + 0.014, 1, 0.013, 0.03); dx += s * F.cheek * g; dz -= F.cheek * 0.8 * g;
      g = Math.exp(-0.5 * ((Math.abs(x0) - Math.abs(ms.x) * 0.9) / 0.018) ** 2) * G3(0, y0, z0, 0, mo + 0.006, ms.z, 1, 0.024, 0.04); dx += s * full * g; dz -= full * 0.4 * g; dy -= old * 0.0045 * g;
      g = G3(x0, y0, z0, 0, mo - 0.036, mz, 0.024, 0.016, 0.03); dy -= F.chinY * g; dz -= F.chinZ * g;
      g = G3(x0, y0, z0, 0, nose.y, nose.z, 0.017, 0.013, 0.02); dz -= F.noseZ * g; dy += F.noseY * g - old * 0.002 * g; dx += x0 * F.noseW * g;
      g = G3(x0, y0, z0, 0, ey - 0.006, nose.z + 0.016, 0.009, 0.016, 0.02); dz -= F.bridge * g;
      g = Math.exp(-0.5 * (((Math.abs(x0) - ex) / 0.0155) ** 2 + ((y0 - ey) / 0.0125) ** 2)) * sst(hz - 0.02, hz - 0.06, z0);
      const eo = F.eye - old * 0.08; dx += (x0 - s * ex) * eo * 0.7 * g + s * F.gap * g; dy += (y0 - ey) * eo * g + (Math.abs(x0) - ex) * F.tilt * g; z += 0;
      g = Math.exp(-0.5 * (((Math.abs(x0) - ex) / 0.022) ** 2 + ((y0 - brow - 0.002) / 0.008) ** 2)) * sst(hz - 0.02, hz - 0.06, z0); dz -= F.browZ * g; dy += F.browY * g - old * 0.0015 * g;
      g = G3(x0, y0, z0, 0, mo, mz, 0.03, 0.013, 0.028); dx += x0 * F.mouthW * g; dy += (y0 - mo) * (F.lip - old * 0.25) * Math.exp(-0.5 * ((y0 - mo) / 0.008) ** 2) * g + F.mouthY * g;
      g = Math.exp(-0.5 * ((Math.abs(x0) - 0.082) / 0.012) ** 2) * G3(0, y0, z0, 0, ey - 0.018, hz - 0.012, 1, 0.022, 0.018); dx += s * F.ear * g;
      // the hair: everything above the forehead and behind the ears swells or lies flat
      const hm = sst(brow + 0.026, brow + 0.05, y0 + Math.max(0, z0 - lid - 0.07) * 0.9); if (hm > 0) { dx += x0 * F.hair * hm; dz += (z0 - hz) * F.hair * hm; dy += (y0 - ey) * (F.hair * 0.6 + Math.max(0, F.top)) * hm; }
      p.x = x0 + dx * w; p.y = y0 + dy * w; p.z = z0 + dz * w; return p;
    };
  }
  // a geometry with its positions moved by f and its normals turned with them; everything else is shared with the original
  function deform(geo, f) {
    const pa = geo.attributes.position, na = geo.attributes.normal, n = pa.count, P = new Float32Array(n * 3), N = new Float32Array(n * 3), a = new V3(), t1 = new V3(), t2 = new V3(), m = new V3(), b = new V3(), c = new V3(), H = 0.0012;
    for (let i = 0; i < n; i++) {
      a.fromBufferAttribute(pa, i); m.fromBufferAttribute(na, i);
      t1.set(Math.abs(m.x) < 0.7 ? 1 : 0, Math.abs(m.x) < 0.7 ? 0 : 1, 0).cross(m).normalize(); t2.crossVectors(m, t1);
      b.copy(a).addScaledVector(t1, H); c.copy(a).addScaledVector(t2, H); f(mine(a), i); f(mine(b), i); f(mine(c), i); theirs(a); theirs(b); theirs(c); b.sub(a); c.sub(a); b.cross(c).normalize();
      if (!(b.lengthSq() > 0.5)) b.copy(m);
      a.toArray(P, i * 3); b.toArray(N, i * 3);
    }
    const g = new THREE.BufferGeometry(); for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]);
    g.setAttribute("position", new THREE.BufferAttribute(P, 3)); g.setAttribute("normal", new THREE.BufferAttribute(N, 3));
    g.setIndex(geo.index); g.userData = Object.assign({}, geo.userData); return g;
  }
  const FACES = () => tier() === "low" ? 6 : tier() === "ultra" ? 8 : 12;
  function faceOf(e, L) {
    const R = rig(e), k = L.face % FACES(), fat = L.build > 0 ? 1 : 0, old = L.age > 58 ? 1 : 0, key = k + ":" + fat + ":" + old, all = e.npcFaces || (e.npcFaces = new Map());
    if (all.has(key)) return all.get(key);
    if (all.size > 22) { const first = all.keys().next().value; all.get(first).geos.forEach(g => g.dispose()); all.delete(first); }
    const F = faceParams(k * 31 + (e.name.charCodeAt(e.name.length - 1) % 7)), f = sculptor(R, F, fat, old);
    const out = { key, f, geos: R.M.heads.map(h => deform(h.geometry, f)) }; all.set(key, out); NL.stats.faces++; return out;
  }
  // flesh on the bones: how thick the trunk, arms and legs are for a build, against the scan they come from (which is a broad, gym-going one)
  const FLESH = { m: { "-1": [0.93, 0.93, 0.86, 0.87], 0: [0.97, 0.98, 0.93, 0.93], 1: [1, 1, 1.07, 1.06], 9: [0.925, 0.92, 0.86, 0.875] }, f: { "-1": [0.96, 0.95, 0.9, 0.93], 0: [1, 1, 0.97, 1], 1: [1.01, 1.02, 1.12, 1.07] } };
  function buildGeo(e, b) {
    const R = rig(e), g = R.M.body.geometry, K = FLESH[e.female ? "f" : "m"][b] || [1, 1, 1, 1];
    const all = e.npcBuilds || (e.npcBuilds = {}); if (all[b]) return all[b];
    const P = R.P, hip = P.Pelvis.y, belly = lerp(hip, P.Spine1.y, 0.55), top = P.Spine2.y, fat = b > 0 && b < 9, slim = b === -1 || b === 9, back = (P.Pelvis.z + P.Spine2.z) / 2;
    // how much of each point belongs to each limb, from the weights that move it
    const si = g.attributes.skinIndex, sw = g.attributes.skinWeight, n = si.count, names = R.M.body.skeleton.bones.map(q => q.name.replace(/^Bip01_/, "")), own = new Float32Array(n * 5), LIMB = { L_UpperArm: 1, L_Forearm: 1, R_UpperArm: 2, R_Forearm: 2, L_Thigh: 3, L_Calf: 3, R_Thigh: 4, R_Calf: 4, Pelvis: 5, Spine: 5, Spine1: 5, Spine2: 5, L_Clavicle: 5, R_Clavicle: 5 };
    const at = (a, i, k) => k === 0 ? a.getX(i) : k === 1 ? a.getY(i) : k === 2 ? a.getZ(i) : a.getW(i), scale = sw.normalized === false && sw.array instanceof Uint8Array ? 1 / 255 : sw.array instanceof Uint16Array ? 1 / 65535 : 1;
    for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) { const l = LIMB[names[at(si, i, k)]]; if (l) own[i * 5 + l - 1] += at(sw, i, k) * scale; }
    const lines = [["L_UpperArm", "L_Forearm", "L_Hand"], ["R_UpperArm", "R_Forearm", "R_Hand"], ["L_Thigh", "L_Calf", "L_Foot"], ["R_Thigh", "R_Calf", "R_Foot"]].map(l => l.map(q => P[q])), ab = new V3(), ap = new V3(), near = new V3(), best = new V3();
    return (all[b] = deform(g, (p, i) => {
      for (let l = 0; l < 4; l++) {
        const w = own[i * 5 + l], k = K[l < 2 ? 2 : 3]; if (w < 0.02 || k === 1) continue; const L = lines[l]; let bd = 1e9;
        for (let s = 0; s < 2; s++) { ab.subVectors(L[s + 1], L[s]); const t = clamp(ap.subVectors(p, L[s]).dot(ab) / ab.lengthSq(), 0, 1); near.copy(L[s]).addScaledVector(ab, t); const d = near.distanceToSquared(p); if (d < bd) { bd = d; best.copy(near); } }
        // not at the cuff or the shoe, and little at the top of the leg, where the two meet
        const end = l < 2 ? 1 : sst(L[2].y + 0.02, L[2].y + 0.16, p.y) * (1 - 0.6 * sst(L[0].y - 0.2, L[0].y, p.y)); p.sub(best).multiplyScalar(1 + (k - 1) * w * end).add(best);
      }
      const t = own[i * 5 + 4]; if (t > 0.02 && (K[0] !== 1 || K[1] !== 1)) { const y = sst(hip - 0.1, hip + 0.08, p.y) * (1 - 0.7 * sst(P.Neck.y - 0.1, P.Neck.y, p.y)) * t; p.x *= 1 + (K[0] - 1) * y; p.z = back + (p.z - back) * (1 + (K[1] - 1) * y); }
      if ((!fat && !slim) || p.y < hip - 0.28 || p.y > top + 0.1 || Math.abs(p.x) > 0.245) return p;
      const arm = 1 - sst(0.19, 0.235, Math.abs(p.x)) * sst(hip + 0.06, hip + 0.16, p.y), v = Math.exp(-0.5 * ((p.y - belly) / 0.13) ** 2) * sst(hip - 0.28, hip - 0.06, p.y) * arm, front = p.z < 0 ? 1.35 : 0.8;
      p.x *= 1 + (fat ? 0.14 : -0.04) * v; p.z *= 1 + (fat ? 0.2 * front : -0.05) * v; return p;
    }));
  }
  // Seiko's figure (body.js): the same hand, slimmer, on the body he is wearing
  NL.slim = function (root) { const e = { root, female: false }, m = rig(e).M.body; m.geometry = buildGeo(e, 9); };

  // ================================================================ one person's materials: the cast's own, with their colours in
  const masks = { mean: null, tex: {}, px: {} };
  fetch(base + "people/real/looks/looks.json").then(r => r.json()).then(j => { masks.mean = j.mean; Object.keys(j.mean).forEach(maskOf); }).catch(() => { masks.mean = {}; console.warn("[NPC looks] no garment masks: clothes keep their colours"); });
  const white = (() => { const t = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1, THREE.RGBAFormat); t.needsUpdate = true; return t; })();
  function maskOf(name) {
    if (masks.tex[name]) return masks.tex[name];
    const t = masks.tex[name] = new THREE.Texture(); t.flipY = false; t.wrapS = t.wrapT = THREE.RepeatWrapping;
    const im = new Image(); im.onload = () => { t.image = im; t.needsUpdate = true; try { const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d"); g.drawImage(im, 0, 0, 128, 128); masks.px[name] = g.getImageData(0, 0, 128, 128).data; } catch (err) { /* read only for cutting coats round a shirt front */ } };
    im.src = base + "people/real/looks/" + name + ".png"; return t;
  }
  const DECL = `
uniform vec4 npcTop, npcBot, npcIn, npcTie, npcHair, npcFace, npcLip, npcMole; uniform vec3 npcMean, npcSkin, npcMouth, npcEye, npcPat; uniform sampler2D npcMask; uniform vec4 npcHat;
varying vec3 vNpcP;
float npcL( vec3 c ) { return dot( c, vec3( 0.2126, 0.7152, 0.0722 ) ); }
vec3 npcDye( vec3 was, vec4 dye, float mean, float w ) { float k = clamp( pow( max( npcL( was ), 1e-4 ) / max( mean, 1e-3 ), mix( 0.5, 0.85, smoothstep( 0.02, 0.2, mean ) ) ), 0.3, 1.6 ); return mix( was, dye.rgb * k, dye.a * w ); }
float npcOval( vec2 p, vec2 c, vec2 r ) { vec2 d = ( p - c ) / r; return 1.0 - smoothstep( 0.72, 1.28, length( d ) ); }
// 1 stripes, 2 check, 3 flowers, 4 woven flecks: how much of the second colour shows
float npcPattern( float id, vec2 p ) {
  if ( id < 0.5 ) return 0.0;
  vec2 f = fwidth( p ); float far = smoothstep( 0.008, 0.03, max( f.x, f.y ) );
  if ( id < 1.5 ) return mix( smoothstep( 0.30, 0.38, abs( fract( p.y * 22.0 ) - 0.5 ) ), 0.3, far );
  if ( id < 2.5 ) { vec2 q = step( 0.5, fract( p * 15.0 ) ); return mix( ( q.x + q.y ) * 0.36, 0.36, far ); }
  if ( id < 3.5 ) { vec2 q = p * 16.0, c = floor( q ); vec2 h = fract( sin( vec2( dot( c, vec2( 127.1, 311.7 ) ), dot( c, vec2( 269.5, 183.3 ) ) ) ) * 43758.5 ); vec2 d = fract( q ) - 0.5 - ( h - 0.5 ) * 0.36; float a = atan( d.y, d.x ); return mix( 1.0 - smoothstep( 0.0, 0.05, length( d ) - 0.24 - 0.11 * cos( a * 5.0 + h.x * 6.0 ) ), 0.34, far ); }
  vec2 q = fract( p * 26.0 + vec2( 0.0, 0.5 ) * step( 0.5, fract( p.x * 13.0 ) ) ) - 0.5; return mix( 1.0 - smoothstep( 0.1, 0.16, max( abs( q.x ) * 0.5, abs( q.y ) ) ), 0.16, far );
}
`;
  const BODY = `
{
  vec3 nm = texture2D( npcMask, vUv ).rgb; float tie = smoothstep( 0.35, 0.65, min( nm.r, nm.b ) );
  vec3 was = diffuseColor.rgb, c = npcDye( was, npcTop, npcMean.x, nm.r * ( 1.0 - tie ) );
  c = mix( c, npcPat * clamp( npcL( c ) / max( npcL( npcTop.rgb ), 0.01 ), 0.3, 1.5 ), npcPattern( npcMole.w, vNpcP.xy ) * nm.r * ( 1.0 - tie ) * npcTop.a );
  c = mix( c, npcDye( was, npcBot, npcMean.y, 1.0 ), nm.g ); c = mix( c, npcDye( was, npcIn, npcMean.z, 1.0 ), nm.b * ( 1.0 - tie ) * step( 0.001, npcMean.z ) ); c = mix( c, npcDye( was, npcTie, 0.1, 1.0 ), tie );
  #ifdef USE_ROUGHNESSMAP
    float sk = texture2D( roughnessMap, vUv ).b * ( 1.0 - max( nm.r, max( nm.g, nm.b ) ) ); c *= mix( vec3( 1.0 ), npcSkin, sk );
  #endif
  diffuseColor.rgb = c;
}`;
  const HEAD = `
{
  if ( npcHat.x > 0.5 && vNpcP.y + ( vNpcP.z - npcEye.z ) * npcHat.z > npcHat.y ) discard;   // the hair under a hat
  vec2 p = vec2( abs( vNpcP.x ), vNpcP.y ); float front = 1.0 - smoothstep( npcEye.z + 0.035, npcEye.z + 0.06, vNpcP.z );
  float inner = vUv.x < 0.345 && vUv.y > 0.60 ? 1.0 : 0.0;                                   // eyeballs, teeth and tongue have a corner of the sheet to themselves
  float oval = front * npcOval( p, vec2( 0.0, mix( npcMouth.y, npcEye.y, 0.55 ) ), vec2( 0.060, 0.080 ) );
  float sk = 1.0;
  #ifdef USE_ROUGHNESSMAP
    sk = texture2D( roughnessMap, vUv ).b;
  #endif
  float hr = ( 1.0 - smoothstep( 0.25, 0.7, sk ) ) * ( 1.0 - smoothstep( 0.07, 0.17, npcL( diffuseColor.rgb ) ) ) * ( 1.0 - oval ) * ( 1.0 - inner );
  vec3 c = diffuseColor.rgb, skin = vec3( 0.50, 0.30, 0.20 ) * npcSkin;
  c *= mix( vec3( 1.0 ), npcSkin, ( 1.0 - hr ) * ( 1.0 - inner ) );
  vec3 dyed = npcHair.rgb * clamp( pow( max( npcL( diffuseColor.rgb ), 1e-4 ) / 0.016, 0.65 ), 0.35, 1.9 );
  dyed = mix( dyed, skin * 0.13 + npcHair.rgb * 0.9, npcFace.x );                              // cropped to the scalp
  c = mix( c, dyed, hr * npcHair.a );
  float f = front * ( 1.0 - inner );
  float lips = npcOval( p, npcMouth.xy, vec2( 0.0245, 0.0085 ) );
  float beard = npcOval( p, npcMouth.xy + vec2( 0.0, - 0.012 ), vec2( 0.062, 0.044 ) ) * ( 1.0 - npcOval( p, npcMouth.xy + vec2( 0.0, 0.001 ), vec2( 0.029, 0.0105 ) ) ) * ( 1.0 - smoothstep( npcMouth.y + 0.016, npcMouth.y + 0.026, p.y - p.x * 0.35 ) );
  c = mix( c, c * vec3( 0.50, 0.52, 0.56 ), beard * npcFace.y * f );
  float tash = npcOval( p, npcMouth.xy + vec2( 0.010, 0.0125 - p.x * 0.18 ), vec2( 0.019, 0.0052 ) ); c = mix( c, npcHair.rgb * 1.1, tash * npcFace.z * 0.8 * f );
  float goat = npcOval( p, npcMouth.xy + vec2( 0.0, - 0.030 ), vec2( 0.017, 0.013 ) ); c = mix( c, mix( c * 0.4, npcHair.rgb * 1.3, 0.6 ), goat * npcHat.w * f );
  c = mix( c, npcLip.rgb * clamp( npcL( c ) / 0.16, 0.5, 1.4 ), lips * npcLip.a * f );
  // age: bags under the eyes, the fold from nose to mouth, lines across the forehead
  float bag = npcOval( p, npcEye.xy + vec2( 0.0, - 0.0155 ), vec2( 0.015, 0.0045 ) ), fold = npcOval( vec2( p.x - 0.022 - ( npcMouth.y + 0.022 - p.y ) * 0.42, p.y ), vec2( 0.0, npcMouth.y + 0.010 ), vec2( 0.0026, 0.018 ) );
  float brow = npcOval( p, npcEye.xy * vec2( 0.0, 1.0 ) + vec2( 0.0, 0.037 ), vec2( 0.036, 0.013 ) ) * smoothstep( 0.55, 0.95, sin( p.y * 950.0 + sin( p.x * 110.0 ) * 0.9 ) );
  c *= 1.0 - npcFace.w * f * sk * ( 0.30 * bag + 0.38 * fold + 0.24 * brow );
  if ( npcMole.z > 0.0 ) c = mix( c, vec3( 0.045, 0.022, 0.016 ), ( 1.0 - smoothstep( 0.0010, 0.0019, distance( vNpcP.xy, npcMole.xy ) ) ) * f );
  diffuseColor.rgb = c;
}`;
  const CARD = `
{
  if ( npcHat.x > 0.5 && vNpcP.y + ( vNpcP.z - npcEye.z ) * npcHat.z > npcHat.y ) discard;
  if ( npcFace.x > 0.5 && vNpcP.y > npcEye.y + 0.016 ) discard;
  diffuseColor.rgb = mix( diffuseColor.rgb, npcHair.rgb * clamp( pow( max( npcL( diffuseColor.rgb ), 1e-4 ) / 0.016, 0.6 ), 0.72, 1.9 ), npcHair.a );
}`;
  const KIT = `
{
  // slots: 0 garment, 1 its trim, 2 hat, 3 round the neck, 4 mask, 5 glasses, 6 bag, 7 boots; finish: 0 cloth, 1 rubber and vinyl, 2 straw, 3 quilted, 4 lens, 5 hi-vis with bands
  float s = vNpcK.x, fin = vNpcK.y; vec3 c = s < 0.5 ? npcPal[0] : s < 1.5 ? npcPal[1] : s < 2.5 ? npcPal[2] : s < 3.5 ? npcPal[3] : s < 4.5 ? npcPal[4] : s < 5.5 ? npcPal[5] : s < 6.5 ? npcPal[6] : npcPal[7];
  float tex = npcL( diffuseColor.rgb ) / 0.32;
  if ( s < 0.5 ) { c = mix( c, npcPat, npcPattern( npcKit.x, vNpcP.xy ) );
    if ( npcKit.z > 0.5 && vNpcP.z < 0.0 ) { float e = abs( vNpcP.x - 0.012 ); c *= 1.0 - 0.45 * ( 1.0 - smoothstep( 0.0015, 0.004, e ) ); if ( npcKit.z > 1.5 ) { vec2 b = vec2( vNpcP.x + 0.012, ( fract( vNpcP.y * 8.5 ) - 0.5 ) / 8.5 ); c = mix( c, npcPal[1] * 0.6, 1.0 - smoothstep( 0.006, 0.009, length( b ) ) ); } } }
  if ( fin > 0.5 && fin < 1.5 ) tex = mix( 1.0, tex, 0.15 );
  if ( fin > 1.5 && fin < 2.5 ) tex *= 0.72 + 0.4 * abs( sin( vUv.x * 120.0 ) * sin( vUv.y * 90.0 ) );
  if ( fin > 2.5 && fin < 3.5 ) tex *= 0.78 + 0.34 * pow( abs( sin( vNpcP.y * 38.0 ) ), 0.35 );
  if ( fin > 4.5 ) { float y = vNpcP.y - npcKit.w; float b = 1.0 - smoothstep( 0.022, 0.026, min( abs( y ), min( abs( y - 0.14 ), abs( abs( vNpcP.x ) - 0.085 ) ) ) ); c = mix( c, npcPal[1], b ); }
  diffuseColor.rgb = c * clamp( tex, 0.25, 1.5 );
}`;
  const mkU = () => ({ npcTop: { value: new THREE.Vector4() }, npcBot: { value: new THREE.Vector4() }, npcIn: { value: new THREE.Vector4() }, npcTie: { value: new THREE.Vector4() }, npcHair: { value: new THREE.Vector4() }, npcFace: { value: new THREE.Vector4() }, npcLip: { value: new THREE.Vector4() }, npcMole: { value: new THREE.Vector4() }, npcHat: { value: new THREE.Vector4() },
    npcMean: { value: new V3() }, npcSkin: { value: new V3(1, 1, 1) }, npcMouth: { value: new V3() }, npcEye: { value: new V3() }, npcPat: { value: new V3() }, npcMask: { value: white }, npcPal: { value: Array.from({ length: 8 }, () => new V3(1, 1, 1)) }, npcKit: { value: new THREE.Vector4() } });
  const pools = new Map();
  // a copy of one of the cast's materials that carries one person's colours; the copies share a shader, and go back in a pool when the person has gone
  function wear(src, kind) {
    const pool = pools.get(src) || (pools.set(src, []), pools.get(src)); let m = pool.pop();
    if (!m) {
      m = src.clone(); m.skinning = true; m.npcU = mkU(); m.npcSrc = src; const U = m.npcU, kit = kind === "kit";
      m.onBeforeCompile = (sh, rn) => {
        if (src.onBeforeCompile) src.onBeforeCompile(sh, rn);
        Object.assign(sh.uniforms, U);
        sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vNpcP;" + (kit ? "\nattribute vec2 aKit; varying vec2 vNpcK;" : "")).replace("#include <begin_vertex>", "#include <begin_vertex>\n" + (kit ? "vNpcP = position;" : "vNpcP = vec3( - position.x, position.z, position.y );") + (kit ? " vNpcK = aKit;" : ""));
        sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\n" + DECL + (kit ? "uniform vec3 npcPal[ 8 ]; uniform vec4 npcKit; varying vec2 vNpcK;" : ""))
          .replace("#include <map_fragment>", "#include <map_fragment>\n" + { body: BODY, head: HEAD, card: CARD, kit: KIT }[kind]);
        if (kit) sh.fragmentShader = sh.fragmentShader.replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nif ( vNpcK.y > 0.5 && vNpcK.y < 1.5 ) roughnessFactor = 0.34; else if ( vNpcK.y > 3.5 && vNpcK.y < 4.5 ) roughnessFactor = 0.08;");
      };
      const key = src.customProgramCacheKey ? src.customProgramCacheKey() : ""; m.customProgramCacheKey = () => key + "-npc1-" + kind;
      m.extensions = Object.assign({}, src.extensions, { derivatives: true });
    }
    if (src.envMap && typeof gfx !== "undefined" && gfx.env) m.envMap = gfx.env;
    return m;
  }
  const kindOf = n => isBody(n) ? "body" : /_opacity$/.test(n) ? "card" : "head";
  const v4 = (u, hex, a) => { const c = colour(hex); u.value.set(c.r, c.g, c.b, a); };
  function paint(m, kind, L, e) {
    const U = m.npcU, R = rig(e), P = R.P, dye = L.keep ? 0 : 1;
    U.npcSkin.value.fromArray(L.skin);
    if (kind === "body") {
      const mean = masks.mean && masks.mean[m.name]; U.npcMask.value = mean ? maskOf(m.name) : white; U.npcMean.value.fromArray(mean || [1, 1, 1]);
      v4(U.npcTop, L.col.top, dye); v4(U.npcBot, L.col.bottom, dye); v4(U.npcIn, L.col.inner, dye * 0.9); v4(U.npcTie, L.col.tie, dye);
      const over = L.kit.coat && !/vest|apron|happi/.test(L.kit.coat) && (WARM[bodyId(e)] < 2 || L.kit.coat === "yukata" || L.kit.coat === "rain" || L.kit.coat === "puff" || L.kit.coat === "parka");
      if (over) { v4(U.npcTop, L.col.coat, 1); v4(U.npcIn, L.kit.coat === "yukata" ? L.col.trim : L.col.coat, 1); }        // a collar that shows belongs to the coat
      if (L.kit.coat === "yukata") { U.npcBot.value.set(0.52 * L.skin[0], 0.31 * L.skin[1], 0.21 * L.skin[2], 1); }   // bare ankles, not trousers
      U.npcPat.value.set(colour(L.pat2).r, colour(L.pat2).g, colour(L.pat2).b); U.npcMole.value.w = L.keep ? 0 : L.pattern || 0; return;
    }
    const h = colour(L.hair).clone().lerp(colour("#b9b6b0"), L.grey * 0.85); U.npcHair.value.set(h.r, h.g, h.b, 1);
    U.npcFace.value.set(L.buzz ? 1 : 0, L.stubble, L.tash, sst(40, 72, L.age)); if (L.lips) v4(U.npcLip, L.lips, L.lip); else U.npcLip.value.w = 0;
    const mo = (P.MUpperLip.y + P.MBottomLip.y) / 2; U.npcMouth.value.set(0, mo, P.MUpperLip.z); U.npcEye.value.set(Math.abs(P.LEye.x), P.LEye.y, P.LEyeBlinkTop.z);
    U.npcMole.value.set(L.mole ? L.mole[0] : 0, mo + 0.02 + (L.mole ? L.mole[1] : 0), L.mole ? 1 : 0, 0);
    const hat = L.kit.hat, line = P.LInnerEyebrow.y; U.npcHat.value.set(hat && hat !== "hood" || L.kit.hat === "hood" ? 1 : 0, line + (hat === "hood" ? 0.050 : hat === "beret" ? 0.050 : 0.023), hat === "hood" ? 0.25 : hat === "beret" ? 0.10 : 0.06, L.goatee);
    if (m.normalScale) m.normalScale.setScalar(1 + sst(45, 75, L.age) * 1.1);
  }

  // ================================================================ garments, cut to the body they go on
  // everything a person carries or wears over their clothes becomes one skinned mesh: position, normal, uv (metres), bones, and (slot, finish)
  class Cutter {
    constructor(R) { this.R = R; this.p = []; this.n = []; this.u = []; this.j = []; this.w = []; this.k = []; this.i = []; this.slot = 0; this.fin = 0; }
    v(x, y, z, nx, ny, nz, u, v, bw) { const t = bw.slice().sort((a, b) => b[1] - a[1]).slice(0, 4); let s = 0; t.forEach(b => s += b[1]); s = s || 1; this.p.push(x, y, z); this.n.push(nx, ny, nz); this.u.push(u, v); for (let q = 0; q < 4; q++) { this.j.push(t[q] ? t[q][0] : 0); this.w.push(t[q] ? t[q][1] / s : 0); } this.k.push(this.slot, this.fin); return this.p.length / 3 - 1; }
    // a grid of points (rows of equal length) as a surface. from: what it should face away from, "row" or "col" for the middle of that line, or a point
    grid(rows, bw, uv, from) {
      const H = rows.length, W = rows[0].length, at = [], a = new V3(), b = new V3(), c = new V3(), mid = new V3(); let flip = false, vote = 0;
      for (let y = 0; y < H - 1; y++) for (let x = 0; x < W - 1; x++) {
        if (from === "row") { mid.set(0, 0, 0); rows[y].forEach(p => mid.add(p)); mid.divideScalar(W); } else if (from === "col") { mid.set(0, 0, 0); rows.forEach(r => mid.add(r[x])); mid.divideScalar(H); } else mid.copy(from);
        const p = rows[y][x]; a.subVectors(rows[y][x + 1], p); b.subVectors(rows[y + 1][x], p); c.crossVectors(a, b); vote += c.dot(a.subVectors(p, mid)) > 0 ? c.length() : -c.length();
      }
      flip = vote < 0;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const loop = rows[y][0].distanceToSquared(rows[y][W - 1]) < 1e-8, xl = x > 0 ? x - 1 : loop ? W - 2 : 0, xr = x < W - 1 ? x + 1 : loop ? 1 : W - 1;
        a.subVectors(rows[y][xr], rows[y][xl]); b.subVectors(rows[Math.min(H - 1, y + 1)][x], rows[Math.max(0, y - 1)][x]); c.crossVectors(a, b); if (flip) c.negate(); if (c.lengthSq() < 1e-14) c.set(0, 1, 0); c.normalize();
        const p = rows[y][x], t = uv ? uv(x, y, p) : [x / (W - 1), y / (H - 1)]; at.push(this.v(p.x, p.y, p.z, c.x, c.y, c.z, t[0], t[1], bw(p, x, y)));
      }
      for (let y = 0; y < H - 1; y++) for (let x = 0; x < W - 1; x++) { const q = y * W + x, A = at[q], B = at[q + 1], D = at[q + W], E = at[q + W + 1]; if (flip) this.i.push(A, D, B, B, D, E); else this.i.push(A, B, D, B, E, D); }
    }
    // a three.js shape, moved into place
    add(g, m, bw) { const pos = g.attributes.position, nor = g.attributes.normal, uv = g.attributes.uv, a = new V3(), b = new V3(), nm = new THREE.Matrix3().getNormalMatrix(m), o = this.p.length / 3; for (let q = 0; q < pos.count; q++) { a.fromBufferAttribute(pos, q).applyMatrix4(m); b.fromBufferAttribute(nor, q).applyMatrix3(nm).normalize(); this.v(a.x, a.y, a.z, b.x, b.y, b.z, uv ? uv.getX(q) : 0, uv ? uv.getY(q) : 0, typeof bw === "function" ? bw(a) : bw); } const ix = g.index; if (ix) for (let q = 0; q < ix.count; q++) this.i.push(o + ix.getX(q)); else for (let q = 0; q < pos.count; q++) this.i.push(o + q); g.dispose(); }
    // a tube through points, rx wide (sideways) and ry thick
    strap(pts, wide, thick, bw, out) {
      const rows = []; pts.forEach((p, q) => { const d = new V3().subVectors(pts[Math.min(pts.length - 1, q + 1)], pts[Math.max(0, q - 1)]).normalize(), n = out(p).normalize(), s = new V3().crossVectors(d, n).normalize(); rows.push([[-1, 0], [-1, 1], [1, 1], [1, 0], [-1, 0]].map(c => p.clone().addScaledVector(s, c[0] * wide / 2).addScaledVector(n, c[1] * thick))); });
      this.grid(rows, bw, (x, y, p) => [x * 0.2, p.y], "row");
    }
    geometry() {
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute("uv2", g.attributes.uv);
      g.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(this.j, 4)); g.setAttribute("skinWeight", new THREE.Float32BufferAttribute(this.w, 4)); g.setAttribute("aKit", new THREE.Float32BufferAttribute(this.k, 2)); g.setIndex(this.i); return g;
    }
  }
  const turned = a => { const o = new Float32Array(a.count * 3); for (let i = 0; i < a.count; i++) { o[i * 3] = -a.getX(i); o[i * 3 + 1] = a.getZ(i); o[i * 3 + 2] = a.getY(i); } return new THREE.BufferAttribute(o, 3); };
  // the body measured for cutting: every vertex once, with the part it belongs to
  const PART = { Spine: 0, Spine1: 0, Spine2: 0, Neck: 1, Head: 1, L_Clavicle: 0, R_Clavicle: 0, L_UpperArm: 2, R_UpperArm: 2, L_Forearm: 3, R_Forearm: 3, Pelvis: 5, L_Thigh: 6, R_Thigh: 6, L_Calf: 7, R_Calf: 7, L_Foot: 8, R_Foot: 8, L_Toe0: 8, R_Toe0: 8 };
  function measure(e, b) {
    const all = e.npcCut || (e.npcCut = {}); if (all[b]) return all[b];
    const R = rig(e), g = buildGeo(e, b), pa = turned(g.attributes.position), na = turned(g.attributes.normal), si = g.attributes.skinIndex, sw = g.attributes.skinWeight, uv = g.attributes.uv, n = pa.count, bones = R.M.body.skeleton.bones, names = bones.map(q => q.name.replace(/^Bip01_/, "")), part = new Uint8Array(n), skin = [], N = new Float32Array(n * 3), inner = new Uint8Array(n), px = masks.px[R.M.body.material.name];
    const seen = new Map(), get = (a, i, k) => k === 0 ? a.getX(i) : k === 1 ? a.getY(i) : k === 2 ? a.getZ(i) : a.getW(i);
    for (let i = 0; i < n; i++) {
      const bw = []; let best = 0, bp = 4; for (let k = 0; k < 4; k++) { const w = get(sw, i, k); if (w <= 0.001) continue; const j = get(si, i, k); bw.push([j, w]); if (w > best) { best = w; const nm = names[j]; bp = PART[nm] === undefined ? 4 : PART[nm]; } }
      skin.push(bw); part[i] = bp;
      if (px) { const u = uv.getX(i), v = uv.getY(i), o = ((Math.floor((v - Math.floor(v)) * 127.9)) * 128 + Math.floor((u - Math.floor(u)) * 127.9)) * 4; inner[i] = px[o + 2] > 128 || (px[o] < 60 && px[o + 1] < 60 && bp < 2) ? 1 : 0; }
      const key = Math.round(pa.getX(i) * 4000) + "," + Math.round(pa.getY(i) * 4000) + "," + Math.round(pa.getZ(i) * 4000), s = seen.get(key) || [0, 0, 0, []]; s[0] += na.getX(i); s[1] += na.getY(i); s[2] += na.getZ(i); s[3].push(i); seen.set(key, s);
    }
    seen.forEach(s => { const l = Math.hypot(s[0], s[1], s[2]) || 1; s[3].forEach(i => { N[i * 3] = s[0] / l; N[i * 3 + 1] = s[1] / l; N[i * 3 + 2] = s[2] / l; }); });
    const M = { R, g, pa, N, part, skin, inner, n, rings: new Map() };
    // how far the body reaches from its middle, at a height, in every direction (the hull round both legs, not each one)
    M.ring = (y, legs) => {
      const key = Math.round(y * 200) + (legs ? "l" : ""); if (M.rings.has(key)) return M.rings.get(key);
      const pts = []; for (let i = 0; i < n; i++) { const q = part[i]; if (Math.abs(pa.getY(i) - y) < 0.03 && (q === 0 || q === 5 || q === 6 || q === 7 || q === 1)) pts.push([pa.getX(i), pa.getZ(i)]); }
      const D = 36, r = new Float32Array(D + 1);
      if (pts.length > 2) {
        pts.sort((a, b2) => a[0] - b2[0] || a[1] - b2[1]); const cr = (o, a, c) => (a[0] - o[0]) * (c[1] - o[1]) - (a[1] - o[1]) * (c[0] - o[0]), hull = [];
        for (const P of [pts, pts.slice().reverse()]) { const h = []; for (const p of P) { while (h.length > 1 && cr(h[h.length - 2], h[h.length - 1], p) <= 0) h.pop(); h.push(p); } h.pop(); hull.push(...h); }
        for (let a = 0; a <= D; a++) { const dx = Math.sin(a / D * Math.PI * 2), dz = Math.cos(a / D * Math.PI * 2); let best = 0; for (let q = 0; q < hull.length; q++) { const A = hull[q], B = hull[(q + 1) % hull.length], ex = B[0] - A[0], ez = B[1] - A[1], det = dx * ez - dz * ex; if (Math.abs(det) < 1e-9) continue; const t = (A[0] * ez - A[1] * ex) / det, s = (A[0] * dz - A[1] * dx) / det; if (t > best && s >= -0.001 && s <= 1.001) best = t; } r[a] = best; }
      }
      M.rings.set(key, r); return r;
    };
    M.reach = (y, ang) => { const r = M.ring(y), D = r.length - 1, f = ((ang / (Math.PI * 2)) % 1 + 1) % 1 * D, i = Math.floor(f); return lerp(r[i], r[Math.min(D, i + 1)], f - i); };
    return (all[b] = M);
  }
  function cutKit(e, L, face) {
    const M = measure(e, L.build), R = M.R, P = R.P, ix = R.ix, K = L.kit, c = new Cutter(R), hip = P.Pelvis.y, waist = P.Spine.y, chest = P.Spine2.y, neck = P.Neck.y, knee = P.L_Calf.y, ankle = P.L_Foot.y, hide = { top: false, hem: 9, sleeve: 0 };
    const spine = y => { const S = [["Pelvis", hip], ["Spine", waist], ["Spine1", P.Spine1.y], ["Spine2", chest]]; if (y <= S[0][1]) return [[ix.Pelvis, 1]]; for (let q = 0; q < 3; q++) if (y < S[q + 1][1]) { const t = (y - S[q][1]) / (S[q + 1][1] - S[q][1]); return [[ix[S[q][0]], 1 - t], [ix[S[q + 1][0]], t]]; } return [[ix.Spine2, 1]]; };
    const hips = (x, y) => { const t = sst(hip + 0.03, hip - 0.33, y) * 0.88, l = sst(0.09, -0.09, x), k = sst(knee + 0.08, knee - 0.10, y) * 0.8, s = spine(y); return s.map(b => [b[0], b[1] * (1 - t)]).concat([[ix.L_Thigh, t * l * (1 - k)], [ix.R_Thigh, t * (1 - l) * (1 - k)], [ix.L_Calf, t * l * k], [ix.R_Calf, t * (1 - l) * k]]).filter(b => b[1] > 0.002); };
    // the top: the body's own torso and sleeves, let out by d, so it folds where the body folds
    const throat = i => M.pa.getZ(i) < -0.02 && Math.abs(M.pa.getX(i)) < 0.06;
    const shell = (d, o) => {
      const keep = new Int32Array(M.n).fill(-1), ok = i => { const y = M.pa.getY(i), q = M.part[i]; if (o.front && M.N[i * 3 + 2] > -0.15) return false; if (y < waist - 0.03 && q !== 2 && q !== 3) return false; if (q === 0 || q === 5) return y < neck - (o.dip || 0) * (throat(i) ? 1 : 0) && !(o.open && M.inner[i]); if (q === 1) return y < neck - 0.005 && !(o.open && M.inner[i]); if (q === 2) return o.sleeve > 0; if (q === 3) return o.sleeve > 1 && Math.abs(M.pa.getX(i)) < Math.abs(P.L_Hand.x) - 0.012; return false; };
      const good = new Uint8Array(M.n); for (let i = 0; i < M.n; i++) good[i] = ok(i) ? 1 : 0;
      const vert = (i, turn) => { const x = M.pa.getX(i), y = M.pa.getY(i), z = M.pa.getZ(i), nx = M.N[i * 3], ny = M.N[i * 3 + 1], nz = M.N[i * 3 + 2], q = M.part[i], arm = q === 2 || q === 3, D = d * (arm ? 0.72 : 1) * (arm && o.bell ? 1 + 2 * sst(Math.abs(P.L_Forearm.x) - 0.05, Math.abs(P.L_Hand.x), Math.abs(x)) : 1); let X = x + nx * D, Y = y + ny * D, Z = z + nz * D, sx = nx, sy = ny, sz = nz;
        if (arm) {       // a sleeve is a tube: where the arm inside is bare it does not shrink to the skin
          const s = x < 0 === P.L_Forearm.x < 0 ? "L" : "R", el = P[s + "_Forearm"], up = Math.abs(x) < Math.abs(el.x), A = up ? P[s + "_UpperArm"] : el, B = up ? el : P[s + "_Hand"], ax = new V3().subVectors(B, A), t = clamp(((x - A.x) * ax.x + (y - A.y) * ax.y + (z - A.z) * ax.z) / ax.lengthSq(), 0, 1), cx = A.x + ax.x * t, cy = A.y + ax.y * t, cz = A.z + ax.z * t, rr = Math.hypot(X - cx, Y - cy, Z - cz), least = (up ? lerp(0.060, 0.052, t) : lerp(0.052, 0.041, t)) * (e.female ? 0.88 : 1) + d * 0.7;
          if (rr < least && (up ? t > 0.25 : true)) { const k = least / Math.max(rr, 0.01), h = up ? sst(0.25, 0.5, t) : 1; X = lerp(X, cx + (X - cx) * k, h); Y = lerp(Y, cy + (Y - cy) * k, h); Z = lerp(Z, cz + (Z - cz) * k, h); }
        }
        const u = arm ? [Math.atan2(nz, ny) * 0.06 + 2, Math.abs(x) * 1.4] : [(Math.atan2(x, z) + turn) * 0.159, y]; return c.v(X, Y, Z, sx, sy, sz, u[0], u[1], M.skin[i]); };
      const id = M.g.index, far = new Map();
      for (let t = 0; t < id.count; t += 3) {
        const a = id.getX(t), b = id.getX(t + 1), q = id.getX(t + 2); if (!(good[a] && good[b] && good[q])) continue;
        const A = [a, b, q], th = A.map(i => Math.atan2(M.pa.getX(i), M.pa.getZ(i))), wrap = Math.max(...th) - Math.min(...th) > Math.PI;     // the cloth's own seam runs down the front
        A.forEach((i, s) => { if (wrap && th[s] < 0) { if (!far.has(i)) far.set(i, vert(i, Math.PI * 2)); c.i.push(far.get(i)); } else { if (keep[i] < 0) keep[i] = vert(i, 0); c.i.push(keep[i]); } });
      }
      hide.top = !o.front; hide.open = !!o.open; hide.sleeve = o.front ? 0 : o.sleeve; hide.dip = o.dip || 0;
    };
    // from the waist down: a tube round the hips and both legs, hung from them
    const skirt = (y0, y1, d, flare, o) => {
      o = o || {}; const rows = [], H = Math.max(3, Math.round((y0 - y1) / 0.055)), W = 28, prev = new Float32Array(W + 1), span = o.front ? Math.PI * 1.15 : Math.PI * 2, from = o.front ? Math.PI - span / 2 : 0;
      for (let y = 0; y <= H; y++) { const yy = lerp(y0, y1, y / H), row = []; for (let x = 0; x <= W; x++) { const a = from + x / W * span; let r = M.reach(Math.max(yy, ankle + 0.06), a) + d + flare * (y / H); r = Math.max(r, prev[x] * (o.taper || 0.992)); prev[x] = r; row.push(new V3(Math.sin(a) * r, yy, Math.cos(a) * r)); } rows.push(row); }
      c.grid(rows, p => hips(p.x, p.y), (x, y, p) => [x / W, p.y], o.front ? new V3(0, (y0 + y1) / 2, 0.1) : "row");
      if (!o.front) hide.hem = y1 + 0.07;
    };
    const band = (y, h, d, slot) => { const s = c.slot, f = c.fin; c.slot = slot; c.fin = 0; const rows = []; [[h / 2, -0.004], [h / 2, 0.005], [-h / 2, 0.005], [-h / 2, -0.004]].forEach(t => { const row = []; for (let x = 0; x <= 28; x++) { const a = x / 28 * Math.PI * 2, r = Math.max(M.reach(y, a), M.reach(y - h / 2, a), M.reach(y + h / 2, a)) + d + t[1]; row.push(new V3(Math.sin(a) * r, y + t[0], Math.cos(a) * r)); } rows.push(row); }); c.grid(rows, p => spine(p.y), (x, yy, p) => [x / 28, p.y], "row"); c.slot = s; c.fin = f; };
    // a roll round the neck: collar, scarf, towel
    const roll = (y, rr, tall, slot, fin, gap) => {
      const s = c.slot, f = c.fin; c.slot = slot; c.fin = fin; let nr = 0; for (let q = 0; q < 12; q++) nr += M.reach(neck + 0.02, q / 12 * Math.PI * 2) / 12; nr = clamp(nr, 0.050, 0.070); const rows = [], W = 24, H = 8, zc = P.Neck.z * 0.6 + P.Spine2.z * 0.4;
      for (let y2 = 0; y2 <= H; y2++) { const t = y2 / H * Math.PI * 2, row = []; for (let x = 0; x <= W; x++) { const a = lerp(gap || 0, Math.PI * 2 - (gap || 0), x / W) + Math.PI, dr = Math.sin(a) ** 2 * 0.012, r = nr + rr + Math.cos(t) * rr + dr, fr = -Math.cos(a); row.push(new V3(Math.sin(a) * r, y + Math.sin(t) * tall - fr * 0.024 + (Math.cos(a) > 0 ? 0.012 : 0), zc + Math.cos(a) * r * 0.98)); } rows.push(row); }
      c.grid(rows, () => [[ix.Spine2, 0.55], [ix.Neck, 0.45]], (x, yy) => [x / W * 0.5, yy / H * 0.15], "col"); c.slot = s; c.fin = f;
    };
    const tail = (x0, y0, y1, w, slot) => { const s = c.slot, f = c.fin; c.slot = slot; c.fin = 0; const pts = []; for (let q = 0; q <= 6; q++) { const y = lerp(y0, y1, q / 6), a = Math.PI - Math.atan2(x0, 0.13), lift = K.coat ? 0.034 : 0.012; pts.push(new V3(x0, y, -Math.abs(Math.cos(a)) * M.reach(Math.min(y, chest + 0.05), a) - lift)); } c.strap(pts, w, 0.012, p => spine(p.y), () => new V3(0, 0, -1)); c.slot = s; c.fin = f; };

    // ---- the garment
    const thick = { long: 0.017, trench: 0.014, jacket: 0.011, puff: 0.022, parka: 0.024, rain: 0.018, vest: 0.011, happi: 0.014, yukata: 0.012, apron: 0.009 }[K.coat] || 0;
    c.slot = 0; c.fin = K.coat === "rain" ? 1 : K.coat === "puff" || K.coat === "parka" ? 3 : K.coat === "vest" ? 5 : 0;
    if (K.coat === "apron") { shell(thick, { sleeve: 0, front: true, dip: 0.13 }); skirt(waist + 0.02, lerp(hip, knee, 0.72), thick + 0.004, 0.015, { front: true }); band(waist + 0.015, 0.03, thick, 1); }
    else if (K.coat) {
      const open = WARM[bodyId(e)] === 2 && (K.coat === "long" || K.coat === "trench" || K.coat === "jacket" || K.coat === "vest" || K.coat === "happi");
      shell(thick, { sleeve: K.coat === "vest" ? 0 : K.coat === "happi" ? 1 : 2, open, dip: K.coat === "yukata" ? 0.05 : 0, bell: K.coat === "yukata" });
      const hem = { long: lerp(hip, knee, 0.86), trench: lerp(hip, knee, 0.95), jacket: hip - 0.05, puff: hip - 0.08, parka: knee - 0.10, rain: lerp(hip, knee, 0.8), vest: hip - 0.04, happi: hip - 0.15, yukata: ankle + 0.07 }[K.coat];
      skirt(waist + 0.035, hem, thick + 0.003, { long: 0.05, trench: 0.06, jacket: 0, puff: -0.004, parka: 0.03, rain: 0.075, vest: 0.004, happi: 0.03, yukata: 0.006 }[K.coat], K.coat === "yukata" ? { taper: 0.985 } : null);
      if (K.coat === "trench") band(waist + 0.02, 0.045, thick + 0.006, 1); if (K.coat === "happi") band(waist, 0.04, thick + 0.004, 1);
      if (K.coat === "yukata") { band(waist + 0.07, 0.14, thick + 0.006, 1); roll(neck - 0.012, 0.011, 0.030, 1, 0, 0.35); }
      else if (K.coat !== "vest") roll(neck - 0.004, K.coat === "puff" || K.coat === "parka" ? 0.019 : 0.012, K.coat === "puff" || K.coat === "parka" ? 0.036 : 0.030, K.coat === "happi" ? 1 : 0, c.fin, K.coat === "puff" || K.coat === "parka" || K.coat === "rain" ? 0.12 : 0.42);
      const wrist = (b, d) => { let r = (e.female ? 0.038 : 0.043) + thick * 0.7; const v = new V3(); for (let i = 0; i < M.n; i++) { if (M.part[i] !== 3 || M.pa.getX(i) * b.x < 0) continue; v.fromBufferAttribute(M.pa, i).sub(b); const t = v.dot(d); if (t < -0.05 || t > 0.03) continue; r = Math.max(r, v.addScaledVector(d, -t).length()); } return Math.min(r, 0.064); };
      if (K.coat !== "vest" && K.coat !== "happi") ["L", "R"].forEach(s => {       // cuffs
        const a = P[s + "_Forearm"], b = P[s + "_Hand"], d = new V3().subVectors(b, a).normalize(), o = b.clone().addScaledVector(d, -0.036), r = K.coat === "yukata" ? 0.062 : wrist(b, d) + 0.005, g = new THREE.CylinderGeometry(r, r * (K.coat === "yukata" ? 0.72 : 1), K.coat === "yukata" ? 0.16 : 0.105, 14, 1, true), m = new THREE.Matrix4().compose(o.addScaledVector(d, K.coat === "yukata" ? -0.07 : 0), new THREE.Quaternion().setFromUnitVectors(new V3(0, 1, 0), d), new V3(1, 1, K.coat === "yukata" ? 1.5 : 1)); c.add(g, m, [[ix[s + "_Forearm"], 1]]);
      });
    }
    // ---- the head: how big it is under a hat, hair flattened
    const ey = P.LEye.y, brow = P.LInnerEyebrow.y, hd = P.Head; if (!R.skull) { const g = turned(R.M.heads.find(h => /_head$/.test(h.material.name)).geometry.attributes.position); let x = 0, t = 0, z0 = 9, z1 = -9; for (let i = 0; i < g.count; i++) { const y = g.getY(i); if (y < brow + 0.02) continue; x = Math.max(x, Math.abs(g.getX(i))); t = Math.max(t, y); z0 = Math.min(z0, g.getZ(i)); z1 = Math.max(z1, g.getZ(i)); } R.skull = { w: Math.min(x, 0.094), top: t, z0, z1: Math.min(z1, z0 + 0.222) }; }
    const S = R.skull, hw = S.w * (1 + 0.02 * L.build) + 0.007, zc = (S.z0 + S.z1) / 2, hl = (S.z1 - S.z0) / 2 + 0.009, head = [[ix.Head, 1]], at = (x, y, z, sx, sy, sz) => new THREE.Matrix4().compose(new V3(x, y, z), new THREE.Quaternion(), new V3(sx, sy, sz));
    const dome = (y0, top, grow, seg) => c.add(new THREE.SphereGeometry(1, 20, 9, 0, Math.PI * 2, 0, Math.PI / 2), at(0, y0, zc, hw + grow, top - y0 + grow, hl + grow), head);
    const brim = (y0, w, droop, front, thickB) => { const rows = []; for (let q = 0; q <= 4; q++) { const row = [], t = q < 3 ? q / 2 : (4 - q) / 2, dn = q < 3 ? 0 : thickB || 0.003; for (let x = 0; x <= 28; x++) { const a = x / 28 * Math.PI * 2, fr = front ? Math.max(0, -Math.cos(a)) ** 1.6 : 1; row.push(new V3(Math.sin(a) * (hw + w * t * fr), y0 - dn - droop * t * t * fr, zc + Math.cos(a) * (hl + w * t * fr))); } rows.push(row); } c.grid(rows, () => head, (x, y) => [x / 28 * 0.8, y * 0.05], "col"); };
    c.slot = 2; c.fin = 0; const hy = brow + 0.020;
    if (K.hat === "cap") { dome(hy, S.top, 0.004); brim(hy + 0.005, 0.082, 0.030, true); }
    else if (K.hat === "beanie") { dome(hy - 0.014, S.top + 0.010, 0.006); const g = new THREE.TorusGeometry(1, 0.075, 8, 26); g.rotateX(Math.PI / 2); c.add(g, at(0, hy - 0.004, zc, hw + 0.004, 0.30, hl + 0.004), head); }
    else if (K.hat === "straw") { c.fin = 2; dome(hy + 0.018, S.top + 0.014, 0.006); brim(hy + 0.022, 0.125, 0.026); }
    else if (K.hat === "sunhat") { dome(hy + 0.002, S.top + 0.004, 0.006); brim(hy + 0.006, 0.100, 0.042); }
    else if (K.hat === "bucket") { dome(hy, S.top + 0.004, 0.006); brim(hy + 0.006, 0.048, 0.040); }
    else if (K.hat === "beret") { c.add(new THREE.SphereGeometry(1, 20, 10), new THREE.Matrix4().compose(new V3(0.008, S.top - 0.020, zc + 0.010), new THREE.Quaternion().setFromEuler(new THREE.Euler(0.16, 0, 0.14)), new V3(hw + 0.016, 0.040, hl + 0.012)), head); dome(hy + 0.026, S.top - 0.01, 0.003); }
    else if (K.hat === "hard") { c.fin = 1; dome(hy, S.top + 0.020, 0.014); brim(hy + 0.003, 0.040, 0.008, true, 0.006); const g = new THREE.TorusGeometry(1, 0.06, 6, 26); g.rotateX(Math.PI / 2); c.add(g, at(0, hy + 0.004, zc, hw + 0.014, 0.08, hl + 0.014), head); }
    else if (K.hat === "hood") {
      c.slot = 0; c.fin = 1; const rows = []; for (let q = 0; q <= 12; q++) { const row = [], t = q / 12; for (let x = 0; x <= 20; x++) { const a = lerp(-1, 1, x / 20) * Math.PI * 0.94, rim = (1 - t) ** 3, y = Math.cos(a), r = hw + 0.026 + Math.max(0, -y) * 0.016; const depth = lerp(S.z0 - 0.018, S.z1 + 0.018, Math.sin(t * Math.PI / 2)), sh = Math.sqrt(Math.max(0, 1 - t ** 3.2)); const yy = ey + 0.005 + (y > 0 ? (S.top + 0.022 - ey) : (ey - neck + 0.01)) * y * Math.max(sh, y < 0 ? 0.55 : 0); row.push(new V3(Math.sin(a) * r * sh * (1 + rim * 0.05), yy, depth)); } rows.push(row); }
      c.grid(rows, p => { const k = sst(neck + 0.01, ey - 0.03, p.y); return [[ix.Head, k], [ix.Spine2, 1 - k]]; }, (x, y, p) => [p.x, p.y], new V3(0, ey, hd.z));
    }
    // ---- the face: glasses and mask sit on this person's own features
    const on = (x, y, z) => face.f(new V3(x, y, z)), hg = face.z || (face.z = turned(face.geos[R.M.heads.findIndex(h => /_head$/.test(h.material.name))].attributes.position));
    const faceZ = (x, y, r) => { let z = 9; for (let i = 0; i < hg.count; i++) if (Math.abs(hg.getX(i) - x) < r && Math.abs(hg.getY(i) - y) < r) z = Math.min(z, hg.getZ(i)); return z; };
    if (K.eyes) {
      const el = on(P.LEye.x, P.LEye.y, P.LEyeBlinkTop.z), big = K.eyes === "shades", rx = big ? 0.0265 : 0.0235, ry = big ? 0.0215 : (L.seed & 1 ? 0.0185 : 0.0155), ex = Math.max(Math.abs(el.x) + 0.001, rx + 0.0075), z = Math.min(el.z, faceZ(ex, el.y + 0.012, 0.014)) - 0.006, sq = L.seed & 2 ? 1 : 0.55;
      [-1, 1].forEach(s => {
        c.slot = 5; c.fin = 1; const rim = new THREE.TorusGeometry(1, 0.075, 5, 22), q = rim.attributes.position; for (let i = 0; i < q.count; i++) { const a = Math.atan2(q.getY(i), q.getX(i)), k = 1 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))); q.setXY(i, q.getX(i) * lerp(1, k, 0.5 * sq), q.getY(i) * lerp(1, k, 0.5 * sq)); } rim.computeVertexNormals(); const m = at(s * ex, el.y - 0.002, z, rx, ry, 0.016); c.add(rim, m, head);
        if (big) { c.fin = 4; const d = new THREE.CircleGeometry(1.04, 20); d.rotateY(Math.PI); c.add(d, at(s * ex, el.y - 0.002, z, rx, ry, 1), head); c.fin = 1; }
        const g = new THREE.BoxGeometry(0.0026, 0.0042, 1); const x0 = ex + rx, x1 = S.w + 0.001, z1 = hd.z - 0.005, len = Math.hypot(x1 - x0, z1 - z); c.add(g, new THREE.Matrix4().compose(new V3(s * (x0 + x1) / 2, el.y + 0.001, (z + z1) / 2), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, s * Math.atan2(x1 - x0, z1 - z), 0)), new V3(1, 1, len)), head);
      });
      c.add(new THREE.BoxGeometry(1, 0.003, 0.003), at(0, el.y + 0.003, z - 0.001, (ex - rx) * 2 + 0.003, 1, 1), head);
    }
    if (K.mask) {
      c.slot = 4; c.fin = 0; const m0 = on(0, (P.MUpperLip.y + P.MBottomLip.y) / 2, P.MUpperLip.z), nz = on(P.MNose.x, P.MNose.y, P.MNose.z), y0 = nz.y + 0.014, y1 = m0.y - 0.044, rows = [], pz = [];
      for (let y = 0; y <= 8; y++) { const yy = lerp(y0, y1, y / 8), row = [], prof = []; for (let x = 0; x <= 14; x++) { const X = lerp(-1, 1, x / 14) * (0.056 - 0.012 * (y / 8) ** 2); prof.push([X, Math.min(0.02 + hd.z, faceZ(X, yy, 0.0075))]); } for (let x = 0; x <= 14; x++) { let z = prof[x][1]; for (let a = 0; a < x; a++) for (let b = x + 1; b <= 14; b++) z = Math.min(z, lerp(prof[a][1], prof[b][1], (x - a) / (b - a))); pz.push(z); } for (let x = 0; x <= 14; x++) row.push(new V3(prof[x][0], yy, 0)); rows.push(row); }
      for (let y = 0; y <= 8; y++) for (let x = 0; x <= 14; x++) { let z = pz[y * 15 + x]; for (let a = 0; a < y; a++) for (let b = y + 1; b <= 8; b++) z = Math.min(z, lerp(pz[a * 15 + x], pz[b * 15 + x], (y - a) / (b - a))); rows[y][x].z = z - 0.0035 - (Math.abs((y % 3) - 1) < 0.5 && y > 1 && y < 7 ? 0.0012 : 0); }
      c.grid(rows, p => { const k = sst(m0.y + 0.02, m0.y - 0.03, p.y) * 0.5; return [[ix.Head, 1 - k], [ix.MJaw === undefined ? ix.Head : ix.MJaw, k]]; }, (x, y) => [x / 14 * 0.16, y / 8 * 0.1], new V3(0, ey, hd.z));
      [-1, 1].forEach(s => [0, 8].forEach(y => { const a = rows[y][s < 0 ? 0 : 14], b = new V3(s * (S.w - 0.008), ey - 0.018, hd.z - 0.012), d = new V3().subVectors(b, a); c.add(new THREE.BoxGeometry(0.0016, 0.0022, 1), new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(new V3(0, 0, 1), d.clone().normalize()), new V3(1, 1, d.length())), head); }));
    }
    if (K.neck === "scarf") { roll(neck + 0.004, 0.022, 0.034, 3, 0); roll(neck - 0.022, 0.030, 0.026, 3, 0); tail(0.045, neck - 0.03, chest - 0.14, 0.085, 3); }
    if (K.neck === "towel") { roll(neck - 0.006, 0.012, 0.022, 3, 0, 0.45); tail(0.052, neck - 0.012, chest + 0.01, 0.055, 3); tail(-0.052, neck - 0.012, chest - 0.02, 0.055, 3); }
    // ---- carried
    const lift = thick + 0.004; c.slot = 6; c.fin = 0;
    if (K.bag === "pack") {
      const back = Math.max(M.reach(chest, 0), M.reach(P.Spine1.y, 0)) + lift, yb = P.Spine1.y + 0.02, g = new THREE.SphereGeometry(1, 18, 14), q = g.attributes.position; for (let i = 0; i < q.count; i++) { const f = v => Math.sign(v) * Math.pow(Math.abs(v), 0.42); q.setXYZ(i, f(q.getX(i)), f(q.getY(i)), f(q.getZ(i))); } g.computeVertexNormals(); c.add(g, at(0, yb, back + 0.062, 0.135, 0.20, 0.065), p => spine(p.y));
      const g2 = new THREE.SphereGeometry(1, 12, 10), q2 = g2.attributes.position; for (let i = 0; i < q2.count; i++) { const f = v => Math.sign(v) * Math.pow(Math.abs(v), 0.45); q2.setXYZ(i, f(q2.getX(i)), f(q2.getY(i)), f(q2.getZ(i))); } g2.computeVertexNormals(); c.add(g2, at(0, yb - 0.08, back + 0.13, 0.10, 0.09, 0.022), p => spine(p.y));
      [-1, 1].forEach(s => { const pts = [], X = 0.088, ys = Math.min(P.L_Clavicle.y + 0.050, Math.max(...Array.from({ length: M.n }, (_, i) => M.part[i] === 0 && Math.abs(M.pa.getX(i) - s * X) < 0.02 ? M.pa.getY(i) : 0))); const zf = y => -(M.reach(y, Math.PI - Math.atan2(X, 0.12)) * Math.cos(Math.atan2(X, 0.12))) - lift;
        pts.push(new V3(s * X, yb + 0.17, back + 0.01), new V3(s * X, ys + lift, 0.045), new V3(s * X, ys + lift + 0.003, 0.0), new V3(s * X, ys + lift - 0.022, zf(ys - 0.06) * 0.72)); for (let k = 0; k <= 4; k++) { const y = lerp(ys - 0.075, yb - 0.08, k / 4); pts.push(new V3(s * X * (1 + k * 0.10), y, zf(y))); }
        { const y = yb - 0.13, sr = M.reach(y, Math.PI / 2) + lift; pts.push(new V3(s * sr * 0.86, y, zf(y) * 0.62), new V3(s * sr, y - 0.01, 0), new V3(s * 0.11, y - 0.01, back)); }
        c.strap(new THREE.CatmullRomCurve3(pts).getPoints(30), 0.040, 0.009, p => spine(p.y), p => new V3(0, p.y > ys - 0.03 ? 1 : 0, p.z > 0.02 ? 0.6 : -0.6)); });
    } else if (K.bag === "sling") {
      const s = L.seed & 4 ? 1 : -1, yb = hip + 0.03, r = M.reach(yb, s * Math.PI / 2) + lift + 0.02, g = new THREE.SphereGeometry(1, 14, 12), q = g.attributes.position; for (let i = 0; i < q.count; i++) { const f = v => Math.sign(v) * Math.pow(Math.abs(v), 0.3); q.setXYZ(i, f(q.getX(i)), f(q.getY(i)), f(q.getZ(i))); } g.computeVertexNormals(); c.add(g, at(s * (r + 0.022), yb - 0.04, 0.03, 0.036, 0.105, 0.135), hips(s * 0.1, hip - 0.05));
      const sy = P.L_Clavicle.y + 0.055, pts = []; for (let k = 0; k <= 30; k++) { const a = k / 30 * Math.PI * 2, t = (1 - Math.cos(a)) / 2, y = lerp(yb + 0.05, sy, t), side = Math.sin(a), px = lerp(s * r, -s * 0.085, t), az = Math.atan2(px, side * 0.1), rr = M.reach(Math.min(y, neck - 0.07), az) + lift; const z = side * Math.abs(Math.cos(az)) * rr * (1 - sst(0.86, 1, t) * 0.5); pts.push(new V3(px, y, z + 0.01)); }
      c.strap(pts, 0.032, 0.007, p => spine(p.y), p => new V3(p.x * 0.5, p.y > sy - 0.05 ? 0.2 : 0, p.z || 0.01));
    }
    if (K.boots) { c.slot = 7; c.fin = 1; ["L", "R"].forEach(s => { const a = P[s + "_Calf"], b = P[s + "_Foot"], rows = []; for (let y = 0; y <= 6; y++) { const yy = lerp(knee - 0.13, 0.055, y / 6), t = (a.y - yy) / (a.y - b.y), cx = lerp(a.x, b.x, t), row = []; let cz = 0, n = 0, r = 0.045; for (let i = 0; i < M.n; i++) if (M.part[i] >= 7 && M.pa.getX(i) * a.x > 0 && Math.abs(M.pa.getY(i) - yy) < 0.03) { cz += M.pa.getZ(i); n++; } cz = n ? cz / n : lerp(a.z, b.z, t); for (let i = 0; i < M.n; i++) if (M.part[i] >= 7 && M.pa.getX(i) * a.x > 0 && Math.abs(M.pa.getY(i) - yy) < 0.02) r = Math.max(r, Math.hypot(M.pa.getX(i) - cx, M.pa.getZ(i) - cz)); r = clamp(r + 0.006, 0.050, lerp(0.078, 0.056, sst(0, 5, y))); for (let x = 0; x <= 16; x++) { const an = x / 16 * Math.PI * 2; row.push(new V3(cx + Math.sin(an) * r, yy, cz + Math.cos(an) * r)); } rows.push(row); } c.grid(rows, p => { const k = sst(b.y + 0.05, b.y - 0.03, p.y); return [[ix[s + "_Calf"], 1 - k], [ix[s + "_Foot"], k]]; }, (x, y, p) => [x / 16 * 0.4, p.y], "row"); });
      // the foot: a round-toed gumboot, flat underneath, from the heel to past the toes
      ["L", "R"].forEach(s => { const a = P[s + "_Foot"], t = P[s + "_Toe0"], dx = t.x - a.x, dz = t.z - a.z, l = Math.hypot(dx, dz), g = new THREE.SphereGeometry(1, 16, 12), q = g.attributes.position; for (let i = 0; i < q.count; i++) { const z = q.getZ(i), y = q.getY(i), toe = sst(-0.2, 1, z); q.setXYZ(i, Math.sign(q.getX(i)) * Math.pow(Math.abs(q.getX(i)), 0.8) * (0.046 + 0.006 * toe), Math.max(-0.045, y * (0.066 - 0.022 * toe)), z * 0.145); } g.computeVertexNormals(); c.add(g, new THREE.Matrix4().compose(new V3(a.x + dx * 0.52, 0.047, a.z + dz * 0.52), new THREE.Quaternion().setFromAxisAngle(new V3(0, 1, 0), Math.atan2(dx / l, dz / l)), new V3(1, 1, 1)), p => { const k = sst(l * 0.75, l * 1.1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / l); return [[ix[s + "_Foot"], 1 - k], [ix[s + "_Toe0"], k]]; }); });
      hide.boot = knee - 0.15;
    }
    // ---- the body under a garment is not drawn, so it can never poke through (and costs nothing)
    let under = null;
    if (hide.top || hide.hem < 9 || hide.boot) {
      const id = M.g.index, keep = [], hx = Math.abs(P.L_Hand.x), sunk = i => { const y = M.pa.getY(i), q = M.part[i]; if (q === 0 || q === 5) { if (y < waist) return y > hide.hem; return hide.top && y < neck - 0.035 - (throat(i) ? hide.dip * 1.3 : 0) && !(hide.open && M.inner[i]); } if (q === 2) return hide.sleeve > 1 || (hide.sleeve === 1 && Math.abs(M.pa.getX(i)) < lerp(Math.abs(P.L_UpperArm.x), Math.abs(P.L_Forearm.x), 0.6)); if (q === 3) return hide.sleeve > 1 && Math.abs(M.pa.getX(i)) < hx - 0.03; if (hide.boot && (q === 7 || q === 8) && y < hide.boot) return true; if (q === 6 || q === 7) return y > hide.hem; return false; };
      const gone = new Uint8Array(M.n); for (let i = 0; i < M.n; i++) gone[i] = sunk(i) ? 1 : 0;
      for (let t = 0; t < id.count; t += 3) { const a = id.getX(t), b = id.getX(t + 1), q = id.getX(t + 2); if (!(gone[a] && gone[b] && gone[q])) keep.push(a, b, q); }
      under = new THREE.BufferGeometry(); for (const k in M.g.attributes) under.setAttribute(k, M.g.attributes[k]); under.setIndex(keep);
    }
    return { geo: c.i.length ? c.geometry() : null, under };
  }
  const kits = new Map();
  function kitOf(e, L, face) {
    const K = L.kit; if (!Object.keys(K).some(k => k !== "pattern")) return null;
    const key = [e.name, L.build, K.coat, K.hat, K.neck, K.bag && K.bag + (L.seed & 4), K.boots, K.eyes ? K.eyes + (L.seed & 3) + face.key : "", K.mask ? "m" + face.key : ""].join("|");
    let k = kits.get(key);
    if (k) { kits.delete(key); kits.set(key, k); return k; }
    const t0 = performance.now(); k = cutKit(e, L, face); NL.stats.kits++; NL.stats.kitMs += performance.now() - t0;
    kits.set(key, k);
    if (kits.size > (tier() === "low" ? 90 : 220)) { const first = kits.keys().next().value, old = kits.get(first); if (old.geo) old.geo.dispose(); kits.delete(first); }
    return k;
  }
  // the garments' cloth: one PBR fabric, dyed per person
  let cloth = null;
  function clothMat() {
    if (cloth) return cloth;
    const L = new THREE.TextureLoader(), t = (n, srgb) => { const x = L.load(base + "art/pbr/" + n); x.wrapS = x.wrapT = THREE.RepeatWrapping; x.repeat.set(4, 4); x.anisotropy = 4; if (srgb) x.encoding = THREE.sRGBEncoding; return x; };
    let m = new THREE.MeshStandardMaterial({ name: "npc_cloth", color: 0xffffff, map: t("fabric_col.jpg", true), normalMap: t("fabric_nor.jpg"), roughnessMap: t("fabric_rough.jpg"), roughness: 1, metalness: 0, skinning: true, side: THREE.DoubleSide });
    m.normalScale.set(0.35, 0.35); m.userData.shigoto = { kind: "cloth" };
    try { const Ch = typeof charsLib === "function" ? charsLib() : window.SHIGOTO && SHIGOTO.characters && SHIGOTO.characters(THREE); if (Ch) m = Ch.material(m, { skinned: true, model: "npc garments" }); } catch (err) { /* plain cloth */ }
    m.side = THREE.DoubleSide; if (typeof gfx !== "undefined" && gfx.env) { m.envMap = gfx.env; m.envMapIntensity = 0.25; } return (cloth = m);
  }

  // ================================================================ umbrellas and parasols
  const shade = {};
  function brollyGeo(clear) {
    if (shade[clear]) return shade[clear];
    const p = [], n = [], u = [], c = [], ix = [], R = 0.52, N = 8, H = 6, tint = (r, a) => { for (let q = 0; q < r; q++) c.push(1, 1, 1, a); };
    for (let s = 0; s < N; s++) for (let pass = 0; pass < 1; pass++) {
      const o = p.length / 3; for (let y = 0; y <= H; y++) for (let x = 0; x <= 4; x++) { const t = y / H, a = (s + x / 4) / N * Math.PI * 2, sag = 1 - 0.055 * Math.sin(x / 4 * Math.PI) * t, r = R * Math.sin(t * 1.16) / Math.sin(1.16) * sag, yy = 0.84 + 0.23 * (Math.cos(t * 1.16) - 1) / (1 - Math.cos(1.16)) + 0.008 * Math.sin(x / 4 * Math.PI) * t; p.push(Math.sin(a) * r, yy, Math.cos(a) * r); const nl = Math.hypot(r, 0.35); n.push(Math.sin(a) * r / nl, 0.35 / nl + 0.3, Math.cos(a) * r / nl); u.push(a, t); const rib = x === 0 || x === 4; c.push(1, 1, 1, clear ? (rib || y === H ? 0.55 : 0.26) : 1); }
      for (let y = 0; y < H; y++) for (let x = 0; x < 4; x++) { const a = o + y * 5 + x; ix.push(a, a + 5, a + 1, a + 1, a + 5, a + 6); }
    }
    const rod = (r, y0, y1, x0, x1, z0, z1, g) => { const o = p.length / 3, A = new V3(x0, y0, z0), B = new V3(x1, y1, z1), d = new V3().subVectors(B, A).normalize(), s = new V3(0, 0, 1).cross(d); if (s.lengthSq() < 0.01) s.set(1, 0, 0); s.normalize(); const w = new V3().crossVectors(d, s); [A, B].forEach(P => { for (let q = 0; q <= 6; q++) { const a = q / 6 * Math.PI * 2, v = s.clone().multiplyScalar(Math.cos(a)).addScaledVector(w, Math.sin(a)); p.push(P.x + v.x * r, P.y + v.y * r, P.z + v.z * r); n.push(v.x, v.y, v.z); u.push(0, 0); c.push(g, g, g, -1); } }); for (let q = 0; q < 6; q++) ix.push(o + q, o + q + 1, o + q + 7, o + q + 1, o + q + 8, o + q + 7); };
    rod(0.0055, -0.06, 0.88, 0, 0, 0, 0, 0.5); rod(0.013, -0.15, 0.03, 0, 0, 0, 0, 0.06); rod(0.011, -0.15, -0.172, 0, 0, 0, 0.022, 0.06); rod(0.011, -0.172, -0.15, 0, 0, 0.022, 0.044, 0.06);
    for (let s = 0; s < N; s++) { const a = s / N * Math.PI * 2; rod(0.0018, 0.62, 0.788, 0, Math.sin(a) * 0.28, 0, Math.cos(a) * 0.28, 0.5); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(n, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(u, 2)); g.setAttribute("aTone", new THREE.Float32BufferAttribute(c, 4)); g.setIndex(ix); g.computeBoundingSphere(); return (shade[clear] = g);
  }
  const brollyMats = {};
  function brollyMat(b) {
    const key = b.kind + b.col; if (brollyMats[key]) return brollyMats[key];
    const src = clothMat(), clear = b.kind === "clear", m = new THREE.MeshStandardMaterial({ name: "npc_umbrella", color: colour(b.col), map: clear ? null : src.map, normalMap: clear ? null : src.normalMap, roughnessMap: clear ? null : src.roughnessMap, roughness: clear ? 0.16 : 0.7, metalness: 0, side: THREE.DoubleSide, transparent: clear, depthWrite: !clear });
    if (src.envMap) { m.envMap = src.envMap; m.envMapIntensity = clear ? 0.7 : 0.25; } m.userData = { shDry: true, pbrDone: true };
    m.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute vec4 aTone; varying vec4 vTone;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvTone = aTone;"); sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec4 vTone;").replace("#include <map_fragment>", "#include <map_fragment>\nif ( vTone.a < 0.0 ) diffuseColor = vec4( vTone.rgb, 1.0 );" + (clear ? " else diffuseColor.a *= vTone.a;" : " else diffuseColor.rgb = diffuse * clamp( dot( diffuseColor.rgb, vec3( 0.333 ) ) / max( 0.32 * dot( diffuse, vec3( 0.333 ) ), 0.001 ), 0.6, 1.2 );")); };
    m.customProgramCacheKey = () => "npc-umbrella1" + (clear ? "c" : "o"); return (brollyMats[key] = m);
  }
  // the arm that holds one up: worked out once for a body (elbow in, fist in front of the shoulder), and laid over its walk, idle and run
  // and over what people do while they talk (talk.js), so that in the rain it stays up through a bow or a nod; eating and phoning need the hand
  const HELD = { walk: 1, idle: 1, run: 1, chatting: 1, nod: 1, bow: 1, deepbow: 1, folded: 1, square: 1 };
  function holdOf(e) {
    if (e.npcHold) return e.npcHold;
    const root = e.root, B = {}; root.traverse(o => { if (o.isBone) B[o.name.replace(/^Bip01_/, "")] = o; });
    const arm = [B.R_UpperArm, B.R_Forearm, B.R_Hand], fing = Object.keys(B).filter(n => /^R_Finger/.test(n)).map(n => B[n]), all = arm.concat(fing), keep = all.map(b => b.quaternion.clone()), par = root.parent; if (par) par.remove(root);
    root.updateMatrixWorld(true); const w = b => b.getWorldPosition(new V3()), S = w(arm[0]), l1 = S.distanceTo(w(arm[1])), l2 = w(arm[1]).distanceTo(w(arm[2])), fwd = new V3(0, 0, 1), side = new V3(Math.sign(S.x) || -1, 0, 0), T = S.clone().add(new V3(0, -0.11, 0)).addScaledVector(fwd, 0.235).addScaledVector(side, -0.015);
    const d = new V3().subVectors(T, S), D = Math.min(d.length(), (l1 + l2) * 0.98); d.normalize(); const a = Math.acos(clamp((l1 * l1 + D * D - l2 * l2) / (2 * l1 * D), -1, 1)), down = new V3(0, -1, 0).addScaledVector(side, 0.25).addScaledVector(d, -new V3(0, -1, 0).addScaledVector(side, 0.25).dot(d)).normalize(), E = S.clone().addScaledVector(d, Math.cos(a) * l1).addScaledVector(down, Math.sin(a) * l1);
    const aim = (b, child, to) => { const p = w(b), c = w(child).sub(p).normalize(), q = new THREE.Quaternion().setFromUnitVectors(c, to.clone().sub(p).normalize()), pq = b.parent.getWorldQuaternion(new THREE.Quaternion()); b.quaternion.copy(pq.clone().invert().multiply(q).multiply(pq).multiply(b.quaternion)); b.updateMatrixWorld(true); };
    aim(arm[0], arm[1], E); aim(arm[1], arm[2], T);
    // the fist: fingers level and forward round an upright shaft, curled in
    const mid = B.R_Finger2 || fing[0], idx = B.R_Finger1, pky = B.R_Finger4; if (mid && idx && pky) { aim(arm[2], mid, w(arm[2]).add(new V3(0, 0.02, 0.1)).addScaledVector(side, -0.03)); const ax = w(mid).sub(w(arm[2])).normalize(), up = w(idx).sub(w(pky)); up.addScaledVector(ax, -up.dot(ax)).normalize(); const want = new V3(0, 1, 0); want.addScaledVector(ax, -want.dot(ax)).normalize(); const q = new THREE.Quaternion().setFromUnitVectors(up, want), pq = arm[2].parent.getWorldQuaternion(new THREE.Quaternion()); arm[2].quaternion.copy(pq.clone().invert().multiply(q).multiply(pq).multiply(arm[2].quaternion)); arm[2].updateMatrixWorld(true);
      const palm = new V3().crossVectors(new V3(0, 1, 0), ax).multiplyScalar(1); if (palm.dot(side) > 0) palm.negate(); fing.forEach(f => { const ch = f.children.find(o => o.isBone); if (/Finger0/.test(f.name)) return; const k = ch ? w(ch).sub(w(f)).normalize() : null; if (!k) return; const axis = new V3().crossVectors(k, palm).normalize(), turn = new THREE.Quaternion().setFromAxisAngle(axis, 1.1), pq2 = f.parent.getWorldQuaternion(new THREE.Quaternion()); f.quaternion.copy(pq2.clone().invert().multiply(turn).multiply(pq2).multiply(f.quaternion)); f.updateMatrixWorld(true); }); }
    const grip = mid ? w(arm[2]).lerp(w(mid), 0.95) : w(arm[2]); grip.addScaledVector(side, -0.022);
    const local = arm[2].matrixWorld.clone().invert().multiply(new THREE.Matrix4().compose(grip, new THREE.Quaternion().setFromEuler(new THREE.Euler(0.08, 0, -side.x * -0.10)), new V3(1, 1, 1)));
    const tracks = all.map((b, i) => [b.name + ".quaternion", b.quaternion.clone()]); all.forEach((b, i) => b.quaternion.copy(keep[i])); if (par) par.add(root); root.updateMatrixWorld(true);
    // any clip with that arm laid over it (each person has their own walk and way of standing: motion.js)
    const names = new Set(tracks.map(t => t[0])), held = new Map(), hold = c => { if (held.has(c)) return held.get(c); const n = new THREE.AnimationClip(c.name + "_brolly", c.duration, c.tracks.filter(t => !names.has(t.name)).concat(tracks.map(t => new THREE.QuaternionKeyframeTrack(t[0], [0, c.duration], [t[1].x, t[1].y, t[1].z, t[1].w, t[1].x, t[1].y, t[1].z, t[1].w])))); n.naturalSpeed = c.naturalSpeed; n.kind = c.kind; held.set(c, n); return n; };
    return (e.npcHold = { local, hold, tracks });
  }
  window.NPC_LOOK_HOLD = e => holdOf(e).tracks;             // (for the viewer)
  // put it up, or down
  NL.umbrella = function (p, b) {
    const L = p.look; if (!L || !p.hand || !!b === !!L.up) return;
    const H = holdOf(L.e), sp = p.cur ? p.cur.getEffectiveTimeScale() : 1, was = p.clip;
    if (b) {
      const m = L.brollyMesh || (L.brollyMesh = new THREE.Mesh(brollyGeo(b.kind === "clear"), brollyMat(b))); m.geometry = brollyGeo(b.kind === "clear"); m.material = brollyMat(b);
      H.local.decompose(m.position, m.quaternion, m.scale); m.castShadow = tier() !== "low"; m.userData.shared = true; p.hand.add(m);
      L.own = {}; Object.keys(HELD).forEach(k => { const a = p.acts[k]; if (!a) return; L.own[k] = a; p.acts[k] = p.mixer.clipAction(H.hold(a.getClip())); }); NL.stats.brollies++;
    } else { if (L.brollyMesh && L.brollyMesh.parent) L.brollyMesh.parent.remove(L.brollyMesh); Object.keys(L.own || {}).forEach(k => { p.acts[k] = L.own[k]; }); }
    L.up = b || null;
    if (was && HELD[was] && p.cur) { const t = p.cur.time; p.clip = ""; pedPlay(p, was, 0.35, sp); p.cur.time = t; }
  };

  // ================================================================ dressing a figure
  // fig: what pplFigure made (its own skeleton, the cast's materials). Afterwards it is this person.
  NL.dress = function (fig, e, L, height) {
    const M = meshesOf(fig.body), R = rig(e), face = faceOf(e, L), kit = L.keep ? null : kitOf(e, L, face), mats = []; L.e = e; L.mats = mats;
    M.heads.forEach(h => { const k = kindOf(h.material.name), i = R.M.heads.findIndex(q => q.material === h.material), m = wear(h.material, k); paint(m, k, L, e); h.material = m; mats.push(m); if (i >= 0) h.geometry = face.geos[i]; if (/_glasses$/.test(m.name) && (L.kit.eyes || L.seed & 8)) h.visible = false; });
    const b = M.body, bm = wear(b.material, "body"); paint(bm, "body", L, e); b.material = bm; mats.push(bm); b.geometry = kit && kit.under || buildGeo(e, L.build);
    if (kit && kit.geo) {
      const m = wear(clothMat(), "kit"), P = m.npcU.npcPal.value, set = (i, hex) => { const c = colour(hex || "#888888"); P[i].set(c.r * 1.2 + 0.010, c.g * 1.2 + 0.010, c.b * 1.2 + 0.011); }; set(0, L.col.coat); set(1, L.col.trim); set(2, L.col.hat); set(3, L.col.neck); set(4, L.col.mask); set(5, L.kit.eyes === "shades" ? "#101114" : L.col.eyes); set(6, L.col.bag); set(7, L.col.boots);
      const type = L.kit.coat; m.npcU.npcKit.value.set(type === "yukata" ? (L.kit.pattern === 1 ? 1 : L.kit.pattern === 4 ? 4 : 3) : 0, 0, type === "long" || type === "trench" ? 2 : type === "apron" || type === "yukata" || !type ? 0 : 1, rig(e).P.Spine1.y - 0.06);
      if (type === "yukata") { const t = colour(L.seed & 16 ? "#f3efe4" : "#2a3a5e"); m.npcU.npcPat.value.set(t.r, t.g, t.b); }
      const k = new THREE.SkinnedMesh(kit.geo, m); k.name = "npc_kit"; k.frustumCulled = false; k.castShadow = b.castShadow; k.receiveShadow = b.receiveShadow; k.userData.shDry = true; k.bind(b.skeleton, b.bindMatrix.clone().multiply(TURN)); b.parent.add(k); mats.push(m); L.mesh = k;
    }
    if (fig.holder.children[0]) { const w = fig.holder.children[0].scale; w.x *= 1 + L.wide; w.z *= 1 + L.wide; }
    L.describe = [L.age < 30 ? "young" : L.age > 62 ? "elderly" : "", L.kit.coat, L.kit.hat, L.kit.neck, L.kit.bag, L.kit.mask && "mask", L.kit.eyes].filter(Boolean).join(", ");
    fig.look = L; NL.stats.looks++; return fig;
  };
  NL.undress = function (p) { const L = p && p.look; if (!L || !L.mats) return; const put = L.mats; L.mats = null; put.forEach(m => { const q = pools.get(m.npcSrc); if (q && q.length < 60) q.push(m); else m.dispose(); }); };
  NL.report = () => Object.assign({ pooled: [...pools.values()].reduce((a, l) => a + l.length, 0), kitsHeld: kits.size, kitAvgMs: NL.stats.kits ? +(NL.stats.kitMs / NL.stats.kits).toFixed(1) : 0 }, NL.stats);

  // ================================================================ the game
  if (typeof pplFigure !== "function") return;                    // the viewer stops here
  const figureOrig = pplFigure;
  window.pplFigure = function (e, height, o) {
    o = o || {};
    if (o.look === false || !e || e.story || !pplLib.real || !e.root) return figureOrig(e, height);
    try {
      const pos = o.at || (typeof player !== "undefined" ? player.pos : { x: 0, z: 0 }), cl = NL.climate(pos.x, pos.z), inside = typeof interior !== "undefined" && interior.active, seed = o.seed === undefined ? (Math.random() * 4294967295) >>> 0 : o.seed >>> 0;
      if (inside) { cl.rain = 0; cl.sun = 0; }                     // nobody shops with their hood up
      if (o.clothes !== false && !o.keep) e = recast(e, cl, rng(seed ^ 0x2f6b), !!o.street, o.seed !== undefined);
      const f = figureOrig(e, height), L = NL.plan(e, { seed, age: o.age, climate: cl, seated: o.seated, clothes: o.clothes });
      return NL.dress(f, e, L, height);
    } catch (err) { if (!NL.warned) { NL.warned = true; console.warn("[NPC looks] somebody kept the cast's own look:", err); } return figureOrig(e, height); }
  };
  const removeOrig = pedRemove;
  window.pedRemove = function (p) { if (p && p.look && p.look.brollyMesh && p.look.brollyMesh.parent) p.look.brollyMesh.parent.remove(p.look.brollyMesh); const r = removeOrig.apply(this, arguments); NL.undress(p); return r; };
  // the sky changes and so does the street: umbrellas go up over a few seconds, not all at once, and come down when it stops
  let t = 0, wet = false; const tickOrig = pedsTick, CARRY = { walk: 1, idle: 1, run: 1 };
  window.pedsTick = function (dt) {
    const r = tickOrig.apply(this, arguments);
    t -= dt; if (t > 0) return r; t = 0.3;
    const cl = NL.climate(player.pos.x, player.pos.z), S = window.shigoto && shigoto.engine && shigoto.engine.weather, rain = NL.force && NL.force.weather ? cl.rain : S ? S.cur.rain : 0; wet = wet ? rain > 0.06 : rain > 0.12;
    const glare = cl.temp > 22 && cl.sun > 0.5 && cl.hour > 9 && cl.hour < 16.5;
    for (const p of peds.list) {
      const L = p.look; if (!L || !L.e) continue;
      const calm = !!(L.up ? HELD : CARRY)[p.clip] && p.state !== "flee" && p.state !== "yk", want = !calm ? null : wet ? L.brolly : glare ? L.parasol : null;
      if (!!want === !!L.up) { L.due = 0; continue; }
      if (!want && !calm) { NL.umbrella(p, null); continue; }        // hands up, a call, a fall: it is dropped at once
      if (!L.due) { L.due = clock + (p.t < 1 ? 0 : 0.5 + (L.seed % 97) / 97 * 7); if (p.t >= 1) continue; }
      if (clock >= L.due) { NL.umbrella(p, want); L.due = 0; }
    }
    return r;
  };
  console.log("[NPC looks] " + NL.version + ": " + Object.keys(STYLES).length + " ways to dress");
})();
