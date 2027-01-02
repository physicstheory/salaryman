// Eating and drinking (2027-01-02). Food is something Seiko holds and eats, not a number that changes.
//
//   * Anything edible from the bag (the wheel, or J) or bought "to eat now" goes into his right hand as a small model, and he eats it in
//     bites or drinks it in sips, one for each press (J, R2; held, he goes on). He can walk while he does it, and put it away half eaten, and each bite does its
//     share of the good (stress, health). Getting into a car, or anything else that needs his hands, finishes it. The arm is
//     phone-hand.js's: a third hold beside reading the phone and a call.
//   * vitals.food, the third bar under the map: how fed he is. It empties over about fifteen game hours. Well fed, his health slowly mends
//     and stress wears off him; hungry, stress builds. Every way of eating in the game already goes through eatRelief(), so a bowl of ramen at the
//     counter, sushi off the belt and Mum's cooking all fill it.
//
// API: eat.start(id), eat.quick(), eat.model(id), eat.handTo(person, id, secs). Off switch: ?eat=0. Console: shigoto.eat().
(function () {
  "use strict";
  if (/[?&]eat=0\b/.test(location.search) || typeof THREE === "undefined" || !window.ShopAAA) return;
  const T = THREE, E = window.eat = { version: "1.0.0", m: null, others: [], eaten: 0 };
  const M = (k, c, o) => ShopAAA.mat(k, c, o);

  // ---- street food joins the things he can carry (the stalls in yatai.js sell it) ----------------------------------------------------------
  [{ id: "yakitori", name: "Yakitori", stress: -0.09, health: 0.10, note: "Chicken on a skewer" },
   { id: "karaagecup", name: "Karaage cup", stress: -0.10, health: 0.08, note: "Fried chicken to go" },
   { id: "takoyaki", name: "Takoyaki, six", stress: -0.11, health: 0.09, note: "Too hot inside" },
   { id: "sweetpotato", name: "Sweet potato", stress: -0.07, health: 0.14, note: "Stone roasted" },
   { id: "taiyaki", name: "Taiyaki", stress: -0.10, health: 0.05, note: "Red bean fish" },
   { id: "dango", name: "Mitarashi dango", stress: -0.09, health: 0.05, note: "Three on a stick" }
  ].forEach(i => { if (!ITEM[i.id]) { i.cat = "food"; ITEMS.push(i); ITEM[i.id] = i; } });

  // how full each thing leaves him (of 1), how many bites, and the size that matters for the hand: r = how thick, top = the edge he bites or drinks from above its middle, hold = how far below its middle his hand is
  const FOOD = {
    onigiri: { fill: 0.22, n: 4, r: 0.022, top: 0.03 }, bento: { fill: 0.55, n: 5, r: 0.03, top: 0.02, hold: 0.02 }, sando: { fill: 0.28, n: 4, r: 0.022, top: 0.03 },
    chips: { fill: 0.10, n: 5, r: 0.03, top: 0.06, hold: 0.03 }, chocolate: { fill: 0.10, n: 4, r: 0.01, top: 0.04 }, ramen: { fill: 0.38, n: 5, r: 0.042, top: 0.055, hold: 0.0 },
    meatbun: { fill: 0.25, n: 4, r: 0.035, top: 0.02 }, yakitori: { fill: 0.22, n: 4, r: 0.008, top: 0.108, slide: 0.024 }, karaagecup: { fill: 0.3, n: 4, r: 0.035, top: 0.055, hold: 0.01 },
    takoyaki: { fill: 0.3, n: 6, r: 0.02, top: 0.03, hold: 0.02 }, sweetpotato: { fill: 0.35, n: 5, r: 0.026, top: 0.05 }, taiyaki: { fill: 0.22, n: 4, r: 0.018, top: 0.045 },
    dango: { fill: 0.18, n: 3, r: 0.008, top: 0.108, slide: 0.03 },
    coffee: { fill: 0.03, n: 3, r: 0.027, top: 0.052, drink: true, hold: 0 }, cola: { fill: 0.05, n: 3, r: 0.033, top: 0.061, drink: true, hold: 0 }, energy: { fill: 0.04, n: 3, r: 0.027, top: 0.067, drink: true, hold: 0 },
    tea: { fill: 0.03, n: 3, r: 0.032, top: 0.105, drink: true, hold: 0.02 }, water: { fill: 0.02, n: 3, r: 0.032, top: 0.105, drink: true, hold: 0.02 }
  };
  E.food = FOOD;

  // ---- the models, all of them in metres, held at their middle; x across, y up, z towards his face ------------------------------------------
  const P = (g, m, x, y, z, rx, ry, rz) => { const o = new T.Mesh(g, m); o.position.set(x || 0, y || 0, z || 0); o.rotation.set(rx || 0, ry || 0, rz || 0); return o; };
  const cyl = (a, b, h, s) => new T.CylinderGeometry(a, b, h, s || 22);
  function prism(w, h, d, r) {                                                   // a rounded triangle, as thick as d
    const s = new T.Shape(), A = [[-w / 2, -h / 2], [w / 2, -h / 2], [0, h / 2]];
    for (let i = 0; i < 3; i++) { const p = A[i], a = A[(i + 2) % 3], b = A[(i + 1) % 3], la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]);
      const s0 = [p[0] + (a[0] - p[0]) / la * r, p[1] + (a[1] - p[1]) / la * r], s1 = [p[0] + (b[0] - p[0]) / lb * r, p[1] + (b[1] - p[1]) / lb * r]; if (i) s.lineTo(s0[0], s0[1]); else s.moveTo(s0[0], s0[1]); s.quadraticCurveTo(p[0], p[1], s1[0], s1[1]); }
    const g = new T.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelThickness: 0.005, bevelSize: 0.004, bevelSegments: 3, curveSegments: 6 }); g.translate(0, 0, -d / 2); return g;
  }
  // a small printed label: a band of colour and a word
  const labels = {};
  function label(bg, ink, a, b) {
    const k = bg + a; if (labels[k]) return labels[k];
    const c = document.createElement("canvas"); c.width = 512; c.height = 256; const g = c.getContext("2d"); g.fillStyle = bg; g.fillRect(0, 0, 512, 256);
    g.fillStyle = ink; g.textAlign = "center"; g.textBaseline = "middle"; for (const x of [128, 384]) { g.font = "900 64px 'Konto Kanban', 'Konto Sans', Arial"; g.fillText(a, x, 104, 230); g.font = "700 30px 'Konto Sans', Arial"; g.fillText(b, x, 172, 230); }
    g.fillRect(0, 8, 512, 8); g.fillRect(0, 240, 512, 8);
    const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = 4; const base = M("plastic"); const m = base.clone(); m.map = t; m.color.set(0xffffff); m.userData.shopPBR = "plastic"; return (labels[k] = m);
  }
  const can = (r, h, bg, ink, a, b) => [P(cyl(r, r, h * 0.84, 28), label(bg, ink, a, b), 0, 0, 0, 0, -Math.PI / 2), P(cyl(r * 0.86, r, h * 0.08, 28), M("metal", "#d5d9de"), 0, h * 0.46), P(cyl(r, r * 0.86, h * 0.08, 28), M("metal", "#d5d9de"), 0, -h * 0.46), P(new T.TorusGeometry(r * 0.25, 0.0016, 6, 14), M("metal", "#eceff2"), 0, h * 0.505, r * 0.25, Math.PI / 2)];
  const bottle = (liquid, bg, a, b) => { const g = new T.LatheGeometry([[0, -0.1], [0.029, -0.1], [0.032, -0.094], [0.032, 0.03], [0.03, 0.05], [0.014, 0.078], [0.0125, 0.09]].map(p => new T.Vector2(p[0], p[1])), 28); return [P(g, M("plastic", liquid, { transparent: true, opacity: 0.82 })), P(cyl(0.0326, 0.0326, 0.052, 28), label(bg, "#ffffff", a, b), 0, -0.02, 0, 0, -Math.PI / 2), P(cyl(0.0142, 0.0142, 0.014, 20), M("plastic", "#f4f6f8"), 0, 0.097)]; };
  const stick = (h, y) => P(cyl(0.0014, 0.0017, h, 7), M("wood", "#d9bd8a"), 0, y || 0);
  const ball = (r, m, x, y, z, sy) => { const o = P(new T.SphereGeometry(r, 18, 13), m, x, y, z); o.scale.y = sy || 1; return o; };
  // each returns { fixed: [what stays], bites: [what goes, one per bite] } or { fixed, body: [what shrinks] }
  const MAKE = {
    onigiri: () => ({ body: [P(prism(0.078, 0.07, 0.024, 0.016), M("paint", "#fbf7ec")), P(new T.BoxGeometry(0.036, 0.034, 0.037), M("paint", "#1b261f"), 0, -0.0215)] }),
    sando: () => ({ body: [P(prism(0.09, 0.07, 0.008, 0.004), M("paint", "#f7e9c4"), 0, 0, 0.014), P(prism(0.086, 0.066, 0.006, 0.004), M("plaster", "#f4cb45")), P(prism(0.09, 0.07, 0.008, 0.004), M("paint", "#f7e9c4"), 0, 0, -0.014)], fixed: [P(new T.BoxGeometry(0.08, 0.02, 0.046), M("card", "#e9f0ea"), 0, -0.036)] }),
    meatbun: () => { const b = ball(0.046, M("paint", "#fbf3e2"), 0, 0.006, 0, 0.78), pl = []; for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283; pl.push(P(cyl(0.003, 0.0045, 0.02, 6), M("paint", "#f1e5cb"), Math.cos(a) * 0.014, 0.039, Math.sin(a) * 0.014, 0.9 * Math.sin(a), 0, -0.9 * Math.cos(a))); } return { body: [b].concat(pl), fixed: [P(cyl(0.042, 0.036, 0.012, 24), M("card", "#f2ead8"), 0, -0.032)] }; },
    bento: () => { const top = [], r = M("paint", "#fbf7ec"); top.push(P(new T.BoxGeometry(0.07, 0.016, 0.03), r, -0.036, 0.008, 0.02), P(new T.BoxGeometry(0.07, 0.016, 0.03), r, -0.036, 0.008, -0.02)); for (let i = 0; i < 3; i++) top.push(P(new T.BoxGeometry(0.018, 0.018, 0.06), M("plaster", "#c98335"), 0.014 + i * 0.022, 0.009, 0.004)); top.push(ball(0.008, M("plaster", "#c8322e"), -0.036, 0.018, 0)); return { bites: top, fixed: [P(new T.BoxGeometry(0.165, 0.022, 0.105), M("plastic", "#1f1d20"), 0, -0.008), P(new T.BoxGeometry(0.155, 0.003, 0.095), M("plastic", "#a8281f"), 0, 0.0035)] }; },
    ramen: () => ({ fixed: [P(cyl(0.046, 0.035, 0.1, 28), label("#c8372d", "#fff3d9", "KONTO MEN", "三分 · three minutes"), 0, 0, 0, 0, -Math.PI / 2), P(cyl(0.0475, 0.0475, 0.005, 28), M("card", "#f4efe2"), 0, 0.05), P(cyl(0.041, 0.041, 0.004, 24), M("plaster", "#d99a4e"), 0, 0.0515), P(cyl(0.0017, 0.0024, 0.2, 7), M("wood", "#d9bd8a"), 0.018, 0.085, 0.006, 0.25, 0, -0.35), P(cyl(0.0017, 0.0024, 0.2, 7), M("wood", "#d9bd8a"), 0.012, 0.085, 0.002, 0.25, 0, -0.28)] }),
    chips: () => ({ fixed: [(() => { const g = new T.SphereGeometry(0.06, 20, 14); g.scale(0.95, 1.35, 0.42); return P(g, label("#e8a71c", "#7a1c12", "POTE CHI", "usushio")); })(), P(new T.BoxGeometry(0.1, 0.012, 0.004), M("metal", "#d8b24a"), 0, 0.078), P(new T.BoxGeometry(0.1, 0.012, 0.004), M("metal", "#d8b24a"), 0, -0.078)] }),
    chocolate: () => { const b = []; for (let i = 0; i < 4; i++) b.unshift(P(new T.BoxGeometry(0.046, 0.017, 0.009), M("plaster", "#5a301c"), 0, -0.006 + i * 0.0185)); return { bites: b, fixed: [P(new T.BoxGeometry(0.05, 0.062, 0.012), label("#8e1f2c", "#f3dcaa", "MILK", "chocolate"), 0, -0.045)] }; },
    yakitori: () => { const b = []; for (let i = 0; i < 4; i++) { const k = i === 1 || i === 3 ? P(cyl(0.008, 0.008, 0.018, 12), M("plaster", "#8fae52"), 0, 0.105 - i * 0.024, 0, 0, 0, Math.PI / 2) : P(new T.DodecahedronGeometry(0.0155, 1), M("plaster", "#a85c22"), 0, 0.105 - i * 0.024); b.push(k); } return { bites: b, fixed: [stick(0.21, 0.03)], stick: [0.024, 0.118] }; },
    dango: () => ({ bites: [0, 1, 2].map(i => ball(0.0155, M("plastic", ["#c9852f", "#d08d36", "#c27d29"][i]), 0, 0.108 - i * 0.03, 0, 0.95)), fixed: [stick(0.2, 0.03)], stick: [0.03, 0.122] }),
    takoyaki: () => { const b = []; for (let i = 0; i < 6; i++) { const g = new T.Group(); g.add(ball(0.0165, M("plaster", "#bf7a33")), P(cyl(0.011, 0.013, 0.004, 12), M("plastic", "#56250f"), 0, 0.0145)); g.position.set((i % 3 - 1) * 0.034, 0.014, i < 3 ? -0.017 : 0.017); b.push(g); } return { bites: b, fixed: [P(new T.BoxGeometry(0.116, 0.005, 0.078), M("wood", "#e2c48f"), 0, -0.004), P(new T.BoxGeometry(0.116, 0.02, 0.004), M("wood", "#e2c48f"), 0, 0.004, 0.038, 0.35), P(new T.BoxGeometry(0.116, 0.02, 0.004), M("wood", "#e2c48f"), 0, 0.004, -0.038, -0.35)] }; },
    karaagecup: () => { const b = []; for (let i = 0; i < 4; i++) { const o = P(new T.IcosahedronGeometry(0.0205, 1), M("plaster", i % 2 ? "#b8702a" : "#c98335"), (i % 2 - 0.5) * 0.036, 0.048 + (i > 1 ? 0.01 : 0), (i > 1 ? 1 : -1) * 0.015, i, i * 2); o.scale.y = 0.8; b.push(o); } return { bites: b, fixed: [P(cyl(0.041, 0.03, 0.08, 26), label("#f6efe0", "#c8372d", "KARAAGE", "揚げたて"), 0, 0, 0, 0, -Math.PI / 2), P(cyl(0.037, 0.037, 0.004, 22), M("plaster", "#a8642a"), 0, 0.033)] }; },
    sweetpotato: () => { const g = new T.SphereGeometry(0.029, 20, 14); g.scale(1, 2.3, 0.95); const i = new T.SphereGeometry(0.0262, 16, 8, 0, 6.3, 0, 0.85); i.scale(1, 2.45, 0.95); return { body: [P(g, M("plaster", "#7c2f43")), P(i, M("plaster", "#f2b53c"))], fixed: [P(cyl(0.036, 0.03, 0.07, 18), M("card", "#d9c7a0"), 0, -0.036)] }; },
    taiyaki: () => {
      // a fish, head up, tail in its paper: an outline pressed out with a round edge, then the iron's marks on both faces
      const m = M("plaster", "#d48a3a"), d = M("plaster", "#8a4a16"), sh = new T.Shape(); sh.moveTo(-0.01, 0.062); sh.quadraticCurveTo(0.004, 0.066, 0.014, 0.056); sh.bezierCurveTo(0.036, 0.04, 0.036, 0.004, 0.012, -0.03); sh.lineTo(0.026, -0.056); sh.quadraticCurveTo(0.002, -0.046, -0.022, -0.056); sh.lineTo(-0.008, -0.03); sh.bezierCurveTo(-0.022, -0.016, -0.03, 0.004, -0.029, 0.016); sh.lineTo(-0.04, 0.012); sh.quadraticCurveTo(-0.039, 0.03, -0.026, 0.036); sh.quadraticCurveTo(-0.02, 0.052, -0.01, 0.062);
      const g = new T.ExtrudeGeometry(sh, { depth: 0.01, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.005, bevelSegments: 5, curveSegments: 10 }); g.translate(0, 0, -0.005); const b = [P(g, m)];
      for (const z of [-0.0135, 0.0135]) { b.push(ball(0.0032, d, 0.008, 0.045, z), P(new T.TorusGeometry(0.02, 0.0011, 5, 12, 2.2), d, 0.001, 0.014, z, 0, 0, 0.5)); for (const q of [[-0.008, 0.016], [0.008, 0.016], [0, 0.005], [-0.012, 0.005], [0.012, 0.005], [-0.006, -0.006], [0.007, -0.006]]) b.push(P(new T.TorusGeometry(0.0062, 0.0009, 5, 8, Math.PI), d, q[0], q[1], z, 0, 0, Math.PI)); }
      return { body: b, fixed: [P(new T.BoxGeometry(0.064, 0.046, 0.032), M("paint", "#f5eee0"), 0, -0.042)] };
    },
    coffee: () => ({ fixed: can(0.0265, 0.104, "#4a2a18", "#f2e2bf", "MORNING", "black coffee") }), cola: () => ({ fixed: can(0.033, 0.122, "#c4161c", "#ffffff", "COLA", "ice cold") }), energy: () => ({ fixed: can(0.0265, 0.134, "#1f4fd6", "#ffe14d", "GANBARE", "energy") }),
    tea: () => ({ fixed: bottle("#b06a25", "#2f8f55", "MUGICHA", "barley tea") }), water: () => ({ fixed: bottle("#cfe8f5", "#2c8fe0", "MIZU", "mineral water") })
  };
  E.model = function (id) {
    const k = MAKE[id] ? id : (ITEM[id] && ITEM[id].cat === "drink" ? "water" : "onigiri"), d = MAKE[k](), g = new T.Group(); g.name = "food-" + id;
    (d.fixed || []).forEach(o => g.add(o)); (d.bites || []).forEach(o => g.add(o));
    let body = null; if (d.body) { body = new T.Group(); d.body.forEach(o => g.add(o)); g.updateMatrixWorld(true); const b = new T.Box3(); d.body.forEach(o => b.expandByObject(o)); body.position.y = b.min.y; d.body.forEach(o => { o.position.y -= b.min.y; body.add(o); }); g.add(body); }
    g.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; o.frustumCulled = false; } });
    // how it looks after k of n bites
    g.userData.eaten = (k, n) => { if (d.stick) { const o = d.fixed[0], h = o.geometry.parameters.height, lo = 0.03 - h / 2, top = d.stick[1] - Math.min(k, n - 1) * d.stick[0]; o.scale.y = (top - lo) / h; o.position.y = (top + lo) / 2; }   // his mouth slides down it
       if (body) { const s = Math.max(0.001, 1 - k / n); body.scale.set(0.82 + 0.18 * s, 0.14 + 0.86 * s, 1); body.visible = k < n; } (d.bites || []).forEach((o, i) => { o.visible = i >= Math.round(k / n * d.bites.length); }); };
    return g;
  };
  const drop = g => { if (!g) return; if (g.parent) g.parent.remove(g); g.traverse(o => { if (o.isMesh) o.geometry.dispose(); }); };

  // ---- hunger -----------------------------------------------------------------------------------------------------------------------------
  vitals.food = 0.75;
  const c01 = v => Math.max(0, Math.min(1, v));
  E.fill = d => { vitals.food = c01(vitals.food + d); if (vitals.food > 0.35) E.warned = false; };
  let mute = false;                                                                 // a meal in hand fills him a bite at a time
  const relief = window.eatRelief;
  window.eatRelief = function (id, rel) { if (!mute && rel < 0) E.fill(FOOD[id] ? FOOD[id].fill : Math.min(0.7, /tea|cola|beer|coffee/.test(id || "") ? 0.04 : -rel * 4.6)); return relief.apply(this, arguments); };
  const homeEat = window.homeEatNow; if (typeof homeEat === "function") window.homeEatNow = function () { E.fill(0.8); return homeEat.apply(this, arguments); };
  let minWas = null;
  const vit = window.updateVitals;
  window.updateVitals = function (dt) {
    const r = vit.apply(this, arguments); if (!player.placed) return r;
    const now = clock * TIME.rate; if (minWas !== null) { const d = now - minWas; if (d > 0) vitals.food = c01(vitals.food - Math.min(0.5, d / 900)); } minWas = now;
    if (typeof story === "object" && story.m === 1 && !(story.flags && story.flags.hired)) vitals.food = Math.max(0.4, vitals.food);      // not on his first morning
    if (vitals.food > 0.6) { if (vitals.health < 1) vitals.health = c01(vitals.health + dt * 0.0016); if (vitals.stress > 0.1) stressAddRaw(-dt * 0.0004); }
    else if (vitals.food < 0.2) { stressAddRaw(dt * (vitals.food < 0.05 ? 0.0012 : 0.0006));
      if (!E.warned) { E.warned = true; notify("Health", vitals.food < 0.05 ? "You're starving" : "You're hungry", hasFood() ? "Press J to eat what you have on you." : "Stress builds while you're hungry. Find a food stall, a konbini or a bowl of ramen.", 7); if (window.talk && talk.say && player.mode === "walk" && !drive.car) try { say("Seiko: “I really should eat something.”", 2.6); } catch (e) { /* quiet */ } } }
    return r;
  };
  const dv = window.drawVitals;
  window.drawVitals = function () { const r = dv.apply(this, arguments), b = document.getElementById("rbFood"); if (b) { const w = Math.round(vitals.food * 1000) / 10 + "%"; if (b.firstChild.style.width !== w) b.firstChild.style.width = w; b.classList.toggle("low", vitals.food < 0.2); } return r; };

  // ---- a meal ---------------------------------------------------------------------------------------------------------------------------------
  const H = () => window.phoneHand;
  const hands = () => !!(H() && player.obj && player.usingGlb && player.mode === "walk" && !drive.car && !drive.train && !flight.active && !chute.active && !cut.active && !(window.ragdoll && ragdoll.active));
  // something else has the screen or his hands for a moment: the meal waits
  const waits = () => !!(paused || phone.open || interior.card || shops.inside || wheel.open || (window.career && career.menuState && career.menuState.on) || player.forceClip || player.jump > 0 || (typeof gunArmed === "function" && gunArmed()));
  E.start = function (id) {
    const it = ITEM[id]; if (!it || !(it.cat === "food" || it.cat === "drink") || E.m || !hands()) return false;
    const f = FOOD[id] || { fill: 0.2, n: 4, r: 0.025, top: 0.03, drink: it.cat === "drink" };
    let s = it.stress || 0; mute = true; try { s = eatRelief(id, s); } finally { mute = false; }
    const mesh = E.model(id); E.m = { id: id, it: it, f: f, n: f.n, k: 0, t: -0.5, stress: s, health: it.health || 0, ask: true, mesh: mesh, hand: { mesh: mesh, bite: 0, drink: !!f.drink, radius: f.r, reach: f.top, hold: f.hold === undefined ? 0.045 : f.hold } };
    if (part[id]) { const m = E.m; m.k = part[id]; delete part[id]; mesh.userData.eaten(m.k, m.n); m.hand.slide = m.k * (f.slide || 0); m.hand.reach = f.top - m.hand.slide; }
    H().meal = E.m.hand; return true;
  };
  // The first bite follows from choosing it; each one after that is asked for (J, R2), or comes by itself on a touch screen.
  E.bite = () => { const m = E.m; if (m) { if (m.t > 0.001) m.next = true; else m.ask = true; } };
  // back in the bag, and the next time it is as far gone as he left it
  E.away = function () {
    const m = E.m; if (!m) return; if (m.k >= m.n) { end(); return; } E.m = null; if (H()) H().meal = null; rest(); if (m.k) part[m.id] = m.k; bagAdd(m.id, 1); gone(m);
  };
  const part = E.part = {}, gone = m => setTimeout(() => { if (!(H() && H().held === m.mesh)) drop(m.mesh); else m.mesh.visible = false; }, 400), auto = () => document.body.classList.contains("touch");
  // what in the bag suits him best just now
  E.best = function () {
    const want = 1 - vitals.food, f = k => (FOOD[k] || { fill: 0.2 }).fill; return { food: carried("food").sort((a, b) => Math.abs(f(a) - want) - Math.abs(f(b) - want))[0], drink: carried("drink")[0] };
  };
  function bite(m) { m.k++; const q = 1 / m.n; vitals.stress = c01(vitals.stress + m.stress * q); vitals.health = c01(vitals.health + m.health * q); E.fill(m.f.fill * q); m.mesh.userData.eaten(m.k, m.n); m.hand.slide = m.k * (m.f.slide || 0); noise(m); }
  function end(quiet) {
    const m = E.m; if (!m) return; while (m.k < m.n) bite(m); E.m = null; E.eaten++; if (H()) H().meal = null;
    gone(m);
    if (!quiet) { const good = vitals.food > 0.9 && !m.f.drink; say((m.f.drink ? "Drank the " : "Ate the ") + m.it.name.toLowerCase() + "." + (good ? " You're full." : ""), 2.6); }
  }
  E.stop = end;
  // one mouthful: lift, bite, lower, chew. Times in seconds
  const CYC = { food: [0.42, 0.28, 0.4, 1.0], drink: [0.5, 1.0, 0.45, 0.6] };
  function tick(dt) {
    for (let i = 0; i < E.others.length; i++) { const o = E.others[i]; o.t -= dt; if (o.t <= 0 || !o.p.hand || !o.p.holder.parent) { drop(o.g); o.bag.forEach(b => { b.visible = true; }); E.others.splice(i--, 1); continue; } (o.p.hand.children.find(c => c.isBone && /Finger2/.test(c.name)) || o.p.hand).getWorldPosition(o.g.position); o.g.position.y += 0.02; o.g.rotation.y = o.p.holder.rotation.y; }
    const m = E.m; if (!m) return;
    if (!hands()) { end(true); return; }
    if (typeof gunArmed === "function" && gunArmed()) { E.away(); return; }
    if (E.more > 0) { E.more -= dt; m.ask = true; }
    if (waits()) { m.hand.bite = Math.max(0, m.hand.bite - dt * 4); return; }
    if (Math.abs(player.speed) > WALK_SPEED * 1.9) { m.hand.bite = Math.max(0, m.hand.bite - dt * 4); if (m.t > 0) m.t = 0; return; }      // running: it stays down
    const C = CYC[m.f.drink ? "drink" : "food"], w = m.t; if (m.t >= 0 && m.t < 0.001 && !m.ask && !auto()) { rest(); return; } m.t += dt; const t = m.t;
    if (t < 0) return;
    if (t < C[0]) m.hand.bite = t / C[0]; else if (t < C[0] + C[1]) { m.hand.bite = 1; if (w < C[0] + C[1] * 0.5 && t >= C[0] + C[1] * 0.5) bite(m); }
    else if (t < C[0] + C[1] + C[2]) { if (w < C[0]) bite(m); m.hand.bite = 1 - (t - C[0] - C[1]) / C[2]; }
    else { m.hand.bite = 0; m.hand.reach = m.f.top - (m.hand.slide || 0); if (m.k >= m.n) { rest(); end(); return; } if (t > C[0] + C[1] + C[2] + C[3]) { m.t = 0; m.ask = !!m.next; m.next = false; } }
    chew(m, t, C);
  }
  let jaw = false;
  function chew(m, t, C) {
    const V = window.cutVoice; if (!V || !V.rig || (window.VO && VO.cur)) return;
    const a = C[0] + C[1] * 0.5, open = t > C[0] * 0.55 && t < a ? 1 : 0, ch = !m.f.drink && t > a ? Math.max(0, Math.sin((t - a) * 13)) * 0.3 : 0;
    try { if (V.rig(player.obj, player.obj)) { jaw = true; V.pose(player.obj, [open ? (m.f.drink ? 0.15 : 0.7) : ch, 0, open && m.f.drink ? 0.7 : 0.1, 0, 0], 0); } } catch (e) { /* no face */ }
  }
  function rest() { if (jaw) { jaw = false; try { cutVoice.rest(player.obj); } catch (e) { /* no face */ } } }
  function noise(m) {
    const c = typeof sound === "object" && sound.ctx; if (!c || !sound.master) return;
    try {
      const t = c.currentTime, crisp = /chips|karaage|taiyaki/.test(m.id), n = m.f.drink ? 1 : 3;
      for (let i = 0; i < n; i++) {
        const d = m.f.drink ? 0.55 : 0.07, b = c.createBuffer(1, Math.ceil(c.sampleRate * d), c.sampleRate), a = b.getChannelData(0); for (let j = 0; j < a.length; j++) a[j] = (Math.random() * 2 - 1) * Math.pow(1 - j / a.length, m.f.drink ? 0.6 : 2);
        const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = b; f.type = "bandpass"; f.frequency.value = m.f.drink ? 520 : crisp ? 3200 : 1100; f.Q.value = m.f.drink ? 3 : 0.9; g.gain.value = m.f.drink ? 0.05 : crisp ? 0.10 : 0.045;
        s.connect(f); f.connect(g); g.connect(sound.master); s.start(t + i * 0.2);
      }
    } catch (e) { /* quiet */ }
  }
  // the bag's own way of eating: into his hand when he has one free, otherwise at once as before
  const consume = window.consumeItem;
  window.consumeItem = function (id) {
    const it = ITEM[id];
    if (it && (it.cat === "food" || it.cat === "drink") && bag.counts[id]) {
      if (E.m && hands()) { say("Finish what's in your hand first.", 2); return false; }
      if (E.start(id)) { bagTake(id); return true; }
    }
    return consume.apply(this, arguments);
  };
  const tickWas = window.tick;
  window.tick = function (dt) { if (!paused && !(typeof title === "object" && title.on)) try { tick(Math.min(0.1, dt || 0)); } catch (e) { if (!E.err) { E.err = String(e && e.stack || e); console.warn("[eat]", e); } } return tickWas.apply(this, arguments); };
  // somebody else has been given something to eat (talk.js)
  E.handTo = function (p, id, secs) { if (!p.hand) return; const g = E.model(id), bag = p.hand.children.filter(c => c.isMesh && c.visible); bag.forEach(b => { b.visible = false; }); scene.add(g); E.others.push({ p: p, g: g, t: secs || 6, bag: bag }); };   // the bag in that hand is put away meanwhile

  // ---- J: eat what you are carrying ---------------------------------------------------------------------------------------------------------
  const carried = cat => Object.keys(bag.counts).filter(k => bag.counts[k] > 0 && ITEM[k] && ITEM[k].cat === cat);
  const hasFood = () => carried("food").length > 0;
  E.quick = function () {
    if (E.m) { E.bite(); return true; } const want = 1 - vitals.food, food = carried("food"), drink = carried("drink");
    if (!food.length && !drink.length) { say("Nothing to eat on you. Try a food stall, a konbini or a vending machine.", 3.5); return false; }
    const b = E.best(); return consumeItem(b.food && (want > 0.15 || !b.drink) ? b.food : b.drink);
  };
  window.addEventListener("keydown", e => { if (e.code !== "KeyJ" || e.repeat || e.ctrlKey || e.metaKey || /^(INPUT|TEXTAREA|SELECT)$/.test((e.target || {}).tagName) || title.on || !player.placed || !hands() || waits()) return; E.quick(); });

  // ---- the wheel's pictures of the new food ------------------------------------------------------------------------------------------------------
  const icon = window.wheelIcon;
  window.wheelIcon = function (g, e, cx, cy, r) {
    const id = e && e.kind === "item" && e.id; if (!/^(yakitori|karaagecup|takoyaki|sweetpotato|taiyaki|dango)$/.test(id || "")) return icon.apply(this, arguments);
    const u = r / 50, el = (x, y, a, b, c, q) => { g.fillStyle = c; g.beginPath(); g.ellipse(x * u, y * u, a * u, b * u, q || 0, 0, 7); g.fill(); }, line = (x, y, X, Y, w, c) => { g.strokeStyle = c; g.lineWidth = w * u; g.beginPath(); g.moveTo(x * u, y * u); g.lineTo(X * u, Y * u); g.stroke(); };
    g.save(); g.translate(cx, cy); g.lineCap = "round";
    if (id === "yakitori" || id === "dango") { line(-26, 34, 24, -36, 4, "#d9bd8a"); (id === "dango" ? [["#d08d36", 0], ["#c27d29", 1], ["#d08d36", 2]] : [["#a85c22", 0], ["#8fae52", 1], ["#a85c22", 2], ["#8fae52", 3]]).forEach(([c, i]) => el(18 - i * (id === "dango" ? 15 : 11), -28 + i * (id === "dango" ? 21 : 15), 12, id === "dango" ? 12 : 9, c, 0.6)); }
    else if (id === "takoyaki") { for (let i = 0; i < 6; i++) { const x = (i % 3 - 1) * 23, y = i < 3 ? -10 : 10; el(x, y, 12, 11, "#bf7a33"); el(x, y - 5, 8, 4, "#56250f"); } line(-38, 24, 38, 24, 7, "#e2c48f"); }
    else if (id === "karaagecup") { [[-12, -18], [12, -20], [0, -28]].forEach(p => el(p[0], p[1], 14, 12, "#c98335")); g.fillStyle = "#f6efe0"; g.beginPath(); g.moveTo(-26 * u, -12 * u); g.lineTo(26 * u, -12 * u); g.lineTo(18 * u, 38 * u); g.lineTo(-18 * u, 38 * u); g.fill(); line(-21, 10, 21, 10, 8, "#c8372d"); }
    else if (id === "sweetpotato") { el(0, 0, 19, 40, "#7c2f43", 0.7); el(17, -21, 15, 11, "#f2b53c", 0.7); }
    else { el(-4, 0, 30, 20, "#c27a30"); g.beginPath(); g.moveTo(20 * u, 0); g.lineTo(42 * u, -18 * u); g.lineTo(42 * u, 18 * u); g.fill(); el(-20, -5, 4, 4, "#6b3a12"); line(-4, -10, -4, 10, 2.5, "#9a5a1c"); line(7, -9, 7, 9, 2.5, "#9a5a1c"); }
    g.restore();
  };

  // ---- saving ----------------------------------------------------------------------------------------------------------------------------------------
  const snap = window.snapshotSave, app = window.applySave, ng = window.newGameBackup;
  window.snapshotSave = function () { const s = snap.apply(this, arguments); if (s && s.vitals) { s.vitals.food = vitals.food; if (E.m) { s.bag.counts = Object.assign({}, s.bag.counts); if (!E.m.k) s.bag.counts[E.m.id] = (s.bag.counts[E.m.id] || 0) + 1; } } return s; };
  window.applySave = function (s) { if (s && s.vitals && s.vitals.food === undefined) vitals.food = 0.75; if (E.m) { const m = E.m; E.m = null; if (H()) H().meal = null; drop(m.mesh); } const r = app.apply(this, arguments); minWas = null; return r; };
  if (typeof ng === "function") window.newGameBackup = function () { vitals.food = 0.75; minWas = null; return ng.apply(this, arguments); };
  window.shigoto = window.shigoto || {};
  window.shigoto.eat = () => ({ food: +vitals.food.toFixed(2), eating: E.m && E.m.id + " " + E.m.k + "/" + E.m.n, eaten: E.eaten, stalls: window.yatai ? yatai.list.length : 0, error: E.err || null });
  console.log("[eat] " + E.version + ": " + Object.keys(FOOD).length + " things to eat and drink");
})();
