// ---- Station city: the stations as Tokyo builds them, a mall you catch trains in (2027-01-01) ---------------------------------------------
// Duncan: "the train stations should feel like large malls that have platforms as well in there and that should check out with real train
// station interiors like tokyo".
//
// What was looked at: Tokyo Station (the domed Marunouchi halls, the red brick, Gransta's food halls inside the gates, the bell everyone
// meets at), Ueno (platforms in a comb, on the level with the gates), Shinjuku's south concourse (screens wrapped round the columns, line
// colours doing the work of signs) and Takanawa Gateway (the folded white roof on cedar). All of it drawn from scratch, in our own names.
//
//   CENTRAL   1F  the domed hall with the golden bell, a food hall of glass counters, two arcades of open shops, the souvenir fair
//             2F  galleries round the dome, the gates under the departure boards, more shops inside the gates, and straight on, on the
//                 same floor, the train hall: eight tracks, five platforms, trains that come and go
//             3F  restaurant street in timber and lanterns, and a terrace that looks down the length of the train hall
//   CITY      every other city station: a two-floor arcade, gates, and a through platform indoors behind them. Ceiling, walls and colours
//             differ from station to station. Mizuho keeps its small wooden station.
//   TRAINS    the Foundry trains. Doors open when one stands at the platform: F gets on and the journey starts (seamless.ride). Getting
//             off at a station with a hall of its own puts you on the platform inside it.
//   PEOPLE    commuters who come in from the street, go through the gates, wait and get on; arrivals who go the other way; shoppers,
//             people eating, staff. They find their way round the shops and up the escalators.
// Off: ?stationcity=0 (the stations before this). Console: StationCity.report(), StationCity.audit(room).
(function () {
  "use strict";
  const SM = window.StationMall, SR = window.ShopRooms, SL = window.ShopLife, T = window.THREE;
  if (/[?&]stationcity=0\b/.test(location.search) || !T || !SM || !SM.kit || !SR || !SR.Frame || !SL || !SL.front) return;
  const K = SM.kit, PI = Math.PI, TAU = PI * 2, mix = SR.mix, rng = SR.rng, dark = SR.isDark, hex = c => typeof c === "number" ? c : new T.Color(c).getHex();
  const M = window.StationCity = { version: "1.0.0", errors: [], built: {} };
  const tier = () => (typeof gfx === "object" && gfx && gfx.tier) || "high", lean = K.lean;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const HEAD = "'Konto Kanban',sans-serif", BODY = "'Konto Sans','Noto Sans JP',sans-serif";

  // ---- materials ---------------------------------------------------------------------------------------------------------------------------
  const mats = {};
  function mat(k) {
    if (mats[k]) return mats[k];
    if (k === "lum" || k === "paper" || k === "backlit") {        // things that glow in their own colour (the vertex colour): light ceilings, lanterns
      if (k !== "lum") return (mats[k] = mat("lum"));
      const m = SR.mat("warmled").clone(); m.emissive = new T.Color(1, 1, 1); m.emissiveIntensity = 0.62; m.userData = { shDry: true, pbrDone: true };
      m.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n#ifdef USE_COLOR\n totalEmissiveRadiance *= vColor.rgb;\n#endif"); };
      m.customProgramCacheKey = () => "stationcity-lum"; return (mats[k] = m);
    }
    if (k === "goodsglow") { const m = SR.mat("goodslit").clone(); m.emissiveIntensity = 0.85; m.userData = { shDry: true, pbrDone: true }; return (mats[k] = m); }
    if (k === "pane") return (mats[k] = SL.streetMat("pane"));
    return SR.mat(k);
  }

  // ---- shapes ------------------------------------------------------------------------------------------------------------------------------
  const CY = new T.CylinderGeometry(1, 1, 1, lean() ? 10 : 20, 1), BALL = new T.SphereGeometry(1, lean() ? 6 : 8, lean() ? 4 : 5), LAMP = new T.SphereGeometry(1, lean() ? 9 : 16, lean() ? 6 : 10);
  const rod = (B, k, r, h, x, y, z, o) => B.geo(k, CY, x, y, z, Object.assign({}, o, { sc: [r, h, (o && o.r2) || r] }));
  const ball = (B, k, x, y, z, a, b, c, col) => B.geo(k, k === "lum" ? LAMP : BALL, x, y, z, { sc: [a, b, c], c: col });
  const bar = (B, k, a, b, w, h, c) => {                         // a straight beam from a to b
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], L = Math.hypot(dx, dy, dz), flat = Math.hypot(dx, dz);
    B.push((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, Math.atan2(dx, dz)); B.box(k, w, h, L, 0, 0, 0, { rx: -Math.atan2(dy, flat), c }); B.pop();
  };
  // a lit floor or ceiling: a grid of points, so light and shade can run across it instead of stopping at a slab's edge
  function sheet(B, k, x0, x1, z0, z1, y, o) {
    o = o || {}; const b = B.bucket(k), st = o.step || 2, nx = Math.max(1, Math.round((x1 - x0) / st)), nz = Math.max(1, Math.round((z1 - z0) / st)), at = b.p.length / 3, X = B.top(), v = new T.Vector3(), c = new T.Color(), tint = new T.Color(o.c === undefined ? 0xffffff : o.c), up = o.down ? -1 : 1;
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
      const x = x0 + (x1 - x0) * i / nx, z = z0 + (z1 - z0) * j / nz; v.set(x, y, z).applyMatrix4(X); b.p.push(v.x, v.y, v.z); b.n.push(0, up, 0); b.u.push(x, -z * up);
      const l = o.light ? o.light(x, z) : 1; c.copy(tint).multiplyScalar(l); b.c.push(c.r, c.g, c.b);
    }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const p = at + j * (nx + 1) + i, q = p + nx + 1; if (up > 0) b.i.push(p, q, q + 1, p, q + 1, p + 1); else b.i.push(p, q + 1, q, p, p + 1, q + 1); }
  }
  function sheets(B, k, x0, x1, z0, z1, y, holes, o) {           // the same with holes cut in it
    const xs = [x0, x1], zs = [z0, z1]; holes.forEach(h => { xs.push(h.x0, h.x1); zs.push(h.z0, h.z1); });
    const S = (l, a, b) => [...new Set(l)].filter(v => v >= a && v <= b).sort((p, q) => p - q), X = S(xs, x0, x1), Z = S(zs, z0, z1);
    for (let i = 0; i + 1 < X.length; i++) for (let j = 0; j + 1 < Z.length; j++) { const cx = (X[i] + X[i + 1]) / 2, cz = (Z[j] + Z[j + 1]) / 2; if (!holes.some(h => cx > h.x0 && cx < h.x1 && cz > h.z0 && cz < h.z1)) sheet(B, k, X[i], X[i + 1], Z[j], Z[j + 1], y, o); }
  }
  // a wall with arches through it, w x h, its foot at y, facing +z in the current frame: openings [{ x, w, s (height of the springing) }]
  const archGeo = new Map();
  function arches(B, k, w, h, t, list, x, y, z, o) {
    const key = [w, h, t, JSON.stringify(list)].join("|"); let g = archGeo.get(key);
    if (!g) {
      const s = new T.Shape(); s.moveTo(-w / 2, 0);
      list.slice().sort((a, b) => a.x - b.x).forEach(a => { const r = a.w / 2; if (a.y) { const p = new T.Path(); p.moveTo(a.x - r, a.y); p.lineTo(a.x - r, a.s); p.absarc(a.x, a.s, r, PI, 0, true); p.lineTo(a.x + r, a.y); p.lineTo(a.x - r, a.y); s.holes.push(p); return; } s.lineTo(a.x - r, 0); s.lineTo(a.x - r, a.s); s.absarc(a.x, a.s, r, PI, 0, true); s.lineTo(a.x + r, 0); });
      s.lineTo(w / 2, 0); s.lineTo(w / 2, h); s.lineTo(-w / 2, h); s.lineTo(-w / 2, 0);
      g = new T.ExtrudeGeometry(s, { depth: t, bevelEnabled: false, curveSegments: 9 }); g.translate(0, 0, -t / 2); archGeo.set(key, g);
    }
    B.geo(k, g, x, y, z, o);
    // the moulding round each arch
    list.forEach(a => { const r = a.w / 2 + 0.09, n = 9; for (let i = 0; i < n; i++) { const p = PI * i / n, q = PI * (i + 1) / n, c = (p + q) / 2; for (const f of [-1, 1]) B.box("limestone", r * PI / n + 0.03, 0.16, 0.07, x + Math.cos(c) * r * Math.cos((o && o.ry) || 0) + Math.sin((o && o.ry) || 0) * f * t / 2, y + a.s + Math.sin(c) * r, z - Math.cos(c) * r * Math.sin((o && o.ry) || 0) + Math.cos((o && o.ry) || 0) * f * t / 2, { ry: (o && o.ry) || 0, rz: c + PI / 2, c: 0xfbf6ea }); } });
  }

  // ---- print: signs, screens, boards -----------------------------------------------------------------------------------------------------------
  // (the station's own signs and screens are kept on a sheet apart from the shops', so that neither crowds the other out)
  let SIGNS = null; const P = (key, w, h, draw) => { const f = () => SR.print("sc|" + key, Math.round(w), Math.round(h), draw); return SIGNS && key.slice(0, 5) !== "shop|" ? SR.scope(SIGNS, f) : f(); };
  function shopSign(name, jp, bg, ink, mood, w, h) {
    const W = clamp(Math.round(w * 58), 90, 420), H = Math.round(W * h / w);
    return SM.signed(P(["shop", name, bg, W, H].join("|"), W, H, (g, a, b) => {
      const SF = window.SignFonts, st = SF && SF.style("sc|" + name, { text: name, mood: mood || "shop", stable: true }); if (st && SF.panel) SF.panel(g, 0, 0, a, b, st, bg, ink); else { g.fillStyle = bg; g.fillRect(0, 0, a, b); }
      g.textAlign = "center"; g.textBaseline = "middle"; if (st) SF.text(g, name, a * 0.39, b * 0.53, st, ink, bg, b * 0.6, a * 0.6, b * 0.68); else { g.fillStyle = ink; SignShape.text(g, name, a * 0.39, b * 0.53, a * 0.6, b * 0.5, "800 {}px " + HEAD); }
      g.fillStyle = ink; g.globalAlpha = 0.9; SignShape.text(g, jp, a * 0.83, b * 0.54, a * 0.24, b * 0.34, "700 {}px " + BODY);
    }));
  }
  // the station's own signs: charcoal boards, white lettering, the line's colour as a block with the platform number, exits in yellow
  const INK = "#20262b", YEL = "#ffcf1a";
  function wayUv(list, w, h, bg) {
    const W = clamp(Math.round(w * 82), 64, 620), H = Math.round(W * h / w);
    return SM.signed(P("way|" + JSON.stringify(list) + bg + W + "x" + H, W, H, (g, a, b) => {
      g.fillStyle = bg || INK; g.fillRect(0, 0, a, b); let x = b * 0.24; const ink = bg === YEL || bg === "#ffffff" ? "#16191c" : "#ffffff"; g.textBaseline = "middle"; g.textAlign = "left";
      const tot = list.length;
      list.forEach((q, i) => {
        if (q.n !== undefined) { const s = b * 0.68; g.fillStyle = q.c; g.beginPath(); const r = s * 0.16, X = x, Y = b * 0.16; g.moveTo(X + r, Y); g.arcTo(X + s, Y, X + s, Y + s, r); g.arcTo(X + s, Y + s, X, Y + s, r); g.arcTo(X, Y + s, X, Y, r); g.arcTo(X, Y, X + s, Y, r); g.fill(); g.fillStyle = dark(q.c) ? "#fff" : "#16191c"; g.textAlign = "center"; g.font = "800 " + s * 0.72 + "px " + BODY; g.fillText(q.n, X + s / 2, Y + s * 0.54); g.textAlign = "left"; x += s + b * 0.2; if (!q.jp) return; }
        if (q.a) { g.fillStyle = ink; g.save(); g.translate(x + b * 0.3, b / 2); g.rotate({ up: 0, right: PI / 2, down: PI, left: -PI / 2 }[q.a]); g.beginPath(); g.moveTo(0, -b * 0.28); g.lineTo(b * 0.25, 0); g.lineTo(b * 0.1, 0); g.lineTo(b * 0.1, b * 0.28); g.lineTo(-b * 0.1, b * 0.28); g.lineTo(-b * 0.1, 0); g.lineTo(-b * 0.25, 0); g.fill(); g.restore(); x += b * 0.72; if (!q.jp) return; }
        const room = (a - x - b * 0.24) / Math.max(1, list.slice(i).filter(v => v.jp).length); g.fillStyle = q.exit ? YEL : ink; if (q.exit) { g.fillRect(x - b * 0.08, b * 0.12, room, b * 0.76); g.fillStyle = "#16191c"; }
        SignShape.text(g, q.jp, x, b * (q.en ? 0.38 : 0.53), room * 0.94, b * 0.38, "800 {}px " + BODY); const w1 = Math.min(room * 0.96, SignShape.ink(g, q.jp)); let w2 = 0; if (q.en) { SignShape.text(g, q.en, x, b * 0.74, room * 0.94, b * 0.22, "600 {}px " + BODY); w2 = SignShape.ink(g, q.en); } x += tot > 1 ? Math.min(room, Math.max(w1, w2) + b * 0.45) : room;
      });
    }));
  }
  function hang(B, x, y, z, ry, w, h, list, o) {
    o = o || {}; const uv = wayUv(list, w, h, o.bg), back = o.back ? wayUv(o.back, w, h, o.bg) : uv; B.push(x, y, z, ry); B.plate("darksteel", w + 0.08, h + 0.08, 0.14, 0, 0, 0, { c: 0xdddddd }); B.quad("goodsglow", w, h, 0, 0, 0.075, uv); if (!o.wall) B.quad("goodsglow", w, h, 0, 0, -0.075, back, { ry: PI });
    if (!o.wall) for (const s of [-1, 1]) B.box("steel", 0.035, o.drop || 0.7, 0.035, s * w * 0.4, h / 2 + (o.drop || 0.7) / 2, 0); B.pop();
  }
  // what the screens show: our own shops, trains and seasons
  const ADS = [["冬の東都", "WINTER LIGHTS", "#16335e", "#f6c65a", "tower"], ["温泉へ、二時間。", "HAMAURA ONSEN", "#c4553a", "#fff1da", "hills"], ["初売り", "NEW YEAR SALE", "#d8362c", "#fff6e6", "sun"], ["カレーの日", "CURRY KANDA", "#e0922a", "#3a1d0a", "bowl"], ["珈琲、いかが。", "MIZU COFFEE", "#3d2a20", "#f2ddb8", "cup"], ["新幹線でナギサへ", "NAGISA 58 MIN", "#1d6fb0", "#ffffff", "train"], ["春のコート", "SUIT SELECT", "#7d9a86", "#fdf7ea", "coat"], ["いちごの季節", "STRAWBERRY FAIR", "#e77c8d", "#fff8f2", "berry"]];
  const adUv = (i, w, h) => { const tall = h > w * 1.05; return adPrint(((Math.round(i) % 8) + 8) % 8, tall ? 150 : 400, tall ? 300 : 236); };
  const adPrint = (i, w, h) => P("ad" + i % 8 + "|" + w + "x" + h, w, h, (g, a, b) => {
    const d = ADS[i % 8], q = g.createLinearGradient(0, 0, a * 0.4, b); q.addColorStop(0, mix(d[2], "#ffffff", 0.18)); q.addColorStop(1, mix(d[2], "#000000", 0.18)); g.fillStyle = q; g.fillRect(0, 0, a, b); g.save(); g.translate(a / 2, b * (b > a ? 0.6 : 0.55)); const s = Math.min(a, b) * (b > a ? 0.42 : 0.27); g.fillStyle = d[3];      // (on a wide poster the picture stays between its two lines of words)
    const C = (x, y, r, c) => { g.fillStyle = c || d[3]; g.beginPath(); g.arc(x * s, y * s, r * s, 0, 7); g.fill(); }, Rt = (x, y, w2, h2, c) => { g.fillStyle = c || d[3]; g.fillRect(x * s, y * s, w2 * s, h2 * s); };
    if (d[4] === "tower") { for (let k = 0; k < 40; k++) C(Math.sin(k * 7.3) * 1.4, Math.cos(k * 3.1) * 0.9, 0.02 + (k % 3) * 0.012); g.beginPath(); g.moveTo(0, -s); g.quadraticCurveTo(s * 0.1, s * 0.3, s * 0.5, s); g.lineTo(-s * 0.5, s); g.quadraticCurveTo(-s * 0.1, s * 0.3, 0, -s); g.fill(); }
    if (d[4] === "hills") { C(0.5, -0.5, 0.35); g.fillStyle = mix(d[2], "#000000", 0.35); g.beginPath(); g.moveTo(-3 * s, 2 * s); g.lineTo(-3 * s, 0.4 * s); g.lineTo(-0.7 * s, -0.5 * s); g.lineTo(0.3 * s, 0.35 * s); g.lineTo(1.1 * s, -0.1 * s); g.lineTo(3 * s, 0.8 * s); g.lineTo(3 * s, 2 * s); g.fill(); }
    if (d[4] === "sun") { for (let k = 0; k < 12; k++) { g.save(); g.rotate(k * PI / 6); Rt(-0.05, 0.62, 0.1, 0.5); g.restore(); } C(0, 0, 0.5); }
    if (d[4] === "bowl") { C(0, 0, 0.8, "#fff4dc"); C(0, 0, 0.64, "#9a4a14"); C(-0.2, 0, 0.34, "#fffdf4"); C(0.3, 0.2, 0.1, "#d8402a"); C(0.35, -0.2, 0.09, "#e8a33d"); }
    if (d[4] === "cup") { Rt(-0.5, -0.2, 1, 0.8); C(0.55, 0.15, 0.24); C(0.55, 0.15, 0.13, d[2]); for (const k of [-0.25, 0, 0.25]) Rt(k - 0.02, -0.75, 0.05, 0.4); }
    if (d[4] === "train") { g.beginPath(); g.moveTo(-3 * s, -0.4 * s); g.lineTo(0.2 * s, -0.4 * s); g.quadraticCurveTo(1.2 * s, -0.1 * s, 1.5 * s, 0.4 * s); g.lineTo(-3 * s, 0.4 * s); g.fill(); Rt(-3, 0.05, 4.1, 0.1, "#1a3a78"); for (let k = 0; k < 7; k++) Rt(-2.4 + k * 0.38, -0.26, 0.2, 0.2, "#22303e"); }
    if (d[4] === "coat") { g.beginPath(); g.moveTo(-0.2 * s, -0.8 * s); g.lineTo(-0.7 * s, -0.5 * s); g.lineTo(-0.85 * s, 0.4 * s); g.lineTo(-0.55 * s, 0.4 * s); g.lineTo(-0.5 * s, 0.9 * s); g.lineTo(0.5 * s, 0.9 * s); g.lineTo(0.55 * s, 0.4 * s); g.lineTo(0.85 * s, 0.4 * s); g.lineTo(0.7 * s, -0.5 * s); g.lineTo(0.2 * s, -0.8 * s); g.fill(); Rt(-0.02, -0.5, 0.04, 1.4, d[2]); for (let k = 0; k < 3; k++) C(0.14, k * 0.3, 0.05, d[2]); }
    if (d[4] === "berry") for (const k of [[-0.45, 0.1], [0.45, 0.05], [0, -0.45]]) { C(k[0], k[1], 0.34, "#d8243a"); C(k[0], k[1] - 0.3, 0.13, "#4a8a3a"); for (let e = 0; e < 7; e++) C(k[0] + Math.cos(e) * 0.2, k[1] + Math.sin(e * 2) * 0.2, 0.02, "#fbe7b0"); }
    g.restore(); g.fillStyle = d[3]; g.textAlign = "center"; g.textBaseline = "middle"; g.font = "800 " + Math.min(a * 0.15, b * 0.15) + "px " + HEAD; g.fillText(d[0], a / 2, b * 0.12, a * 0.9); g.font = "700 " + Math.min(a * 0.08, b * 0.08) + "px " + BODY; g.fillText(d[1], a / 2, b * 0.92, a * 0.9);
  });
  const nameUv = (jp, kana, en, c) => SM.signed(P("name" + jp, 420, 150, (g, a, b) => { g.fillStyle = "#fbfbf8"; g.fillRect(0, 0, a, b); g.fillStyle = c; g.fillRect(0, b * 0.7, a, b * 0.13); g.fillStyle = mix(c, "#000000", 0.35); g.fillRect(a * 0.47, b * 0.68, a * 0.06, b * 0.17); g.fillStyle = "#16191c"; g.textAlign = "center"; g.textBaseline = "middle"; SignShape.text(g, jp, a / 2, b * 0.27, a * 0.86, b * 0.33, "800 {}px " + BODY); SignShape.text(g, kana, a / 2, b * 0.52, a * 0.8, b * 0.12, "600 {}px " + BODY); SignShape.text(g, en, a / 2, b * 0.915, a * 0.8, b * 0.11, "700 {}px " + BODY); }));

  // ---- a floor being fitted out ---------------------------------------------------------------------------------------------------------------
  // one of these per level: it hands the shops' own fixtures (game/shop-rooms.js) a room to stand in, at the right height
  function Floor(R, B, lv, rnd) {
    this.R = R; this.B = B; this.lv = lv; this.y = R.lv[lv].y; this.rnd = rnd; this.cols = R.lv[lv].cols;
    this.fake = { H: 3.5, colliders: this.cols, posts: [], queue: [], staffAt: [], diners: [], items: [], W: R.W, D: R.D }; R.floors[lv] = this.fake;
  }
  const FP = Floor.prototype;
  FP.solid = function (x0, x1, z0, z1) { this.cols.push({ x0: Math.min(x0, x1), x1: Math.max(x0, x1), z0: Math.min(z0, z1), z1: Math.max(z0, z1) }); };
  // run f with the brush standing at x,z on this floor, turned ry; q(lx, lz) gives the room's coordinates of a point in that frame
  FP.at = function (x, z, ry, f) { const c = Math.cos(ry), s = Math.sin(ry), q = (a, b) => [x + a * c + b * s, z - a * s + b * c]; this.B.push(x, this.y, z, ry); try { f(this.B, q); } finally { this.B.pop(); } };
  FP.block = function (x, z, ry, w, d, lx, lz) { const c = Math.cos(ry), s = Math.sin(ry), X = x + (lx || 0) * c + (lz || 0) * s, Z = z - (lx || 0) * s + (lz || 0) * c, hx = (Math.abs(c) * w + Math.abs(s) * d) / 2, hz = (Math.abs(s) * w + Math.abs(c) * d) / 2; this.solid(X - hx, X + hx, Z - hz, Z + hz); };
  FP.fix = function (d, f) { const fr = new SR.Frame(this.fake, this.B, this.R.group, this.rnd, d); const was = this.B.stack; this.B.stack = [new T.Matrix4()]; this.B.push(0, this.y, 0, 0); try { f(fr); } finally { this.B.stack = was; } };   // (the fixtures take the room's own coordinates)
  FP.post = function (x, z, yaw, kind) { this.fake.posts.push({ x, z, yaw, kind: kind || "browse" }); };
  FP.staff = function (x, z, yaw, c, chef) { this.fake.staffAt.push({ x, z, yaw, c, chef }); };

  // what each kind of shop is: [plan, what hangs on its back wall, its goods, accent, wall, floor, names]
  const KIND = {
    bakery: ["case", "bread", ["bento"], "#b5652a", "#f3e6cf", "boards", [["Komugi", "こむぎ"], ["Kiln & Crumb", "窯焼き"]]],
    wagashi: ["case", "sweets", ["box"], "#8a3a4a", "#efe4d2", "marble", [["Toraya Haru", "和菓子 春"], ["Ankodō", "あんこ堂"]]],
    cakes: ["case", "sweets", ["box"], "#d98a9a", "#fdf3ee", "marble", [["Petit Ours", "洋菓子"], ["Milk & Honey", "ミルク"]]],
    bento: ["case", "bento", ["bento"], "#c8402a", "#f4ead8", "terrazzo", [["Ekiben Matsuri", "駅弁まつり"], ["Hokkori", "ほっこり"]]],
    deli: ["case", "foods", ["bento"], "#3f6b46", "#f2ecdc", "terrazzo", [["Okazu-ya", "お惣菜"], ["Nikuno Hana", "肉の花"]]],
    coffee: ["cafe", "cups", ["snack"], "#4a2e1e", "#e9dcc6", "boards", [["Mizu Coffee", "ミズ珈琲"], ["Kissa Lemon", "喫茶 檸檬"]]],
    juice: ["case", "fruit", ["can"], "#e8862a", "#fff6e2", "terrazzo", [["Kajitsu Stand", "果実"], ["Yaoya Marui", "八百丸"]]],
    flowers: ["shelves", "flowers", ["box"], "#4d7a4e", "#eef0e2", "slate", [["Hana no Mori", "花の森"], ["Hanakago", "花かご"]], "flowers"],
    books: ["shelves", "books", ["cover"], "#31506a", "#e6dac4", "boards", [["Page One", "古書店"], ["Eki Books", "駅ナカ書店"]]],
    drug: ["shelves", "bottles", ["med", "med", "care"], "#2e9b5a", "#f5f8f4", "terrazzo", [["Kusuri Plus", "薬"], ["Matsu Kusuri", "松薬局"]]],
    cosme: ["shelves", "bottles", ["care"], "#c98a8a", "#fbf0ee", "marble", [["Cosme Hana", "化粧品"], ["Lune", "リュンヌ"]]],
    gifts: ["shelves", "boxes", ["box", "box", "snack"], "#c0392b", "#f6ead2", "terrazzo", [["Tōkonto Omiyage", "東都みやげ"], ["Meisan-kan", "名産館"]]],
    paper: ["shelves", "books", ["box", "cover"], "#1f5a8a", "#eef1f2", "boards", [["Bungu Itoya", "文具 糸屋"], ["Paper & Ink", "文房具"]]],
    tea: ["case", "tins", ["tin"], "#3e5a34", "#e9e2c8", "tatami", [["Uji-en", "宇治園"], ["Chaho Midori", "茶舗"]]],
    sake: ["shelves", "sake", ["bottle"], "#22304a", "#d9c8a8", "slate", [["Kura", "酒蔵"], ["Sake no Yamato", "酒 大和"]]],
    crafts: ["shelves", "pots", ["tin", "box"], "#4a4238", "#ded2bc", "tatami", [["Utsuwa Kan", "うつわ館"], ["Edo Kiriko", "江戸切子"]]],
    wear: ["racks", "cloth", ["box"], "#3a4a4a", "#f0ebe2", "boards", [["Mode Claire", "ブティック"], ["Atelier Nana", "アトリエ七"]]],
    shoes: ["racks", "shoes", ["box"], "#5a3422", "#efe6d8", "boards", [["Kutsuya Mori", "靴の森"], ["Sole Mate", "靴店"]]],
    bags: ["racks", "bags", ["box"], "#a8763e", "#f5efe4", "marble", [["Kaban-ya", "鞄"], ["Tokei Saitō", "時計"]]],
    toys: ["shelves", "toys", ["box", "snack"], "#d8452e", "#fdf3d4", "terrazzo", [["Omocha Box", "おもちゃ箱"], ["Toy Daruma", "玩具"]]],
    ramen: ["bar", "menu", ["cup"], "#a8281e", "#d8b98a", "slate", [["Ramen Street", "麺 街道"], ["Menya Taiga", "麺屋 大河"]]],
    soba: ["bar", "menu", ["cup"], "#22304a", "#d9c29a", "slate", [["Yabu Chō", "藪長"], ["Sarashina", "更科"]]],
    tempura: ["bar", "foods", ["cup"], "#8a5a1e", "#e2cda4", "boards", [["Ten-kuni", "天ぷら"], ["Agemono Shin", "揚げもの"]]],
    izakaya: ["bar", "sake", ["bottle"], "#7a1f1a", "#b98d5c", "boards", [["Torikichi", "とり吉"], ["Sakaba Yuki", "酒場 雪"]]],
    curry: ["cafe", "foods", ["can"], "#c8761a", "#f0dcb4", "terrazzo", [["Curry Kanda", "カレー神田"], ["Spice Lab", "スパイス"]]],
    udon: ["cafe", "foods", ["can"], "#5a3a22", "#e9dabb", "tatami", [["Udon Hachi", "うどん八"], ["Teishoku Okan", "定食"]]],
    travel: ["office", "poster", ["cover"], "#15894f", "#eef4ee", "terrazzo", [["Travel Centre", "みどりの窓口"], ["Tourist Info", "観光案内"]]]
  };
  Object.entries({"bakery": [["Pan Kōbō", "パン工房"], ["Maison Blé", "ブーランジェリー"]], "wagashi": [["Mochi Kuro", "餅 黒"], ["Kasen", "菓仙"]], "cakes": [["Pâtisserie Yuri", "百合"], ["Cream Bell", "クリーム"]], "bento": [["Makunouchi", "幕の内"], ["Onigiri Ya", "おにぎり屋"]], "deli": [["Agedashi", "揚げ出し"], ["Green Bowl", "サラダ"]], "coffee": [["Blue Siphon", "サイフォン"]], "juice": [["Mikan Bar", "みかん"]], "flowers": [["Petal", "花屋"]], "books": [["Shiori", "栞"]], "drug": [["Genki Drug", "元気"]], "gifts": [["Edo Box", "江戸箱"], ["Sakura Gift", "桜"]], "paper": [["Fude", "筆"]], "tea": [["Matcha Ko", "抹茶"]], "sake": [["Jizake Bar", "地酒"]], "ramen": [["Shio Maru", "塩丸"], ["Tonkotsu Ace", "豚骨"]], "soba": [["Towari", "十割"]], "tempura": [["Kakiage Dō", "かき揚げ"]], "izakaya": [["Kushiya", "串家"], ["Hachibei", "八兵衛"]], "curry": [["Katsu Curry Goro", "五郎"]], "udon": [["Sanuki Ichi", "讃岐"]]}).forEach(q => KIND[q[0]][6].push(...q[1]));
  let used = {}; const nameOf = k => { const l = KIND[k][6]; return l[(used[k] = (used[k] === undefined ? k.length : used[k]) + 1) % l.length]; };
  const DESIGN = k => { const q = KIND[k]; return { key: "station" + k, trim: q[3], goods: q[2], fix: "wood", fixC: hex(mix(q[4], "#b88a58", 0.45)), wallC: q[4], floorM: q[5], counterM: "wood", counterC: mix(q[3], "#b98a5c", 0.35), topM: "marble", topC: 0xffffff, tableC: "#b98a5c", cloth: ["#2a3550", "#e8e4da", "#b85a50", "#8a9a7a", "#c9b08a", "#5a6f8a"], beamC: "#7a5232" }; };

  // a glass counter: cakes, sweets, side dishes in rows under light. In the current frame, along x, customers on +z
  function glassCase(B, r, len, x, z, accent, kind) {
    B.box("marble", len, 0.1, 0.72, x, 0.05, z, { c: 0x4a4642 }); B.box("wood", len, 0.52, 0.66, x, 0.36, z, { c: hex(mix(accent, "#c99a68", 0.35)) }); for (let p = -len / 2 + 0.12; p < len / 2; p += 0.24) B.box("wood", 0.045, 0.46, 0.03, x + p, 0.36, z + 0.34, { c: hex(mix(accent, "#8a5a34", 0.5)) });
    B.box("paint", len - 0.04, 0.02, 0.6, x, 0.64, z, { c: 0xffffff }); B.box("glass", len, 0.56, 0.015, x, 0.9, z + 0.33); for (const s of [-1, 1]) B.box("glass", 0.015, 0.56, 0.62, x + s * len / 2, 0.9, z); B.box("glass", len - 0.06, 0.012, 0.34, x, 0.9, z - 0.06); B.box("chrome", len + 0.02, 0.03, 0.68, x, 1.2, z); B.box("lum", len - 0.1, 0.02, 0.05, x, 1.175, z + 0.27, { c: 0xfff0d8 });
    const C = { sweets: [0xf4c8d0, 0x9ab86a, 0xfaf3e6, 0x7a3a2a, 0xe8b04a, 0xd8404a], bread: [0xc07a30, 0xd89a4a, 0x9a5a22, 0xe0b068], foods: [0xb8641e, 0x6a9a3a, 0xe8c46a, 0xc8402a, 0xf0e4c4], fruit: [0xd8382a, 0xf08a1a, 0xf2c230, 0x7ab03a, 0xe88ab0] }[kind] || [0xf4c8d0, 0xfaf3e6, 0x7a3a2a, 0xe8b04a];
    const st = lean() ? 0.3 : 0.17; for (let t = 0; t < 2; t++) { let c = C[0], run = 0; for (let p = -len / 2 + 0.14; p < len / 2 - 0.08; p += st) { if (run-- <= 0) { c = C[Math.floor(r() * C.length)]; run = 3 + Math.floor(r() * 3); B.quad("goods", 0.1, 0.06, x + p, 0.675 + t * 0.26, z + (t ? 0.1 : 0.3), SR.goods().strip.uv); } for (let j = 0; j < 2 - t; j++) { const X = x + p, Z = z + (t ? 0.0 : 0.16) - j * 0.18, Y = 0.67 + t * 0.245; if (kind === "foods") { if (j === 0) { rod(B, "plastic", 0.075, 0.03, X, Y + 0.01, Z, { c: 0xf6f3ea }); ball(B, "velvet", X, Y + 0.03, Z, 0.062, 0.03, 0.062, c); } } else { ball(B, "velvet", X, Y + 0.03, Z, 0.058, 0.042, 0.052, c); if (run % 2) ball(B, "velvet", X, Y + 0.08, Z, 0.018, 0.018, 0.018, 0xd8303a); } } } }
  }
  function goodsStack(B, r, x, z, n) { const G = SR.goods(); for (let i = 0; i < n; i++) { const g = G.box[Math.floor(r() * 12)], y = Math.floor(i / 3) * 0.2; SR.item(B, g, x - 0.26 + (i % 3) * 0.26, 1.22 + y, z + 0.1, 0.9); } }

  // ---- shops in the arcade ----------------------------------------------------------------------------------------------------------------------
  // An open shop: its back at z = 0 in the frame, its mouth at z = dp. w along the wall.
  let fitNo = 0;
  function openShop(F, x, z, ry, w, dp, kind, top) {
    const q0 = KIND[kind], plan = q0[0], n = fitNo++, nm = nameOf(kind), ac = q0[3], r = F.rnd, d = DESIGN(kind), H = 3.05, SH = SL.show, sh = 0.72;
    F.at(x, z, ry, (B, q) => {
      sheet(B, q0[5] === "tatami" ? "tatami" : q0[5], -w / 2, w / 2, 0.02, dp + 0.1, 0.016, { step: 1.6, c: 0xffffff, light: (a, b) => 0.72 + 0.28 * Math.min(1, b / 2) });
      B.box("paint", w, H + 0.4, 0.12, 0, (H + 0.4) / 2, 0.06, { c: hex(mix(q0[4], "#ffffff", 0.12)) }); sheet(B, "paint", -w / 2, w / 2, 0.1, dp, H + 0.3, { down: 1, step: 2, c: 0xf6efe2, light: () => 0.95 });
      for (const s of [-1, 1]) { B.box("paint", 0.14, H + 0.3, dp, s * (w / 2 - 0.07), (H + 0.3) / 2, dp / 2, { c: hex(q0[4]) }); B.box("limestone", 0.34, H, 0.34, s * (w / 2 - 0.1), H / 2, dp - 0.1, { c: 0xf3ead8 }); }
      for (let p = -w / 2 + 0.9; p < w / 2 - 0.4; p += 1.5) for (const e of [1.3, dp - 1.2]) { rod(B, "steel", 0.13, 0.05, p, H + 0.28, e); rod(B, "lum", 0.1, 0.03, p, H + 0.255, e, { c: 0xfff1d8 }); }
      // the name over the mouth, on a board that carries on from shop to shop
      B.box("paint", w, top - H + 0.02, 0.24, 0, (top + H) / 2, dp - 0.12, { c: 0xf4ecdc }); const sw = Math.min(w - 0.7, 5.4); B.plate("wood", sw + 0.16, sh + 0.1, 0.1, 0, H + 0.12 + sh / 2, dp + 0.02, { c: hex(mix(ac, "#000000", 0.25)) }); B.quad("goodsglow", sw, sh, 0, H + 0.12 + sh / 2, dp + 0.078, shopSign(nm[0], nm[1], ac, dark(ac) ? "#fff6e4" : "#2a1c14", plan === "bar" ? "trad" : plan === "case" ? "food" : "shop", sw, sh));
      B.box("lum", sw, 0.03, 0.05, 0, H + 0.03, dp + 0.05, { c: 0xffe9c4 });
      B.push(0, 0, 0.12, 0); const y0 = plan === "case" || plan === "office" ? 1.0 : 0.95; try { SH[q0[1]](B, -w / 2 + 0.25, w / 2 - 0.25, y0, H - 0.1, r, hex(ac)); } catch (e) { M.errors.push(kind + " " + e); } B.pop(); B.box("wood", w - 0.3, y0, 0.36, 0, y0 / 2, 0.3, { c: hex(mix(ac, "#8a6240", 0.55)) });
      const W = q(-w / 2 + 0.07, dp / 2), E = q(w / 2 - 0.07, dp / 2), along = Math.abs(Math.sin(ry)) > 0.5; for (const e of [W, E]) F.solid(e[0] - (along ? dp / 2 : 0.2), e[0] + (along ? dp / 2 : 0.2), e[1] - (along ? 0.2 : dp / 2), e[1] + (along ? 0.2 : dp / 2));
      F.block(x, z, ry, w, 0.5, 0, 0.25);
      const at = (lx, lz, t, f) => { const p = q(lx, lz); f(p[0], p[1], ry + (t || 0)); };
      if (plan === "case") {
        const len = w - 1.5; glassCase(B, r, len, -0.45, dp - 1.25, ac, q0[1] === "bread" ? "bread" : q0[1] === "foods" || q0[1] === "bento" ? "foods" : q0[1] === "fruit" ? "fruit" : "sweets"); goodsStack(B, r, -len / 2 + 0.1, dp - 1.25, 6); B.box("plastic", 0.34, 0.26, 0.05, len / 2 - 0.9, 1.4, dp - 1.35, { c: 0x22262b });
        F.block(x, z, ry, w - 0.4, 0.75, 0, dp - 1.25); const a = q(-0.8, dp - 2.1), b = q(0.9, dp - 2.1); F.staff(a[0], a[1], ry, ac, q0[1] === "bread" || q0[1] === "foods"); if (w > 5.5) F.staff(b[0], b[1], ry, ac); for (let p = -len / 2 + 0.4; p < len / 2 - 0.4; p += 1.1) { const c = q(p - 0.45, dp - 0.42); F.post(c[0], c[1], ry + PI, "look"); }
      } else if (plan === "shelves") F.fix(d, f => {
        at(-w / 2 + 0.16, dp / 2 + 0.1, PI / 2, (a, b, t) => f.shelf(a, b, dp - 1.6, t, { h: 1.9, led: true })); at(w / 2 - 0.16, dp / 2 + 0.1, -PI / 2, (a, b, t) => f.shelf(a, b, dp - 1.6, t, { h: 1.9, led: true }));
        if (w > 5.4) at(w * 0.1, 1.5, 0, (a, b, t) => f.counter(a, b, 1.9, t, { queue: 2 })); if (kind === "flowers") for (let k = -1; k < 2; k++) at(k * 1.3, dp - 0.8, 0, (a, b, t) => { B.pop(); B.push(0, 0, 0, 0); B.pop(); }); else at(0, dp - 1.35, 0, (a, b, t) => f.table(a, b, Math.min(2.2, w - 3.2), 0.9, { ry: t, kind: kind === "books" ? "books" : undefined }));
      }); else if (plan === "racks") F.fix(d, f => {
        if (kind === "wear") { at(-w / 2 + 0.55, dp / 2 + 0.1, PI / 2, (a, b, t) => f.rail(a, b, dp - 1.9, t, { wall: 1 })); at(w / 2 - 0.55, dp / 2 + 0.1, -PI / 2, (a, b, t) => f.rail(a, b, dp - 1.9, t, { wall: 1 })); at(0, 2.5, 0, (a, b, t) => f.table(a, b, 1.9, 1.0, { ry: t, kind: "shirts" })); for (const s of [-1, 1]) at(s * (w / 2 - 0.75), dp - 0.5, 0, (a, b, t) => f.bust(a, b, t, ["#2a3550", "#b85a50", "#c9b08a", "#5a6f8a"][(n + (s > 0 ? 1 : 0)) % 4])); }
        else { at(-w / 2 + 0.16, dp / 2 + 0.1, PI / 2, (a, b, t) => f.shelf(a, b, dp - 1.8, t, { h: 1.8, led: true })); at(w / 2 - 0.16, dp / 2 + 0.1, -PI / 2, (a, b, t) => f.shelf(a, b, dp - 1.8, t, { h: 1.8, led: true })); at(0, dp - 1.6, 0, (a, b, t) => f.table(a, b, 1.9, 0.9, { ry: t })); }
      }); else if (plan === "cafe") { F.fix(d, f => {
        at(0.4, 1.75, 0, (a, b, t) => f.counter(a, b, Math.min(3.4, w - 2), t, { queue: 1 }));
        for (const s of w > 5.4 ? [-1, 1] : [0]) at(s * (w / 4 - 0.1), dp - 1.35, 0, (a, b, t) => f.dine(a, b, 2, { ry: t + PI / 2 }));
      }); for (const s of [-1, 0, 1]) { B.box("darksteel", 0.014, 0.9, 0.014, s * w / 4, H - 0.15, dp - 1.35); ball(B, "lum", s * w / 4, H - 0.68, dp - 1.35, 0.17, 0.15, 0.17, 0xffdca0); } }
      else if (plan === "bar") {
        const len = w - 1.0; B.box("wood", len, 1.0, 0.5, 0, 0.5, dp - 2.1, { c: hex(mix(ac, "#7a5232", 0.6)) }); B.box("wood", len + 0.1, 0.07, 0.72, 0, 1.03, dp - 2.0, { c: 0xc99a68 });
        for (let p = -len / 2 + 0.45, i = 0; p < len / 2 - 0.2; p += 0.78, i++) { rod(B, "darksteel", 0.03, 0.66, p, 0.33, dp - 1.25); rod(B, "velvet", 0.19, 0.07, p, 0.68, dp - 1.25, { c: hex(ac) }); rod(B, "plastic", 0.12, 0.08, p, 1.11, dp - 1.9, { c: [0xf4f1e8, 0x1d2a44, 0x8a1f1a][i % 3] }); rod(B, "plastic", 0.105, 0.02, p, 1.15, dp - 1.9, { c: [0xc07a2a, 0xe8d8a8, 0x9a4a1a][(i + n) % 3] }); const s = q(p, dp - 1.25); F.fake.diners.push({ x: s[0], z: s[1], yaw: ry + PI, y: 0.2 }); F.block(x, z, ry, 0.34, 0.34, p, dp - 1.25); }
        F.block(x, z, ry, w - 0.4, 0.75, 0, dp - 2.05); for (const s of w > 5 ? [-1, 1] : [0]) { const a = q(s * 1.1, dp - 2.85); F.staff(a[0], a[1], ry, ac, true); }
        rod(B, "wood", 0.025, w - 0.9, 0, H - 0.16, dp - 0.02, { rz: PI / 2, c: 0xc09a68 }); const nn = Math.floor((w - 1) / 0.52); for (let i = 0; i < nn; i++) { const X = -(nn - 1) * 0.26 + i * 0.52; B.box("velvet", 0.49, 0.5, 0.014, X, H - 0.43, dp - 0.02 + (i % 2) * 0.02, { c: hex(ac) }); }
        for (const s of [-1, 1]) { ball(B, "lum", s * (w / 2 - 0.35), H - 0.5, dp + 0.28, 0.19, 0.25, 0.19, 0xff8a5a); for (const k of [-0.24, 0.24]) rod(B, "darksteel", 0.09, 0.04, s * (w / 2 - 0.35), H - 0.5 + k, dp + 0.28); }
      } else { // a ticket office: a long desk, screens over it
        F.fix(d, f => at(0, 2.3, 0, (a, b, t) => f.counter(a, b, w - 1.4, t, { tills: Math.max(2, Math.round(w / 2.2)), queue: 2 }))); for (let p = -w / 2 + 1.2; p < w / 2 - 0.6; p += 1.7) B.quad("goodsglow", 1.4, 0.5, p, 2.6, 1.9, wayUv([{ jp: "きっぷ", en: "Tickets" }], 1.4, 0.5, ac));
      }
      if (plan !== "case" && plan !== "bar") { const a = q(0, dp + 0.5); F.post(a[0], a[1], ry + PI, "look"); }
      if (kind === "flowers") for (let k = 0; k < 2; k++) SL.outside.flowers(B, -1.1 + k * 2.2, dp - 0.35, r);
    });
    return nm[0];
  }
  // a shop with a front of glass: from the street's own trades (game/shop-life.js), or one of the chains you can walk into
  const TR = n => SL.trades.find(t => t[0] === n);
  function glazedShop(F, x, z, ry, w, dp, trade, style, top, brand) {
    const t = TR(trade) || SL.trades[0], r = F.rnd, br = brand && typeof SHOP_BRANDS === "object" && SHOP_BRANDS[brand], nm = br ? [br.name, br.jp || ""] : t[6][(style * 3 + 1) % t[6].length], ac = br ? (br.band === "#ffffff" ? br.ink : br.band) : t[3][style % t[3].length];
    F.at(x, z, ry, (B, q) => {
      B.push(0, 0, dp - 0.42, 0); B.box("paint", w, top, 0.1, 0, top / 2, 0, { c: 0xf0e7d6 });
      SL.front(B, { w, trade: br ? brand : trade, style: SL.styles[style % SL.styles.length], name: nm[0], jp: nm[1] || " ", sign: (a, b) => shopSign(nm[0], nm[1], ac, dark(ac) ? "#fff6e4" : "#2a1c14", t[1], a, b), accent: ac, top: 2.98, gap: !!br, doorX: style % 2 ? 1 : -1, show: br ? ({ ramen: ["foods", "menu"], sushi: ["foods", "fish"], eleven: ["bento", "boxes"], pharmacy: ["bottles", "boxes"], books: ["books", "covers"], clothes: ["bust", "cloth"], street: ["bust", "shoes"] }[brand] || ["boxes"]) : t[2], canopy: t[4] === "awning" ? "flat" : t[4], props: t[5].filter(p => p !== "bikes"), blade: !br && style % 3 === 0 }, r, B, rng("out" + trade + style)); B.pop();
      B.box("paint", w, Math.max(0.05, top - 3.66), 0.3, 0, (top + 3.66) / 2, dp - 0.3, { c: 0xf4ecdc }); F.block(x, z, ry, w, dp + 0.28, 0, dp / 2 + 0.05);
      const a = q(w * 0.25 * (style % 2 ? -1 : 1), dp + 0.95); F.post(a[0], a[1], ry + PI, "look");
      if (br) { const p = q(0, dp + 0.72); F.R.spots.push({ x: p[0], z: p[1], y: F.y, label: "go into " + br.name, act: "store", brand, walk: true, ret: 1.9 }); }
    });
  }
  // a run of shops along a side wall, from z0 back to z1. What: kind names; "=trade" a glazed front; "@brand" a chain you can go into
  function arcade(F, side, z0, z1, dp, top, list) {
    const n = list.length, w = (z0 - z1) / n, ry = side < 0 ? PI / 2 : -PI / 2;
    list.forEach((k, i) => { const z = z0 - (i + 0.5) * w; if (k[0] === "=") glazedShop(F, side * F.R.W / 2, z, ry, w - 0.02, dp, k.slice(1), fitNo++ + i, top); else if (k[0] === "@") glazedShop(F, side * F.R.W / 2, z, ry, w - 0.02, dp, { ramen: "ramenbar", eleven: "bento", sushi: "soba", pharmacy: "hardware", books: "usedbooks", clothes: "tailor", street: "shoes" }[k.slice(1)], { eleven: 2, ramen: 0, sushi: 11, pharmacy: 9, books: 10, clothes: 8, street: 3 }[k.slice(1)], top, k.slice(1)); else openShop(F, side * F.R.W / 2, z, ry, w - 0.02, dp, k, top); });
  }
  const CHAIN = { ramen: ["ramenbar", 0], eleven: ["bento", 2], sushi: ["soba", 11], pharmacy: ["hardware", 9], books: ["usedbooks", 10], clothes: ["tailor", 8], street: ["shoes", 3] };
  function rowBack(F, z, x0, x1, dp, top, list) { const w = (x1 - x0) / list.length; list.forEach((k, i) => { const x = x0 + (i + 0.5) * w; if (k[0] === "@") glazedShop(F, x, z, 0, w - 0.02, dp, CHAIN[k.slice(1)][0], CHAIN[k.slice(1)][1], top, k.slice(1)); else if (k[0] === "=") glazedShop(F, x, z, 0, w - 0.02, dp, k.slice(1), fitNo++ + i, top); else openShop(F, x, z, 0, w - 0.02, dp, k, top); }); }
  // a food-hall island: glass counters on all four sides, people serving in the middle, a canopy with its name on every side
  function island(F, x, z, w, d, kind) {
    const q0 = KIND[kind], nm = nameOf(kind), ac = q0[3], r = F.rnd, fk = q0[1] === "bread" ? "bread" : q0[1] === "foods" || q0[1] === "bento" ? "foods" : q0[1] === "fruit" ? "fruit" : "sweets", top = 3.0;
    F.at(x, z, 0, B => {
      for (let i = 0; i < 4; i++) { const long = i % 2 === 0, len = (long ? w : d) - (long ? 0.05 : 0.72), off = (long ? d : w) / 2 - 0.36; B.push(0, 0, 0, i * PI / 2); glassCase(B, r, len, 0, off, ac, fk); B.box("wood", long ? w + 0.3 : d + 0.3, 0.6, 0.12, 0, top, off + 0.42, { c: hex(ac) }); const sw = Math.min(len, 3.6); B.quad("goodsglow", sw, 0.5, 0, top, off + 0.485, shopSign(nm[0], nm[1], ac, dark(ac) ? "#fff6e4" : "#2a1c14", "food", sw, 0.5)); B.box("lum", len, 0.03, 0.08, 0, top - 0.33, off + 0.3, { c: 0xffe9c4 }); B.pop(); }
      sheet(B, "paint", -w / 2 - 0.1, w / 2 + 0.1, -d / 2 - 0.1, d / 2 + 0.1, top - 0.28, { down: 1, c: 0xfbf3e2, step: 2 }); B.box("wood", w + 0.34, 0.06, d + 0.34, 0, top + 0.33, 0, { c: hex(mix(ac, "#000000", 0.3)) }); for (const a of [-1, 1]) for (const b of [-1, 1]) B.box("wood", 0.12, top, 0.12, a * (w / 2 - 0.42), top / 2, b * (d / 2 - 0.42), { c: hex(mix(ac, "#7a5232", 0.5)) });
      goodsStack(B, r, -w / 4, d / 2 - 0.4, 9); goodsStack(B, r, w / 4, -d / 2 + 0.25, 6);
    });
    F.solid(x - w / 2, x + w / 2, z - d / 2, z + d / 2); F.staff(x - w / 5, z, 0, ac, fk === "bread" || fk === "foods"); F.staff(x + w / 5, z - 0.2, PI, ac); for (let p = -w / 2 + 0.6; p < w / 2 - 0.3; p += 1.3) { F.post(x + p, z + d / 2 + 0.55, PI, "look"); F.post(x + p + 0.4, z - d / 2 - 0.55, 0, "look"); }
  }
  // a column with a screen on each face, on a stone foot, its head in cedar
  function screenColumn(F, x, z, y1, i, o) { o = o || {}; const s = o.s || 0.9, y = F.y; F.at(x, z, 0, B => { const h = y1 - y; B.box("limestone", s, h, s, 0, h / 2, 0, { c: 0xf6eedd }); B.box("granite", s + 0.1, 0.34, s + 0.1, 0, 0.17, 0, { c: 0x6f6a64 }); for (let f = 0; f < 4; f++) { B.push(0, 0, 0, f * PI / 2); if (o.plain) B.box("wood", s - 0.14, h - 1.1, 0.03, 0, h / 2 + 0.1, s / 2 + 0.012, { c: 0xc69560 }); else { B.box("darksteel", s - 0.08, 1.96, 0.05, 0, 1.78, s / 2 + 0.02); B.quad("goodsglow", s - 0.16, 1.86, 0, 1.78, s / 2 + 0.05, adUv(i + (f & 1) * 3, 150, 384)); } for (let k = -3; k <= 3; k++) B.box("wood", 0.06, 0.9, 0.05, k * s * 0.15, h - 0.5, s / 2 + 0.03, { c: 0xb88450 }); B.pop(); } }); F.solid(x - s / 2 - 0.05, x + s / 2 + 0.05, z - s / 2 - 0.05, z + s / 2 + 0.05); }
  function seat(F, x, z, ry, len) { K.bench(F.B, x, F.y, z, ry, len); F.block(x, z, ry, len, 0.6); for (let p = -len / 2 + 0.4; p < len / 2; p += 0.75) { const c = Math.cos(ry), s = Math.sin(ry); F.fake.diners.push({ x: x + p * c, z: z - p * s, yaw: ry, y: 0, read: 1 }); } }
  // a long planter with a bench along each side, for the middle of a hall
  function planter(F, x, z, ry, len) {
    F.at(x, z, ry, B => { const r = F.rnd; B.box("limestone", len, 0.56, 0.8, 0, 0.28, 0, { c: 0xf0e6d4 }); B.box("rubber", len - 0.12, 0.02, 0.68, 0, 0.565, 0, { c: 0x5a4432 }); for (const s of [-1, 1]) { B.box("wood", len - 0.2, 0.07, 0.42, 0, 0.43, s * 0.62, { c: 0xc99a68 }); for (let p = -len / 2 + 0.4; p < len / 2; p += 1.1) B.box("darksteel", 0.05, 0.4, 0.36, p, 0.2, s * 0.6); } for (let p = -len / 2 + 0.2; p < len / 2 - 0.1; p += lean() ? 0.5 : 0.26) for (let k = 0; k < 3; k++) { const h = 0.16 + r() * 0.3; ball(B, "leaf", p + (r() - 0.5) * 0.2, 0.58 + h * 0.8, (k - 1) * 0.22 + (r() - 0.5) * 0.1, 0.15 + r() * 0.08, h, 0.15 + r() * 0.07, [0xa8e070, 0xd8ffa0, 0x8ad080, 0xfff0a0][Math.floor(r() * 4)]); if (r() < 0.3) ball(B, "velvet", p, 0.62 + h * 1.7, (k - 1) * 0.22, 0.06, 0.06, 0.06, [0xe88aa0, 0xf6e6b0, 0xe8683a][Math.floor(r() * 3)]); } });
    F.block(x, z, ry, len, 1.75); const c = Math.cos(ry), s = Math.sin(ry); for (const e of [-1, 1]) for (let p = -len / 2 + 0.5; p < len / 2 - 0.2; p += 0.95) F.fake.diners.push({ x: x + p * c + e * 0.66 * s, z: z - p * s + e * 0.66 * c, yaw: e > 0 ? ry : ry + PI, y: 0, read: 1 });
  }
  // ceilings: cedar slats with light between them; a white ceiling of light rings
  function slatCeiling(B, x0, x1, z0, z1, y, holes, tone) { const inside = (x, z) => holes.some(h => x > h.x0 - 0.05 && x < h.x1 + 0.05 && z > h.z0 && z < h.z1); sheets(B, "paint", x0, x1, z0, z1, y, holes, { down: 1, step: 4, c: tone || 0xe2c9a2 }); for (let x = x0 + 0.4; x < x1; x += 0.8) { let a = z0; const cut = holes.filter(h => x > h.x0 - 0.05 && x < h.x1 + 0.05).sort((p, q) => p.z0 - q.z0); cut.concat([{ z0: z1, z1 }]).forEach(h => { if (h.z0 - a > 0.3) B.box("wood", 0.09, 0.22, h.z0 - a, x, y - 0.13, (a + h.z0) / 2, { c: 0xc08c56 }); a = Math.max(a, h.z1); }); } for (let x = x0 + 3.6; x < x1 - 2; x += 4.8) for (let z = z0 + 2; z < z1 - 1; z += 3.2) if (!inside(x, z) && !inside(x + 0.4, z + 1.2) && !inside(x, z - 1.2)) B.box("lum", 0.42, 0.05, 2.4, x, y - 0.1, z, { c: 0xffecc8 }); }
  const ringG = new T.TorusGeometry(1, 0.045, 5, 36); ringG.rotateX(PI / 2);
  function ringCeiling(B, x0, x1, z0, z1, y, holes, c) { const inside = (x, z, r) => holes.some(h => x > h.x0 - r && x < h.x1 + r && z > h.z0 - r && z < h.z1 + r); sheets(B, "paint", x0, x1, z0, z1, y, holes, { down: 1, step: 4, c: c || 0xf5efe2 }); let i = 0; for (let x = x0 + 4; x < x1 - 2; x += 6.6) for (let z = z0 + 3.4; z < z1 - 2; z += 6.2, i++) { const r = i % 3 ? 1.5 : 2.2; if (inside(x, z, r) || (Math.abs(x) < 12 && Math.abs(z - 9.5) < r + 0.4)) continue; B.geo("lum", ringG, x, y - 0.3, z, { sc: [r, 1.6, r], c: 0xffeed0 }); B.geo("steel", ringG, x, y - 0.23, z, { sc: [r + 0.04, 1.2, r + 0.04] }); for (let k = 0; k < 3; k++) B.box("steel", 0.012, 0.24, 0.012, x + Math.cos(k * 2.1) * r, y - 0.13, z + Math.sin(k * 2.1) * r); } }
  function coffers(B, x0, x1, z0, z1, y, holes) { sheets(B, "wood", x0, x1, z0, z1, y, holes, { down: 1, step: 4, c: 0xb98652 }); const hit = (x, z) => holes.some(h => x > h.x0 && x < h.x1 && z > h.z0 && z < h.z1), s = 2.4; for (let x = x0; x <= x1; x += s) for (let z = z0 + s / 2; z < z1; z += s) if (!hit(x, z)) B.box("wood", 0.16, 0.3, s, x, y - 0.15, z, { c: 0x8a5a34 }); for (let z = z0; z <= z1; z += s) for (let x = x0 + s / 2; x < x1; x += s) if (!hit(x, z)) B.box("wood", s, 0.26, 0.14, x, y - 0.13, z, { c: 0x8a5a34 }); let i = 0; for (let x = x0 + s * 1.5; x < x1; x += s * 2) for (let z = z0 + s * 1.5; z < z1; z += s * 2, i++) if (!hit(x, z)) { B.box("darksteel", 0.012, 0.7, 0.012, x, y - 0.35, z); ball(B, "lum", x, y - 0.95, z, 0.36, 0.3, 0.36, i % 4 ? 0xffe2ae : 0xffc08a); for (const k of [-0.28, 0.28]) rod(B, "wood", 0.14, 0.03, x, y - 0.95 + k, z, { c: 0x4a2e1c }); } }
  function slabEdge(B, h, y, c) { const a = [(h.x0 + h.x1) / 2, (h.z0 + h.z1) / 2], w = h.x1 - h.x0, d = h.z1 - h.z0; for (const s of [-1, 1]) { B.box("wood", w + 0.3, 0.52, 0.1, a[0], y - 0.27, a[1] + s * (d / 2 + 0.04), { c: c || 0xc08c56 }); B.box("wood", 0.1, 0.52, d, a[0] + s * (w / 2 + 0.04), y - 0.27, a[1], { c: c || 0xc08c56 }); B.box("lum", w, 0.05, 0.05, a[0], y - 0.5, a[1] + s * (d / 2 - 0.02), { c: 0xffe3b0 }); } }

  // ---- trains: tracks, platform edges, doors, what comes and goes -------------------------------------------------------------------------------
  // A track runs along z (a terminus, the far end open) or along x (a through station). edge: where the platform ends; dir: which way from the
  // platform the train lies. Rails are 1.15 m below the platform, as the trains were built for.
  const TK = { commuter: { L: 19.5, gap: 0.6, half: 1.47, end: "commuter_end", mid: "commuter_mid", doors: [-7.2, -2.4, 2.4, 7.2], endDoors: [-7.2, -2.4, 2.4, 7.2] }, shinkansen: { L: 24.5, gap: 0.4, half: 1.68, end: "shinkansen_end", mid: "shinkansen_mid", doors: [-10.95, 10.95], endDoors: [-10.95] } };
  function track(R, o) {
    const k = TK[o.kind], pitch = k.L + k.gap, t = Object.assign({ R, cars: [], doors: [], phase: "in", t: 0, open: 0, off: 0 }, o);
    for (let i = 0; i < o.n; i++) { const u = o.u0 - (i + 0.5) * pitch, last = i === o.n - 1, end = i === 0 || last; t.cars.push({ u, end, flip: last }); (end ? k.endDoors : k.doors).forEach(d => { const q = u + (last ? -d : d); if (q > o.lim[0] + 0.9 && q < o.lim[1] - 0.9) t.doors.push(q); }); }
    t.hold = 16 + R.rnd() * 40; R.tracks.push(t); return t;
  }
  // the edge of a platform: the yellow line, the white stone, and waist-high platform gates with a gap at every door
  function platformEdge(F, t) {
    const B = F.B, X = t.ax === "x", box = (k, across, h, along, a, y, u, c) => X ? B.box(k, along, h, across, u, y, a, { c }) : B.box(k, across, h, along, a, y, u, { c }), y = F.y, e = t.edge, s = -t.dir, [a, b] = t.lim, mid = (a + b) / 2, len = b - a;
    box("limestone", 0.5, 0.02, len, e + s * 0.25, y + 0.012, mid, 0xf4f0e6); box("plastic", 0.3, 0.018, len, e + s * 0.98, y + 0.014, mid, 0xf0c01c); for (let u = a + 0.3; u < b; u += 0.3) for (const k of [-0.08, 0.02]) box("plastic", 0.035, 0.012, 0.16, e + s * (0.98 + k + 0.03), y + 0.028, u, 0xd8a810);
    box("limestone", 0.12, 0.34, len, e - s * 0.02, y - 0.17, mid, 0xe8e2d4); box("concrete", 0.1, 1.5, len, e + s * 0.06, y - 0.95, mid, 0xb8b2a6);
    const half = 1.0, runs = []; let p = a; t.doors.slice().sort((m, n) => m - n).forEach(d => { if (d - half > p) runs.push([p, d - half]); p = d + half; }); if (b > p) runs.push([p, b]);
    runs.forEach(r => { const m = (r[0] + r[1]) / 2, L = r[1] - r[0]; if (L < 0.1) return; box("paint", 0.16, 1.22, L, e + s * 0.3, y + 0.62, m, 0xf2eee4); box("paint", 0.18, 0.16, L, e + s * 0.3, y + 1.08, m, hex(t.c)); box("steel", 0.2, 0.05, L, e + s * 0.3, y + 1.25, m); if (L > 1.6) box("glass", 0.02, 0.5, L - 0.5, e + s * 0.39, y + 0.6, m); for (const g of r) box("darksteel", 0.2, 1.22, 0.07, e + s * 0.3, y + 0.62, g, 0xdddddd); });
    if (X) F.solid(a, b, e, e + s * 0.45); else F.solid(e, e + s * 0.45, a, b);
    t.doors.forEach((d, i) => { const o = e + s * 1.15, ry = X ? (t.dir > 0 ? 0 : PI) : t.dir * PI / 2, uv = P("queue" + t.num, 90, 90, (g, w, h) => { g.fillStyle = "#f3eee2"; g.fillRect(0, 0, w, h); g.fillStyle = t.c; g.beginPath(); g.arc(w / 2, h / 2, w * 0.4, 0, 7); g.fill(); g.fillStyle = dark(t.c) ? "#fff" : "#16191c"; g.font = "800 " + h * 0.4 + "px " + BODY; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(t.num, w / 2, h * 0.53); }); if (X) B.quad("goods", 0.5, 0.5, d - 1.35, y + 0.02, o, uv, { rx: -PI / 2 }); else B.quad("goods", 0.5, 0.5, o, y + 0.02, d + 1.35, uv, { rx: -PI / 2 }); });
  }
  function trackBed(B, t, y, a, b) {
    const X = t.ax === "x", box = (k, across, h, along, c, yy, u, col) => X ? B.box(k, along, h, across, u, yy, c, { c: col }) : B.box(k, across, h, along, c, yy, u, { c: col }), r = y - 1.15, len = b - a, mid = (a + b) / 2;
    box("concrete", 3.9, 0.1, len, t.c0, r - 0.42, mid, 0x6e655a); for (let u = a + 0.4; u < b; u += lean() ? 1.5 : 0.75) box("concrete", 2.3, 0.16, 0.24, t.c0, r - 0.27, u, 0xa39b8e); for (const s of [-0.53, 0.53]) { box("steel", 0.07, 0.15, len, t.c0 + s, r - 0.1, mid, 0xb8a898); box("darksteel", 0.14, 0.03, len, t.c0 + s, r - 0.18, mid); }
    box("darksteel", 0.03, 0.03, len, t.c0, r + 4.9, mid); box("darksteel", 0.02, 0.02, len, t.c0, r + 5.5, mid); for (let u = a + 2; u < b; u += 9) box("darksteel", 0.02, 0.6, 0.02, t.c0, r + 5.2, u);
  }
  const saloonUv = () => P("saloon", 120, 176, (g, w, h) => { const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, "#fffaf0"); q.addColorStop(0.6, "#e6dfd0"); q.addColorStop(1, "#9a948a"); g.fillStyle = q; g.fillRect(0, 0, w, h); g.fillStyle = "#cfe0e8"; g.fillRect(w * 0.14, h * 0.24, w * 0.72, h * 0.26); g.fillStyle = "#f6f2e8"; g.fillRect(w * 0.48, h * 0.24, w * 0.04, h * 0.26); g.fillStyle = "#2f7a52"; g.fillRect(0, h * 0.56, w, h * 0.2); g.fillStyle = "#256043"; for (let i = 1; i < 5; i++) g.fillRect(w * i / 5, h * 0.56, 2, h * 0.2); g.strokeStyle = "#d8dce0"; g.lineWidth = 4; g.beginPath(); g.moveTo(w * 0.3, 0); g.lineTo(w * 0.3, h); g.moveTo(0, h * 0.12); g.lineTo(w, h * 0.12); g.stroke(); g.fillStyle = "#fff"; for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(w * (0.45 + i * 0.15), h * 0.2, 5, 0, 7); g.strokeStyle = "#f4f4f0"; g.lineWidth = 3; g.stroke(); } });
  const _M = new T.Matrix4(), _p = new T.Vector3(), _q = new T.Quaternion(), _s = new T.Vector3(1, 1, 1), _up = new T.Vector3(0, 1, 0);
  function trainsStart(R) {
    const F = window.foundry, TS = R.trainsOn = { models: {}, boards: null }; if (F && F.load) [...new Set(R.tracks.flatMap(t => [TK[t.kind].end, TK[t.kind].mid]))].forEach(id => {
      const cap = R.tracks.reduce((a, t) => a + t.cars.filter(c => TK[t.kind][c.end ? "end" : "mid"] === id).length, 0); if (!cap) return;
      F.load(id).then(m => { if (R.dead) return; TS.models[id] = { lods: m.lods.map(parts => parts.map(pt => { const im = new T.InstancedMesh(pt.geometry, pt.material, cap); im.count = 0; im.frustumCulled = false; im.castShadow = false; im.receiveShadow = true; im.userData.shDry = true; im.userData.shared = true; R.group.add(im); return im; })) }; }).catch(e => M.errors.push("train " + id + " " + (e.message || e)));
    });
    // the doors: the lit saloon seen through them, and the platform gates' sliding leaves
    const N = R.tracks.reduce((a, t) => a + t.doors.length, 0), uv = R.saloon, g = new T.PlaneGeometry(1, 1), U = g.attributes.uv; for (let i = 0; i < U.count; i++) U.setXY(i, uv[0] + (uv[2] - uv[0]) * U.getX(i), uv[1] + (uv[3] - uv[1]) * U.getY(i));
    const white = gg => { gg.setAttribute("color", new T.BufferAttribute(new Float32Array(gg.attributes.position.count * 3).fill(1), 3)); return gg; }, glow = SR.mat("goodslit").clone(); glow.map = glow.emissiveMap = uv.own.tex; glow.emissiveIntensity = 0.3; glow.userData = { shDry: true, pbrDone: true }; R.owned.push(glow);
    TS.door = new T.InstancedMesh(white(g), glow, N); TS.leaf = new T.InstancedMesh(white(new T.BoxGeometry(1, 1, 1)), SR.mat("steel"), N * 2); [TS.door, TS.leaf].forEach(m => { m.frustumCulled = false; m.userData.shDry = true; m.receiveShadow = true; R.group.add(m); });
    R.tracks.forEach(t => { t.dirty = true; });
  }
  const A_OUT = 0.9, A_IN = 1.3;
  function trainsTick(R, dt) {
    if (!R.trainsOn) trainsStart(R); const TS = R.trainsOn, here = [camera.position.x - R.ox, camera.position.y - interior.floorY, camera.position.z - R.oz]; let moved = false;
    for (const t of R.tracks) {
      t.t += dt; const was = t.open;
      if (t.phase === "in") { const shut = t.hold - t.t; t.open = clamp(Math.min(t.t / 1.6, shut / 1.6), 0, 1); if (shut < 5.5 && !t.rang) { t.rang = true; melody(R, t); } if (t.hold - t.t <= -1 && !(R.held === t)) { t.phase = "out"; t.t = 0; t.rang = false; } else if (shut <= 1.6 && R.held === t) { t.hold += 4; } }
      else if (t.phase === "out") { t.open = 0; const s = 0.5 * A_OUT * t.t * t.t; t.off = t.to * s; moved = true; if (s > 170) { t.phase = "away"; t.t = 0; t.wait = 5 + R.rnd() * 14; t.off = 999; } }
      else if (t.phase === "away") { if (t.t > t.wait) { t.phase = "arr"; t.t = 0; t.turn = (t.turn || 0) + 1; } }
      else { const Tm = Math.sqrt(2 * 170 / A_IN), k = Math.max(0, Tm - t.t); t.off = -t.from * 0.5 * A_IN * k * k; moved = true; if (k <= 0) { t.phase = "in"; t.t = 0; t.off = 0; t.hold = 28 + R.rnd() * 34; t.arrived = true; } }
      if (was !== t.open) t.dirty = true;
    }
    TS.age = (TS.age || 0) + dt; if (moved || TS.age > 0.4 || !TS.set) {
      TS.age = 0; const cnt = {}, le = lean(); let all = true;
      for (const t of R.tracks) { const k = TK[t.kind]; for (const c of t.cars) { const id = c.end ? k.end : k.mid, m = TS.models[id]; if (!m) { all = false; continue; } if (t.off > 200) continue; const X = t.ax === "x", u = c.u + t.off; _p.set(X ? u : t.c0, t.y - 1.15, X ? t.c0 : u); const near = Math.hypot(_p.x - here[0], _p.y - here[1], _p.z - here[2]), lod = Math.min(m.lods.length - 1, near > (le ? 26 : 46) ? 2 : near > 13 || tier() !== "ultra" ? 1 : 0), key = id + lod; _q.setFromAxisAngle(_up, (X ? PI / 2 : 0) + (c.flip ? PI : 0)); _M.compose(_p, _q, _s); const i = cnt[key] = (cnt[key] || 0) + 1; for (const im of m.lods[lod]) im.setMatrixAt(i - 1, _M); } }
      Object.keys(TS.models).forEach(id => TS.models[id].lods.forEach((ims, l) => ims.forEach(im => { im.count = cnt[id + l] || 0; im.visible = im.count > 0; im.instanceMatrix.needsUpdate = true; }))); TS.set = all;
    }
    let i = 0; for (const t of R.tracks) { if (!t.dirty) { i += t.doors.length; continue; } t.dirty = false; const X = t.ax === "x", o = t.open, ry = X ? (t.dir > 0 ? PI : 0) : -t.dir * PI / 2, half = TK[t.kind].half, skin = t.c0 - t.dir * (half + 0.03), e = t.edge - t.dir * 0.3;
      for (const d of t.doors) { _q.setFromAxisAngle(_up, ry); _p.set(X ? d : skin, t.y + 0.95, X ? skin : d); _M.compose(_p, _q, new T.Vector3(Math.max(0.001, 1.28 * o), 1.9, 1)); TS.door.setMatrixAt(i, _M); for (const s of [-1, 1]) { const u = d + s * (0.5 + 0.92 * o); _p.set(X ? u : e, t.y + 0.6, X ? e : u); _M.compose(_p, _q, new T.Vector3(1.0, 1.06, 0.05)); TS.leaf.setMatrixAt(i * 2 + (s > 0 ? 1 : 0), _M); } i++; } TS.door.instanceMatrix.needsUpdate = TS.leaf.instanceMatrix.needsUpdate = true; }
  }
  // the tune before the doors close: our own few notes for each platform
  const TUNES = [[0, 4, 7, 12, 11, 7], [7, 4, 9, 7, 12], [0, 2, 4, 7, 9, 12, 7], [12, 9, 7, 4, 7]];
  function melody(R, t) {
    try { const px = player.pos.x - R.ox, pz = player.pos.z - R.oz; if (!interior.active || interior.room !== R || Math.abs((R.curY || 0) - t.y) > 1 || Math.abs((t.ax === "x" ? pz : px) - t.edge) > 14 || typeof sound !== "object" || !sound.ctx || !sound.master) return;
      const c = sound.ctx, n = TUNES[(+t.num || 0) % 4]; n.forEach((s, i) => { const o = c.createOscillator(), g = c.createGain(), at = c.currentTime + 0.05 + i * 0.3; o.type = "triangle"; o.frequency.value = 523.25 * Math.pow(2, s / 12); g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(0.05, at + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.55); o.connect(g); g.connect(sound.master); o.start(at); o.stop(at + 0.6); }); } catch (e) { /* no audio */ }
  }
  // where each track's train goes: the real timetable of this station. The boards over the platforms read from the same list
  function timetable(R) {
    const now = typeof gameMinutes === "function" ? Math.floor(gameMinutes()) : 480; const own = interior.active && interior.room === R && interior.shop && interior.shop.stationRef || R.stationRef, turn = R.tracks.reduce((a, t) => a * 3 + (t.turn || 0), now) + (own && own.centre ? own.centre[0] : 0); if (R.ttAt === turn) return; R.ttAt = turn;   // (two stations of one name share a room)
    let l = []; try { if (typeof rail === "object" && rail.ready && typeof railDestinations === "function") l = railDestinations(own || undefined, 24); } catch (e) { l = []; }
    const fast = l.filter(d => d.kind === "shinkansen"), slow = l.filter(d => d.kind !== "shinkansen"), ct = R.tracks.filter(t => t.kind === "commuter"), sk = R.tracks.filter(t => t.kind === "shinkansen"), give = (ts, ds) => ts.forEach((t, i) => { t.dests = ds.filter((d, j) => j % ts.length === i); if (!t.dests.length && ds.length) t.dests = [ds[i % ds.length]]; if (t.dests.length > 1) { const k = (t.turn || 0) % t.dests.length; t.dests = t.dests.slice(k).concat(t.dests.slice(0, k)); } t.d = t.dests[0] || null; });
    if (sk.length) { give(ct, slow); give(sk, fast); } else { give(ct.filter(t => !t.far), slow.concat(fast)); give(ct.filter(t => t.far), slow.concat(fast).reverse()); }   // (a platform across the tracks only shows its trains) if (!R.ttBoard) return;
    const g = R.ttBoard.c.getContext("2d"), W = 1024, n = Math.max(1, R.tracks.length), H = R.ttBoard.c.height / n, hh = m => String(Math.floor(m / 60) % 24).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");
    R.tracks.forEach((t, i) => { const y = i * H; g.fillStyle = "#0b0e10"; g.fillRect(0, y, W, H); g.fillStyle = t.c; g.fillRect(0, y, H, H); g.fillStyle = dark(t.c) ? "#fff" : "#111"; g.textAlign = "center"; g.textBaseline = "middle"; g.font = "800 " + H * 0.7 + "px " + BODY; g.fillText(t.num, H / 2, y + H * 0.54); g.textAlign = "left"; for (let k = 0; k < 2; k++) { const d = t.dests[k % Math.max(1, t.dests.length)], Y = y + H * (k ? 0.75 : 0.29); g.font = "700 " + H * 0.34 + "px " + BODY; g.fillStyle = k ? "#5fd08a" : "#ff9a3c"; g.fillText(d ? (d.kind === "shinkansen" ? "新幹線" : k ? "普通" : "快速") : "回送", H * 1.25, Y); g.fillStyle = "#f4f4ee"; g.fillText(d ? hh(now + 2 + i % 3 + k * 6) : "--:--", H * 2.7, Y); g.fillStyle = "#ffd27a"; g.fillText(d ? d.name : "Not in service", H * 4.0, Y, W - H * 4.2); } }); R.ttBoard.needsUpdate = true;
  }
  function ttBoards(R, list) {                                 // list: [x, y, z, ry, track index, w]; all of them one mesh
    const c = document.createElement("canvas"); c.width = 1024; c.height = 128 * R.tracks.length; const t = new T.CanvasTexture(c); t.c = c; t.encoding = T.sRGBEncoding; t.anisotropy = 4; R.ttBoard = t; const B = new SM.Batch(), n = R.tracks.length;
    list.forEach(q => { const w = q[5] || 3.2, h = w / 8, uv = SM.signed([0, 1 - (q[4] + 1) / n, 1, 1 - q[4] / n]); B.push(q[0], q[1], q[2], q[3]); B.quad("x", w, h, 0, 0, 0.085, uv); B.quad("x", w, h, 0, 0, -0.085, uv, { ry: PI }); B.pop(); });
    const m = SR.mat("goodslit").clone(); m.map = m.emissiveMap = t; m.emissiveIntensity = 1; m.userData = { shDry: true, pbrDone: true }; B.matOf = () => m; B.build(R.group, "platform boards"); R.owned.push(m, t);
  }

  // ---- getting on ---------------------------------------------------------------------------------------------------------------------------------
  function trackSpots(R) {
    R.tracks.forEach(t => { if (t.far) return; t.doors.forEach(d => { const a = t.edge - t.dir * 0.95, sp = { x: t.ax === "x" ? d : a, z: t.ax === "x" ? a : d, y: t.y, act: "rideFrom", track: t, when: () => t.phase === "in" && t.open > 0.6 && !!t.d }; Object.defineProperty(sp, "label", { get: () => "get on for " + want(t).name }); R.spots.push(sp); }); });
  }
  const ticket = () => { const S = window.seamless, k = S && S.ticket, s = interior.shop || {}; return k && k.from === ((s.stationRef && s.stationRef.name) || s.name || "") ? k.d : null; };
  const want = t => { const k = ticket(); return (k && t.dests.find(d => d.name === k.name)) || t.d; };
  K.wrap("interiorSpotAct", orig => function (sp) {
    if (!sp || sp.act !== "rideFrom") return orig.apply(this, arguments);
    const t = sp.track, R = t.R, k = ticket(); sp.cool = clock + 2; if (R.leaving) return;
    if (k && !t.dests.some(d => d.name === k.name)) { const o = R.tracks.find(q => (q.dests || []).some(d => d.name === k.name)); say("Your ticket is for " + k.name + (o ? ". That train leaves from platform " + o.num + "." : "."), 4); return; }
    const d = want(t); if (!d || !window.seamless || !seamless.ride) return; R.leaving = true; R.held = t; player.speed = 0; const fade = document.getElementById("fade"); if (fade) fade.style.opacity = "1";
    setTimeout(() => { R.leaving = false; R.held = null; try { if (interior.active && interior.room === R) seamless.ride(d); } catch (e) { M.errors.push("ride " + e); console.warn("[StationCity] ride", e); } setTimeout(() => { if (fade) fade.style.opacity = "0"; }, 250); }, 550);
  });
  // stepping off a train at one of these stations: onto the platform inside, next to the train (seamless asks, when it walks you in)
  M.arrive = (R, kind) => { if (!R || !R.tracks || !R.tracks.length) return null; const l = R.tracks.filter(t => !t.far && (!kind || t.kind === kind)), t = l[0] || R.tracks.find(q => !q.far), d = t.doors[Math.floor(t.doors.length / 3)], a = t.edge - t.dir * 1.7; t.phase = "in"; t.t = 2; t.off = 0; t.hold = 14; t.open = 1; t.dirty = true; if (R.trainsOn) R.trainsOn.set = false; return { x: t.ax === "x" ? d : a, z: t.ax === "x" ? a : d, y: t.y, yaw: t.ax === "x" ? (t.dir > 0 ? PI : 0) : -t.dir * PI / 2, num: t.num }; };

  // ---- people --------------------------------------------------------------------------------------------------------------------------------------
  // Every floor is a grid of half-metre cells; a walk is the shortest way over it, pulled straight, and floors join at the stairs and escalators.
  const CELL = 0.4;
  function nav(R, lv) {
    const L = R.lv[lv], nx = Math.floor(R.W / CELL), nz = Math.floor(R.D / CELL), g = new Uint8Array(nx * nz).fill(1), put = (x0, x1, z0, z1, pad, v) => { const a = Math.max(0, Math.floor((x0 - pad + R.W / 2) / CELL + 0.5)), b = Math.min(nx, Math.floor((x1 + pad + R.W / 2) / CELL + 0.5)), c = Math.max(0, Math.floor((z0 - pad + R.D / 2) / CELL + 0.5)), d = Math.min(nz, Math.floor((z1 + pad + R.D / 2) / CELL + 0.5)); for (let j = c; j < d; j++) for (let i = a; i < b; i++) g[j * nx + i] = v; };
    L.cols.forEach(c => { if (!c.gate) put(c.x0, c.x1, c.z0, c.z1, 0.2, 0); }); L.holes.concat(L.keep || []).forEach(h => put(h.x0, h.x1, h.z0, h.z1, 0.25, 0)); R.ramps.forEach(r => { const lo = Math.min(r.ya, r.yb), hi = Math.max(r.ya, r.yb); if (L.y > lo - 0.1 && L.y < hi + 0.1) put(r.x0, r.x1, Math.min(r.z0, r.z1), Math.max(r.z0, r.z1), 0.3, 0); });
    return (L.nav = { nx, nz, g, from: new Int32Array(nx * nz), q: new Int32Array(nx * nz) });
  }
  function way(R, lv, x0, z0, x1, z1) {
    const G = R.lv[lv].nav || nav(R, lv), { nx, nz, g, from, q } = G, cell = (x, z) => { const a = Math.floor((x + R.W / 2) / CELL), b = Math.floor((z + R.D / 2) / CELL); for (let r = 0; r < 5; r++) { let best = -1, bd = 1e9; for (let j = b - r; j <= b + r; j++) for (let i = a - r; i <= a + r; i++) { if (i < 0 || j < 0 || i >= nx || j >= nz || !g[j * nx + i]) continue; const e = (i - a) * (i - a) + (j - b) * (j - b); if (e < bd) { bd = e; best = j * nx + i; } } if (best >= 0) return best; } return -1; };
    const A = cell(x0, z0), Z = cell(x1, z1); if (A < 0 || Z < 0) return null; from.fill(-1); from[Z] = Z; let h = 0, n = 0; q[n++] = Z;
    while (h < n && from[A] < 0) { const c = q[h++], i = c % nx, j = (c / nx) | 0, l = i > 0 && g[c - 1], r = i < nx - 1 && g[c + 1], u = j > 0 && g[c - nx], d = j < nz - 1 && g[c + nx]; if (l && from[c - 1] < 0) { from[c - 1] = c; q[n++] = c - 1; } if (r && from[c + 1] < 0) { from[c + 1] = c; q[n++] = c + 1; } if (u && from[c - nx] < 0) { from[c - nx] = c; q[n++] = c - nx; } if (d && from[c + nx] < 0) { from[c + nx] = c; q[n++] = c + nx; } if (l && u && g[c - nx - 1] && from[c - nx - 1] < 0) { from[c - nx - 1] = c; q[n++] = c - nx - 1; } if (r && u && g[c - nx + 1] && from[c - nx + 1] < 0) { from[c - nx + 1] = c; q[n++] = c - nx + 1; } if (l && d && g[c + nx - 1] && from[c + nx - 1] < 0) { from[c + nx - 1] = c; q[n++] = c + nx - 1; } if (r && d && g[c + nx + 1] && from[c + nx + 1] < 0) { from[c + nx + 1] = c; q[n++] = c + nx + 1; } }
    if (from[A] < 0) return null; const pts = []; for (let c = A; c !== Z; c = from[c]) pts.push([(c % nx + 0.5) * CELL - R.W / 2, (((c / nx) | 0) + 0.5) * CELL - R.D / 2]); pts.push([x1, z1]);
    const clear = (a, b) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), m = Math.ceil(L / 0.2); for (let i = 1; i < m; i++) { const u = Math.floor((a[0] + (b[0] - a[0]) * i / m + R.W / 2) / CELL), v = Math.floor((a[1] + (b[1] - a[1]) * i / m + R.D / 2) / CELL); if (u < 0 || v < 0 || u >= nx || v >= nz || !g[v * nx + u]) return false; } return true; };
    const out = []; let p = [x0, z0], i = 0; while (i < pts.length) { let k = i, st = 32; for (let t = Math.min(pts.length - 1, i + 60); t > i; t -= Math.max(1, st >>= 1)) if (clear(p, pts[t])) { k = t; break; } out.push({ x: pts[k][0], z: pts[k][1] }); p = pts[k]; i = k + 1; } return out;
  }
  M.way = way;
  // from one floor to another: the flight that goes there, and the walk to it
  function journey(R, lv, x, z, to, tx, tz) {
    let path = [], guard = 0; while (lv !== to && guard++ < 4) {
      const dir = Math.sign(R.lv[to].y - R.lv[lv].y), y = R.lv[lv].y, y2 = R.lv[lv + dir].y, l = R.ramps.filter(r => { const a = Math.abs(r.ya - y) < 0.1 && Math.abs(r.yb - y2) < 0.1, b = Math.abs(r.yb - y) < 0.1 && Math.abs(r.ya - y2) < 0.1; if (!a && !b) return false; return !r.conv || (r.conv === Math.sign(r.z1 - r.z0)) === a; }); if (!l.length) return null;
      const r = l.find(q => q.conv && R.rnd() < 0.8) || l[Math.floor(R.rnd() * l.length)], a = Math.abs(r.ya - y) < 0.1, zs = a ? r.z0 : r.z1, ze = a ? r.z1 : r.z0, o = Math.sign(zs - ze), rx = r.conv ? r.x - 0.18 : r.x0 + 0.35 + R.rnd() * Math.max(0.1, r.x1 - r.x0 - 0.7), w = way(R, lv, x, z, rx, zs + o * 0.9); if (!w) return null;
      path = path.concat(w, [{ x: rx, z: zs, ramp: r }, { x: rx, z: ze, end: true, lv: lv + dir }, { x: rx, z: ze - o * 0.9 }]); lv += dir; x = rx; z = ze - o * 0.9;
    }
    const w = way(R, lv, x, z, tx, tz); return w ? path.concat(w) : null;
  }
  M.journey = journey;
  const COUNT = { ultra: [120, 52], high: [92, 42], medium: [50, 24], low: [24, 12] };
  const has = (f, n, e) => f.acts[n] ? n : e || "idle";
  function begin(R) {
    if (typeof pplLib !== "object" || !pplLib.ready || !pplLib.ready.length || typeof pplFigure !== "function") return;
    const c = COUNT[tier()] || COUNT.high; let n = Math.round(c[R.central || R.busy ? 0 : 1] * (R.busy || 1)); if (window.GPU_GUARD && GPU_GUARD.on) n = Math.min(n, R.central || R.busy ? 26 : 12); const r = R.rnd, W = R.folk = []; R.todo = [];
    const add = (o, biz) => R.todo.push([o, biz]), fl = R.floors;
    // staff, a share on every floor; then people sitting and eating; then those who walk
    fl.forEach((f, lv) => { const l = f.staffAt.slice().sort(() => r() - 0.5), m = Math.ceil(n * (lv === 1 ? 0.1 : 0.11)); l.slice(0, m).forEach(q => { q.taken = true; add({ staff: true, at: q, lv, x: q.x, z: q.z, yaw: q.yaw, t: r() * 6, c: q.c, chef: q.chef }, true); }); const s = f.diners.slice().sort(() => r() - 0.5); s.slice(0, Math.ceil(n * (lv === 2 ? 0.13 : 0.08))).forEach(q => { q.taken = true; add({ sit: true, at: q, lv, x: q.x, z: q.z, yaw: q.yaw, lift: q.y || 0, read: q.read, t: r() * 8 }); }); });
    const walk = Math.round(n * 0.56); for (let i = 0; i < walk; i++) { const role = i % 5 < 2 ? "go" : i % 5 === 2 ? "come" : "shop"; add({ role, sp: 1.1 + r() * 0.45, t: r() * 2, first: true }, role !== "shop" && r() < 0.7); }
    R.tracks.forEach(t => { if (t.far) for (let i = 0; i < Math.round(n * 0.1); i++) { const d = t.doors[i % t.doors.length]; add({ staff: true, still: true, lv: t.lv, x: d + (r() - 0.5) * 1.2, z: t.edge - t.dir * (1.5 + (i % 2) * 0.8), yaw: t.dir > 0 ? 0 : PI, t: r() * 6 }, r() < 0.6); } });
  }
  function spawn(R, o, biz) {
    const fig = SR.someone(!!biz), w = Object.assign({ f: fig, x: 0, z: 0, y: 0, yaw: 0, path: [] }, o); R.group.add(fig.holder); fig.holder.userData.stationFolk = true;
    if (w.sit) { w.y = R.lv[w.lv].y + w.lift; pedPlay(fig, has(fig, w.read ? "sit" : "dine", "sit"), 0); } else if (w.staff) { w.y = R.lv[w.lv].y; pedPlay(fig, "idle", 0); if (!w.still) SR.uniform(fig, w.c || "#15894f", w.chef); } else { place(R, w); pedPlay(fig, "idle", 0); }
    fig.holder.position.set(w.x, w.y, w.z); fig.holder.rotation.y = w.yaw; if (R.dress) R.dress(w, fig); R.folk.push(w); SM.people++;
  }
  // people gather where the player is: most of the stops they pick are on the player's floor, and the nearer of a few
  const hereIs = R => { const on = interior.active && interior.room === R, y = on ? R.curY || 0 : 6; let lv = 0; R.lv.forEach((l, i) => { if (Math.abs(l.y - y) < Math.abs(R.lv[lv].y - y)) lv = i; }); return { lv, x: (on ? player.pos.x : camera.position.x) - R.ox, z: (on ? player.pos.z : camera.position.z) - R.oz }; };
  const nearer = (R, n, pick) => { const h = R.here || (R.here = hereIs(R)); let best = null, bd = 1e9; for (let i = 0; i < n; i++) { const p = pick(); if (!p) continue; const d = Math.abs(Math.hypot(p.x - h.x, p.z - h.z) - 7); if (d < bd) { bd = d; best = p; } } return best; };
  const floorOf = R => { const h = R.here || (R.here = hereIs(R)); return R.rnd() < 0.6 ? h.lv : Math.floor(R.rnd() * R.floors.length); };
  const spotOn = (R, lv) => { const l = R.floors[lv].posts, h = R.here || (R.here = hereIs(R)); return l.length ? nearer(R, h.lv === lv ? 4 : 1, () => l[Math.floor(R.rnd() * l.length)]) : null; };
  const waitAt = (R, t) => { const d = t.doors[Math.floor(R.rnd() * t.doors.length)], k = t.queue = (t.queue || 0) + 1, a = t.edge - t.dir * (1.5 + (k % 3) * 0.75), u = d + (k % 2 ? 1 : -1) * 0.45; return t.ax === "x" ? { x: u, z: a, door: d } : { x: a, z: u, door: d }; };
  const nearTracks = R => R.tracks.filter(t => !t.far);
  function place(R, w) {                                       // where someone starts: anywhere along their way the first time, at a door after that
    const r = R.rnd; if (w.first) { w.first = false; const lv = floorOf(R), p = spotOn(R, lv); if (p) { w.lv = lv; w.x = p.x; w.z = p.z; w.yaw = p.yaw; w.y = R.lv[lv].y; return; } }
    // (an airport has more ways in than its front door: game/airport-city.js lists them as R.ins, and its ways out as R.outs)
    const q = R.ins && R.ins[Math.floor(r() * R.ins.length)]; if (q) { w.lv = q.lv; w.x = q.x + (r() - 0.5) * q.w; w.z = q.z; w.y = R.lv[q.lv].y; w.yaw = q.dz > 0 ? 0 : PI; w.step = q.dz; return; }
    w.lv = 0; w.x = (r() - 0.5) * (R.doorW - 1.2); w.z = R.D / 2 - 0.6; w.y = 0; w.yaw = PI; w.step = -2.4;
  }
  function goal(R, w) {
    const r = R.rnd, N = nearTracks(R); let to = null; w.then = null;
    const O = R.outs && R.outs.filter(q => (q.role || w.role) === w.role); if (O && O.length && w.seen > 1) { const q = O[Math.floor(r() * O.length)]; to = { lv: q.lv, x: q.x + (r() - 0.5) * q.w, z: q.z }; w.then = "out"; }
    else if (w.role === "come" && w.seen > 1) { to = { lv: 0, x: (r() - 0.5) * (R.doorW - 1.4), z: R.D / 2 - 0.6 }; w.then = "out"; }
    else if (w.role === "go" && (w.seen > 0 || r() < 0.55) && N.length) { const t = N[Math.floor(r() * N.length)], q = nearer(R, 4, () => { const k = N[Math.floor(r() * N.length)], a = waitAt(R, k); a.track = k; return a; }), p = r() < 0.7 ? q : waitAt(R, t); const k = p.track || t; to = { lv: k.lv, x: p.x, z: p.z, yaw: k.ax === "x" ? (k.dir > 0 ? 0 : PI) : k.dir * PI / 2 }; w.then = "board"; w.track = k; w.door = p.door; }
    else { const lv = r() < (w.role === "shop" ? 0.72 : 1) ? w.lv : floorOf(R), p = spotOn(R, lv); if (p) to = { lv, x: p.x, z: p.z, yaw: p.yaw }; }
    w.seen = (w.seen || 0) + 1; if (!to) { w.t = 3; return; } const path = journey(R, w.lv, w.x, w.z, to.lv, to.x, to.z); if (!path) { w.then = null; w.t = 1.5; M.lost = (M.lost || 0) + 1; return; } w.path = path; w.end = to.yaw; pedPlay(w.f, "walk", 0.25, w.sp / (typeof WALK_SPEED === "number" ? WALK_SPEED : 1.4));
  }
  // Nobody is wasted on a floor the player cannot see: someone out of sight is moved to a place nearer by that is out of sight too (behind the
  // camera, or far off down the hall), so a hall this size is busy wherever you stand in it.
  const _d = new T.Vector3();
  function bringNear(R, w) {
    const h = R.here, ok = q => { const dx = q.x - h.x, dz = q.z - h.z, d = Math.hypot(dx, dz); if (d > 40 || d < 5) return false; return d > 27 || (dx * _d.x + dz * _d.z) / d < 0.2; }; camera.getWorldDirection(_d); _d.y = 0; _d.normalize();
    const list = w.staff ? R.floors[h.lv].staffAt : w.sit ? R.floors[h.lv].diners : R.floors[h.lv].posts; let q = null; for (let i = 0; i < 12; i++) { const c = list[Math.floor(R.rnd() * list.length)]; if (c && !c.taken && (!w.staff || !c.chef === !w.chef) && ok(c) && (!q || Math.hypot(c.x - h.x, c.z - h.z) < Math.hypot(q.x - h.x, q.z - h.z))) q = c; } if (!q) return false;
    w.lv = h.lv; w.x = q.x; w.z = q.z; w.yaw = q.yaw; w.y = R.lv[h.lv].y + (w.sit ? q.y || 0 : 0); w.path = []; w.ride = null; w.then = null; w.t = R.rnd() * 3; w.far = 0;
    if (w.at) { w.at.taken = false; w.at = q; q.taken = true; w.read = q.read; } if (w.staff) pedPlay(w.f, "idle", 0); else if (w.sit) pedPlay(w.f, has(w.f, q.read ? "sit" : "dine", "sit"), 0); else pedPlay(w.f, "idle", 0);
    w.f.holder.position.set(w.x, w.y, w.z); w.f.holder.rotation.y = w.yaw; return true;
  }
  function crowd(R, dt) {
    if (!R.folk) { begin(R); if (!R.folk) return; } for (let k = 0; k < 2 && R.todo.length; k++) { const q = R.todo.shift(); spawn(R, q[0], q[1]); }
    const inside = interior.active && interior.room === R, vx = (inside ? player.pos.x : camera.position.x) - R.ox, vz = (inside ? player.pos.z : camera.position.z) - R.oz, vy = inside ? R.curY || 0 : camera.position.y - interior.floorY - 2; R.here = hereIs(R); let plans = 2, moves = 1, turns = (a, b, k) => { let d = b - a; d = Math.atan2(Math.sin(d), Math.cos(d)); return a + d * k; };
    for (const w of R.folk) {
      if (w.hold) { w.f.mixer.update(dt); continue; }   // talking to Seiko (talk.js)
      const dist = Math.hypot(w.x - vx, w.z - vz), dy = Math.abs(w.y - vy), seen = !w.gone && (dy < 3 ? dist < 62 : dy < 7.5 && dist < 30); if (w.f.holder.visible !== seen) w.f.holder.visible = seen;
      w.acc = (w.acc || 0) + dt; if (w.acc < (!seen ? 0.25 : dist > 24 ? 0.066 : dist > 11 ? 0.033 : 0)) continue; const st = w.acc; w.acc = 0; w.far = seen && dist < 45 ? 0 : (w.far || 0) + st; if (w.far > 2.5 && moves > 0 && !w.gone && !w.still) { moves--; if (bringNear(R, w)) continue; w.far = 1; } if (seen) w.f.mixer.update(st);
      if (w.sit || w.staff) { w.t -= st; if (w.t <= 0) { w.t = 4 + R.rnd() * 8; const a = w.sit ? (w.read ? ["sit"] : ["dine", "sit", "dine"]) : w.still ? ["idle", "folded", "browse"] : ["idle", "browse", "reach", "bow"]; if (seen) pedPlay(w.f, has(w.f, a[Math.floor(R.rnd() * a.length)], w.sit ? "sit" : "idle"), 0.5); } continue; }
      if (w.gone) { w.t -= st; if (w.t > 0) continue; if (w.from) { const t = w.from; if (t.phase !== "in" || t.open < 0.9) { w.t = 1; continue; } const d = t.doors[Math.floor(R.rnd() * t.doors.length)], a = t.edge + t.dir * 0.1, b = t.edge - t.dir * 2.2; w.lv = t.lv; w.y = t.y; if (t.ax === "x") { w.x = d; w.z = a; w.path = [{ x: d, z: b }]; } else { w.x = a; w.z = d; w.path = [{ x: b, z: d }]; } w.from = null; w.role = "come"; w.seen = 1; w.then = null; w.end = undefined; } else { place(R, w); w.path = [{ x: w.x, z: w.z + w.step }]; w.end = undefined; w.role = R.rnd() < 0.6 ? "go" : "shop"; w.seen = 0; w.then = null; } w.gone = false; w.t = 0; pedPlay(w.f, "walk", 0.1, w.sp / 1.4); }
      if (w.path.length) {
        const p = w.path[0], ride = w.ride && w.ride.conv, v = ride ? 0.62 : w.ride ? 0.8 : w.sp, dx = p.x - w.x, dz = p.z - w.z, d = Math.hypot(dx, dz), mv = Math.min(d, v * st); let nx = d > 1e-4 ? w.x + dx / d * mv : w.x, nz = d > 1e-4 ? w.z + dz / d * mv : w.z;
        if (inside && dy < 1.5 && !w.ride) { let e = Math.hypot(nx - vx, nz - vz); if (e < 0.75 && e < dist && d > 0.01) { const ux = dx / d, uz = dz / d, sd = (vx - w.x) * uz - (vz - w.z) * ux > 0 ? -1 : 1, sx = w.x + uz * sd * mv, sz = w.z - ux * sd * mv, G = R.lv[w.lv].nav; if (G && G.g[Math.floor((sz + R.D / 2) / CELL) * G.nx + Math.floor((sx + R.W / 2) / CELL)]) { nx = sx; nz = sz; e = 9; } }   // round whoever is in the way
          if (e < 0.62 && e < dist) { w.held = (w.held || 0) + st; if (w.f.clip !== "idle") pedPlay(w.f, "idle", 0.2); if (w.held > 2) { w.held = 0; w.path = []; w.then = null; w.t = 0.3; } continue; } } w.held = 0;
        if (!w.ride && seen && dist < 24 && d > 0.9) for (const o of R.folk) { if (o === w || o.gone || o.ride || Math.abs(o.y - w.y) > 1) continue; const ex = nx - o.x, ez = nz - o.z, e = ex * ex + ez * ez; if (e > 0.3 || e < 1e-6) continue; const q = Math.sqrt(e), k = (0.55 - q) * Math.min(1, st * 6) / q, sx = nx + ex * k - ez * k * 0.8, sz = nz + ez * k + ex * k * 0.8, G = R.lv[w.lv].nav; if (G && G.g[Math.floor((sz + R.D / 2) / CELL) * G.nx + Math.floor((sx + R.W / 2) / CELL)]) { nx = sx; nz = sz; } }
        w.x = nx; w.z = nz; if (!ride && w.f.clip !== "walk") pedPlay(w.f, "walk", 0.2, w.sp / 1.4); if (d > 0.02) w.yaw = turns(w.yaw, Math.atan2(dx, dz), Math.min(1, st * 9)); w.y = w.ride ? K.rampY(w.ride, w.z) : R.lv[w.lv].y;
        if (d - mv < 0.06) { w.path.shift(); if (p.ramp) { w.ride = p.ramp; if (p.ramp.conv) pedPlay(w.f, "idle", 0.3); } else if (p.end) { w.ride = null; w.lv = p.lv; } if (!w.path.length) { if (w.then === "out") { w.gone = true; w.t = 3 + R.rnd() * 9; w.from = null; } else if (w.then === "in") { w.gone = true; w.from = w.track; w.t = 20 + R.rnd() * 30; w.then = null; } else { w.t = w.then === "board" ? 0.5 : w.end === undefined ? 0 : 4 + R.rnd() * 11; if (w.end !== undefined) pedPlay(w.f, w.then ? has(w.f, R.rnd() < 0.4 ? "folded" : "idle") : has(w.f, R.rnd() < 0.5 ? "browse" : R.rnd() < 0.4 ? "reach" : "idle"), 0.35); } } }
      } else {
        if (w.end !== undefined) w.yaw = turns(w.yaw, w.end, Math.min(1, st * 6)); w.t -= st;
        if (w.then === "board") { const t = w.track; if (t.phase === "in" && t.open >= 0.95 && t.t > 3 + (w.sp - 1.1) * 8 && t.hold - t.t > 5) { const a = t.edge - t.dir * 1.3, b = t.edge + t.dir * 0.12; w.path = t.ax === "x" ? [{ x: w.door, z: a }, { x: w.door, z: b }] : [{ x: a, z: w.door }, { x: b, z: w.door }]; w.then = "in"; } }
        else if (w.t <= 0 && plans > 0) { plans--; goal(R, w); }
      }
      w.f.holder.position.set(w.x, w.y, w.z); w.f.holder.rotation.y = w.yaw;
    }
  }

  // ---- what both kinds of station share ------------------------------------------------------------------------------------------------------------
  function room(s, key, W, D, H, central, st) {
    const R = K.newRoom(s, key, W, D, H, central); R.rnd = rng("station" + key); R.floors = []; R.tracks = []; R.city = true; R.owned = []; R.stationRef = R.stationRef || st || null; R.ownCrowd = (q, dt) => { if (q.tracks.length) { trainsTick(q, dt); timetable(q); } crowd(q, dt); };
    const h = new T.HemisphereLight(0xfff6e8, 0xb99f80, 0.92), k = new T.DirectionalLight(0xffeccf, 0.62), f = new T.DirectionalLight(0xe4edff, 0.24); k.position.set(10, 30, 16); f.position.set(-16, 18, -14); R.group.add(h, k, k.target, f, f.target); return R;
  }
  function gatesRow(F, x0, x1, z, fx0, fx1, c) {
    const R = F.R, at = F.cols.length; K.gates(R, F.B, F.lv, x0, x1, z, fx0, fx1); for (let i = at; i < F.cols.length; i++) if (F.cols[i].x1 - F.cols[i].x0 < 0.3) F.cols[i].gate = true;
    F.B.box("wood", x1 - x0 + 1.2, 0.9, 0.5, (x0 + x1) / 2, F.y + 3.55, z, { c: 0xc69560 }); F.B.box("lum", x1 - x0 + 0.8, 0.05, 0.3, (x0 + x1) / 2, F.y + 3.08, z, { c: 0xfff0d0 }); for (const x of [x0 - 0.4, x1 + 0.4]) { F.B.box("limestone", 0.5, 4, 0.6, x, F.y + 2, z, { c: 0xf6eedd }); F.solid(x - 0.25, x + 0.25, z - 0.3, z + 0.3); }
    const n = Math.max(1, Math.round((x1 - x0) / 7)), w = (x1 - x0) / n; for (let i = 0; i < n; i++) hang(F.B, x0 + w * (i + 0.5), F.y + 3.55, z + 0.27, 0, w - 0.5, 0.66, [{ jp: "改札口", en: "Ticket gates" }, { a: "up" }, { jp: "のりば", en: "Platforms" }], { wall: 1 }), hang(F.B, x0 + w * (i + 0.5), F.y + 3.55, z - 0.27, PI, w - 0.5, 0.66, [{ jp: "出口", en: "Exit", exit: 1 }], { wall: 1 });
  }
  function done(R, zones, name) { zones.forEach(b => b.build(R.group, name)); R.spots.forEach(s => { if (s.ret === undefined) s.ret = 1.9; }); trackSpots(R); const t = R.trackList; if (t) ttBoards(R, t); R.saloon = SR.scope(R.atlas, saloonUv); }
  const batch = () => SR.batch(mat);

  // ---- Tōkonto Central ------------------------------------------------------------------------------------------------------------------------------
  const LINE = ["#8cc63f", "#2a8fd0", "#f08a24", "#15a06a", "#d8473c", "#e8b81e", "#1f4f9e", "#1f4f9e"];
  function central(s, key, st) {
    used = {}; const W = 72, D = 116, R = room(s, key, W, D, 18, true, st), A = R.atlas = SR.ownAtlas(2048, 2304); SIGNS = R.signs = SR.ownAtlas(1664, 2048); return SR.scope(A, () => {
      const root = R.group, B0 = batch(), B1 = batch(), B2 = batch(), BH = batch(), BD = batch(), r = R.rnd; SR.goods();
      const DZ = 47, DOME = { x0: -11, x1: 11, z0: 36, z1: 58 }, HOLE = { x0: -16, x1: 16, z0: 17.2, z1: 30 }, HEADZ = -7.6, END = -57.4, GZ = 8, BACK = -4, GAL = 4;
      const pits = [[5.9, 13.3], [24.8, 32.2], [-13.3, -5.9], [-32.2, -24.8]].map(p => ({ x0: p[0], x1: p[1], z0: -60, z1: HEADZ }));
      R.lv = [{ y: 0, holes: [{ x0: -W / 2, x1: W / 2, z0: -60, z1: BACK }], cols: [] }, { y: 6, holes: [DOME, HOLE].concat(pits), cols: [] }, { y: 12, holes: [DOME, HOLE, { x0: -W / 2, x1: W / 2, z0: -60, z1: GAL }], cols: [] }]; R.clear = 5.1;
      const F0 = new Floor(R, B0, 0, r), F1 = new Floor(R, B1, 1, r), F2 = new Floor(R, B2, 2, r), H1 = new Floor(R, BH, 1, r); R.floors[1] = F1.fake; H1.fake = F1.fake;
      // ---- shell: floors, ceilings, walls
      const shade = (x, z) => { const e = Math.min(1, (Math.abs(Math.abs(x) - 31)) / 3.5), d = Math.hypot(x, z - DZ); return (0.8 + 0.2 * e) * (d < 11 ? 1.06 : 1); };
      sheets(B0, "marble", -31, 31, BACK + 5, 58, 0, [], { light: shade, c: 0xd6e3ff }); sheets(B1, "marble", -31, 31, BACK, 58, 6, [DOME, HOLE], { light: shade, c: 0xd6e3ff });
      const inlay = (B, x0, x1, z0, z1, y, holes) => { for (let x = x0; x <= x1; x += 6.2) sheets(B, "granite", x - 0.22, x + 0.22, z0, z1, y + 0.004, holes, { c: 0xe0c8a8, step: 4 }); for (let z = z1 - 4; z > z0; z -= 6.2) sheets(B, "granite", x0, x1, z - 0.22, z + 0.22, y + 0.005, holes, { c: 0xe0c8a8, step: 4 }); }; inlay(B0, -31, 31, BACK + 5, 58, 0, [DOME]); inlay(B1, -31, 31, BACK, 58, 6, [DOME, HOLE]); sheets(B2, "boards", -31, 31, GAL, 58, 12, [DOME, HOLE], { light: shade, c: 0xf2dcbc });
      slatCeiling(B0, -31, 31, BACK + 5, 58, 5.45, [DOME, HOLE]); ringCeiling(B1, -31, 31, GAL, 58, 11.45, [DOME, HOLE]); coffers(B2, -31, 31, GAL, 58, 17.4, [DOME]);
      [[DOME, B1, 6], [DOME, B2, 12], [HOLE, B1, 6], [HOLE, B2, 12]].forEach(q => slabEdge(q[1], q[0], q[2]));
      for (const sx of [-1, 1]) { B0.box("brick", 0.3, 18.4, 58 - GAL, sx * (W / 2 + 0.1), 9.2, (58 + GAL) / 2, { c: 0xffc4a4 }); BH.box("brick", 0.3, 11.4, GAL + 60, sx * (W / 2 + 0.1), 5.7, (GAL - 60) / 2, { c: 0xffc4a4 }); }
      // line-coloured bands in the floor lead from the dome to the gates
      LINE.slice(0, 6).forEach((c, i) => { const x = -2.25 + i * 0.9; B0.box("plastic", 0.16, 0.01, 5.4, x, 0.006, 33.2, { c: hex(c) }); B1.box("plastic", 0.16, 0.01, 8.2, x, 6.006, 12.9, { c: hex(c) }); });
      // the front: glass, the doors, the name over them
      for (const y of [0, 6, 12]) { K.glassBand(R, B0, "front", -W / 2 + 0.3, W / 2 - 0.3, y + 0.12, y + 5.3, 3, y ? null : (c, bw) => Math.abs(c) < 4.5 + bw / 2 - 0.1); B0.box("limestone", W, 0.72, 0.5, 0, y + 5.72, 57.9, { c: 0xf6eedd }); } for (const x of [-4.6, 4.6]) { B0.box("limestone", 0.6, 5.4, 0.5, x, 2.7, 57.8, { c: 0xf6eedd }); F0.solid(x - 0.3, x + 0.3, 57.4, 58); } B0.box("limestone", 9, 2.5, 0.4, 0, 4.1, 57.85, { c: 0xf6eedd }); hang(B0, 0, 4.0, 57.6, PI, 7, 1.0, [{ jp: "東都駅  丸の前口", en: "Tōkonto Station · Marunomae exit", exit: 1 }], { wall: 1 }); for (const k of [-3.2, -1.1, 1.1, 3.2]) { interiorDoorAdd(R, k, 57.8, PI, 1.02, 1.18); } B0.box("rubber", 8.4, 0.02, 2.6, 0, 0.012, 56.4, { c: 0x4a4540 }); R.doorW = 8;
      // ---- the dome: eight sides, arches on four of them, solid corners between
      const cream = 0xf2dcb4, white = 0xfbf4e6, ap = 11, leg = 6.444, side = 9.112;
      for (const y of [0, 6, 12]) { const h = y ? 5.5 : 5.45, Bd = y === 0 ? B0 : y === 6 ? B1 : B2, F = [F0, F1, F2][y / 6]; [[-ap, DZ, PI / 2], [ap, DZ, PI / 2], [0, DZ - ap, 0]].forEach(q => { const l = y ? [-2.9, 0, 2.9].map(x => ({ x, w: 2.3, s: 2.9 })) : [{ x: 0, w: 6.6, s: 2.05 }]; arches(Bd, "paint", side, h, 0.42, l, q[0], y, q[1], { ry: q[2], c: cream }); const along = q[2] > 0; const post = (a, b) => along ? F.solid(q[0] - 0.25, q[0] + 0.25, DZ + a, DZ + b) : F.solid(a, b, q[1] - 0.25, q[1] + 0.25); post(-side / 2, y ? -side / 2 + 0.5 : -3.3); post(y ? side / 2 - 0.5 : 3.3, side / 2); if (y) { K.balustrade(R, Bd, y / 6, along ? "z" : "x", along ? DZ - side / 2 : -side / 2, along ? DZ + side / 2 : side / 2, along ? q[0] : q[1], []); } });
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const ry = Math.atan2(-sx, -sz), cx = sx * (ap - leg / 2), cz = DZ + sz * (ap - leg / 2); arches(Bd, "paint", side, h + 0.5, 0.3, [{ x: 0, w: 3.0, s: 3.3, y: 1.2 }], cx, y, cz, { ry, c: cream }); Bd.push(cx, y, cz, ry); Bd.box("lum", 3.0, 3.6, 0.04, 0, 3.0, -0.14, { c: y ? 0xffe2b0 : 0xf6d8a4 }); if (y === 0) Bd.quad("goodsglow", 2.5, 3.1, 0, 2.95, -0.1, adUv((sx + 1) + (sz + 1) * 2 + 1, 200, 250)); else { for (const k of [-0.75, 0, 0.75]) Bd.box("wood", 0.07, 3.5, 0.08, k, 3.0, -0.08, { c: 0xfaf3e4 }); for (const k of [2.2, 3.3]) Bd.box("wood", 3.0, 0.07, 0.08, 0, k, -0.08, { c: 0xfaf3e4 }); } for (const k of [-side / 2 + 0.25, side / 2 - 0.25]) { Bd.box("limestone", 0.5, h + 0.5, 0.5, k, (h + 0.5) / 2, 0.1, { c: white }); Bd.box("limestone", 0.68, 0.3, 0.68, k, h - 0.4, 0.1, { c: white }); Bd.box("granite", 0.62, 0.4, 0.62, k, 0.2, 0.1, { c: 0x8a7e70 }); } Bd.pop();
          Bd.box("brick", leg, h + 0.5, 0.3, cx, y + (h + 0.5) / 2, DZ + sz * ap, { c: 0xffc4a4 }); if (y === 0 || sz < 0 || true) Bd.box("brick", 0.3, h + 0.5, leg, sx * ap, y + (h + 0.5) / 2, cz, { c: 0xffc4a4 }); for (let i = 0; i < 8; i++) { const a = ap - leg + i * leg / 8, b = a + leg / 8; F.solid(sx * a, sx * b, DZ + sz * ap, DZ + sz * (ap - (a - ap + leg) - leg / 8 - 0.15)); } F.solid(sx * (ap - leg), sx * (ap + 0.15), DZ + sz * (ap + 0.15), DZ + sz * (ap - 0.1)); F.solid(sx * (ap + 0.15), sx * (ap - 0.1), DZ + sz * ap, DZ + sz * (ap - leg)); } }
      const V = ap / Math.cos(PI / 8), pt = (i, rad) => { const a = PI / 8 + i * PI / 4; return [Math.cos(a) * rad, DZ + Math.sin(a) * rad]; };
      for (let i = 0; i < 8; i++) { const a = i * PI / 4 + PI / 4, cx = Math.cos(a) * ap, cz = DZ + Math.sin(a) * ap, ry = Math.atan2(-Math.cos(a), -Math.sin(a)); for (const q of [[17.9, 0.5, 0.5, white], [18.9, 1.6, 0.24, cream], [19.9, 0.44, 0.6, white]]) BD.box("limestone", side + 0.35, q[1], q[2], cx, q[0], cz, { ry, c: q[3] }); BD.push(cx, 18.9, cz, ry); for (const k of [-2.6, 0, 2.6]) { rod(BD, "limestone", 0.62, 0.1, k, 0, 0.16, { rx: PI / 2, c: white }); rod(BD, "lum", 0.48, 0.12, k, 0, 0.18, { rx: PI / 2, c: 0xfff3d6 }); } BD.pop(); for (let k = 0; k < 3; k++) for (const y of [6, 12]) BD.box("limestone", side + 0.3, 0.14, 0.5 - k * 0.1, cx, y - 0.55 + k * 0.14, cz, { ry, c: white }); }
      { const PR = []; for (let i = 0; i <= 9; i++) { const a = i / 9 * PI / 2 * 0.93; PR.push([V * Math.cos(a), 20 + Math.sin(a) * 7.4]); } const b = BD.bucket("paint"), c1 = new T.Color(0xf6dca4), c2 = new T.Color(0xfff6e0); for (let i = 0; i < 8; i++) for (let j = 0; j < 9; j++) { const P0 = pt(i, PR[j][0]), P1 = pt(i + 1, PR[j][0]), P2 = pt(i + 1, PR[j + 1][0]), P3 = pt(i, PR[j + 1][0]), at = b.p.length / 3, a = i * PI / 4 + PI / 4, n = [-Math.cos(a) * 0.5, -0.85, -Math.sin(a) * 0.5]; [[P0, j], [P1, j], [P2, j + 1], [P3, j + 1]].forEach(q => { b.p.push(q[0][0], PR[q[1]][1], q[0][1]); b.n.push(...n); b.u.push(q[0][0], q[0][1]); const c = c1.clone().lerp(c2, q[1] / 9); b.c.push(c.r, c.g, c.b); }); b.i.push(at, at + 1, at + 2, at, at + 2, at + 3); if (j % 3 === 2) { const m = (k) => [k[0], PR[j + 1][1] - 0.06, k[1]]; bar(BD, "limestone", m(P3), m(P2), 0.2, 0.16, white); } bar(BD, "limestone", [P0[0], PR[j][1] - 0.08, P0[1]], [P3[0], PR[j + 1][1] - 0.08, P3[1]], 0.42, 0.24, white); if (j < 7) { const mid = (u, v) => [(u[0] + v[0]) / 2, (u[1] + v[1]) / 2], A0 = mid(P0, P1), A1 = mid(P3, P2); bar(BD, "limestone", [A0[0], PR[j][1] - 0.05, A0[1]], [A1[0], PR[j + 1][1] - 0.05, A1[1]], 0.14, 0.12, white); } } rod(BD, "lum", 1.5, 0.1, 0, 27.3, DZ, { c: 0xfff6dc }); BD.geo("limestone", ringG, 0, 27.15, DZ, { sc: [1.7, 5, 1.7], c: white }); BD.geo("wood", ringG, 0, 24.2, DZ, { sc: [2.6, 3, 2.6], c: 0xb98a3a }); for (let i = 0; i < 16; i++) { const a = i * PI / 8; ball(BD, "lum", Math.cos(a) * 2.6, 24.4, DZ + Math.sin(a) * 2.6, 0.17, 0.21, 0.17, 0xffe2ac); } for (let i = 0; i < 4; i++) bar(BD, "darksteel", [Math.cos(i * PI / 2) * 2.6, 24.2, DZ + Math.sin(i * PI / 2) * 2.6], [0, 27.1, DZ], 0.03, 0.03, 0xffffff); }
      // the floor under it: a rose of eight points in three stones, and the golden bell where everybody meets
      { const ro = (k, r0, r1, y, c) => { const g = new T.RingGeometry(r0, r1, 48, 1); g.rotateX(-PI / 2); const U = g.attributes.uv, p = g.attributes.position; for (let i = 0; i < U.count; i++) U.setXY(i, p.getX(i), p.getZ(i)); B0.geo(k, g, 0, y, DZ, { c }); }; ro("marble", 0.01, 8.4, 0.006, 0xf6ead0); ro("marble", 8.4, 8.9, 0.007, 0x8a4a3a); ro("marble", 6.0, 6.25, 0.009, 0xb8863e); const b = B0.bucket("marble"); for (let i = 0; i < 16; i++) { const a = i * PI / 8, l = i % 2 ? 3.9 : 5.9, w = 0.2, q = [[0, 0], [Math.cos(a - w) * l * 0.42, Math.sin(a - w) * l * 0.42], [Math.cos(a) * l, Math.sin(a) * l], [Math.cos(a + w) * l * 0.42, Math.sin(a + w) * l * 0.42]]; for (const h of [[0, 2, 1, i % 2 ? 0xd9b878 : 0xa4523c], [0, 3, 2, i % 2 ? 0xc79a54 : 0x7c382a]]) { const at = b.p.length / 3, c = new T.Color(h[3]); for (const k of h.slice(0, 3)) { b.p.push(q[k][0], i % 2 ? 0.01 : 0.013, DZ + q[k][1]); b.n.push(0, 1, 0); b.u.push(q[k][0], q[k][1]); b.c.push(c.r, c.g, c.b); } b.i.push(at, at + 1, at + 2); } } }
      F0.at(0, DZ, 0, B => { rod(B, "marble", 1.15, 0.4, 0, 0.2, 0, { c: 0xf4ead8 }); rod(B, "wood", 1.28, 0.08, 0, 0.44, 0, { c: 0xb98a5c }); rod(B, "marble", 0.5, 0.9, 0, 0.85, 0, { c: 0x8a4a3a }); const g = new T.LatheGeometry([[0.001, 0.98], [0.2, 0.95], [0.3, 0.82], [0.35, 0.5], [0.42, 0.2], [0.55, 0.04], [0.56, 0], [0.5, 0], [0.38, 0.16], [0.001, 0.3]].map(p => new T.Vector2(p[0], p[1])).reverse(), 28); B.geo("chrome", g, 0, 1.75, 0, { c: 0xe8b23c }); rod(B, "chrome", 0.07, 0.3, 0, 2.85, 0, { c: 0xe8b23c }); for (const a of [-1, 1]) { B.box("wood", 0.14, 3.0, 0.14, a * 0.85, 1.9, 0, { c: 0x7c382a }); } B.box("wood", 2.2, 0.16, 0.2, 0, 3.05, 0, { c: 0x7c382a }); B.box("wood", 2.6, 0.1, 0.5, 0, 3.2, 0, { c: 0x5a281e }); for (const k of [0, PI]) { B.push(0, 0, 0, k); B.quad("goodsglow", 0.95, 0.34, 0, 1.0, 0.56, wayUv([{ jp: "金の鈴", en: "Golden Bell" }], 1.3, 0.46, "#7c382a")); B.pop(); } }); F0.solid(-1.2, 1.2, DZ - 1.2, DZ + 1.2); for (let i = 0; i < 14; i++) { const a = i * PI / 7 + 0.3, l = 2.1 + (i % 3) * 1.9; F0.post(Math.cos(a) * l, DZ + Math.sin(a) * l, Math.atan2(Math.cos(a), Math.sin(a)) + (i % 2 ? PI : 0), "look"); }
      hang(B0, 0, 4.72, 35.3, 0, 7.4, 0.62, [{ a: "up" }, { jp: "改札・のりば 2F", en: "Gates and platforms" }, { jp: "食品街", en: "Food hall" }], { drop: 0.25, back: [{ jp: "丸の前口", en: "Marunomae exit", exit: 1 }] });
      // ---- the flights
      K.addRamp(R, B0, "stairs", -14.5, HOLE.z1, HOLE.z0, 0, 6, 2.5); K.addRamp(R, B0, "down", -12.2, HOLE.z1, HOLE.z0, 0, 6); K.addRamp(R, B0, "up", -10.4, HOLE.z1, HOLE.z0, 0, 6); K.addRamp(R, B1, "up", 10.4, HOLE.z0, HOLE.z1, 6, 12); K.addRamp(R, B1, "down", 12.2, HOLE.z0, HOLE.z1, 6, 12); K.addRamp(R, B1, "stairs", 14.5, HOLE.z0, HOLE.z1, 6, 12, 2.5); F0.solid(-16, -9.5, HOLE.z0, HOLE.z1 - 2.2); for (let k = 0; k < 7; k++) B0.box("wood", 6.4, 0.1 + 0.68 * k, 0.1, -12.75, 0.05 + 0.34 * k, 29 - k * 1.55, { c: 0xc69560 });
      const X0 = HOLE.x0, X1 = HOLE.x1; K.balustrade(R, B1, 1, "x", X0, X1, HOLE.z0, [[-16, -9.5], [9.5, 16]]); K.balustrade(R, B1, 1, "x", X0, X1, HOLE.z1, []); K.balustrade(R, B2, 2, "x", X0, X1, HOLE.z0, []); K.balustrade(R, B2, 2, "x", X0, X1, HOLE.z1, [[9.5, 16]]); for (const q of [[B1, 1], [B2, 2]]) for (const x of [X0, X1]) K.balustrade(R, q[0], q[1], "z", HOLE.z0, HOLE.z1, x, []);
      // columns with screens round them
      let n = 0; for (const z of [33.4, 13.8]) for (const x of [-19.2, 19.2]) { screenColumn(F0, x, z, 5.5, n++); screenColumn(F1, x, z, 11.5, n++); screenColumn(F2, x, z, 17.4, n++, { plain: 1 }); } for (const x of [-22, 22]) for (const z of [52, 44]) { screenColumn(F0, x * 0.72, z - 13.2, 5.5, n++); }
      // ---- 1F
      arcade(F0, -1, 57.6, 1, 5, 5.45, ["coffee", "flowers", "@pharmacy", "gifts", "wagashi", "@ramen", "books", "tea", "cakes", "=ceramics"]); arcade(F0, 1, 57.6, 1, 5, 5.45, ["bakery", "@books", "cosme", "juice", "sake", "=camera", "crafts", "bento", "deli", "=kimono"]); rowBack(F0, BACK, -31, 31, 5, 5.45, ["gifts", "drug", "=watches", "paper", "bakery", "=stationery", "toys", "wagashi", "shoes"]);
      [["cakes", -25, 50], ["bento", -17.2, 50], ["wagashi", -25, 42.6], ["deli", 25, 50], ["bakery", 17.2, 50], ["juice", 25, 42.6], ["tea", -24.6, 28], ["sake", -24.6, 20], ["deli", 24.6, 28], ["cakes", 24.6, 20], ["bakery", -14, 9.6], ["bento", 14, 9.6]].forEach(q => island(F0, q[1], q[2], 4.9, 3.5, q[0])); hang(B0, -21, 4.75, 46.3, 0, 5, 0.6, [{ jp: "食品街", en: "Food hall · sweets and lunch" }], { bg: "#8a2f26", drop: 0.3 }); hang(B0, 21, 4.75, 46.3, 0, 5, 0.6, [{ jp: "パン通り", en: "Bakery lane" }], { bg: "#8a5a24", drop: 0.3 });
      // the new-year fair under the light well
      [[-5, 20.8, PI], [0, 20.8, PI], [5, 20.8, PI], [-3, 26.6, 0], [2.4, 26.6, 0], [7.6, 26.6, 0]].forEach((q, i) => { F0.at(q[0], q[1], q[2], B => { B.box("wood", 2.5, 0.9, 1.0, 0, 0.45, 0, { c: 0xb98a5c }); B.box("velvet", 2.54, 0.5, 1.04, 0, 0.66, 0, { c: [0xa8281e, 0x22304a, 0x3e5a34][i % 3] }); const G = SR.goods(); for (let t = 0; t < 3; t++) for (let k = 0; k < 8; k++) { const g = [G.box, G.snack, G.tin][(i + t) % 3][(k + i * 3) % 8]; B.box("wood", 2.4 - t * 0.1, 0.14 * t + 0.01, 0.3, 0, 0.92 + 0.07 * t, 0.3 - t * 0.3, { c: 0xc99a68 }); SR.item(B, g, -1.06 + k * 0.3, 0.93 + t * 0.14, 0.42 - t * 0.3, 0.95); } for (const a of [-1.25, 1.25]) B.box("wood", 0.07, 2.5, 0.07, a, 1.25, -0.4, { c: 0x7a5232 }); for (let k = 0; k < 7; k++) B.box("velvet", 0.37, 0.02, 1.5, -1.11 + k * 0.37, 2.5, 0.05, { rx: 0.22, c: k % 2 ? 0xfff6e6 : [0xc8372d, 0x2a4a7a, 0x3e6b3a][i % 3] }); for (const a of [-0.9, 0.9]) ball(B, "lum", a, 2.1, 0.62, 0.15, 0.19, 0.15, 0xff9a62); }); F0.block(q[0], q[1], q[2], 2.6, 1.15); const c = Math.cos(q[2]); F0.post(q[0] - 0.6, q[1] + c * 1.15, q[2] + PI, "look"); F0.post(q[0] + 0.6, q[1] + c * 1.15, q[2] + PI, "look"); F0.staff(q[0], q[1] - c * 1.0, q[2], "#a8281e"); });
      // the screen cube in the light well
      B1.box("darksteel", 4.3, 2.7, 4.3, 0, 8.9, 23.6); for (let i = 0; i < 4; i++) { B1.push(0, 8.9, 23.6, i * PI / 2); B1.quad("goodsglow", 4.1, 2.5, 0, 0, 2.17, adUv([5, 0, 2, 1][i], 400, 244)); B1.pop(); } for (const a of [-1.6, 1.6]) for (const b of [-1.6, 1.6]) B1.box("steel", 0.06, 8, 0.06, a, 13.8, 23.6 + b); B2.box("lum", 20, 0.08, 0.5, 0, 17.0, 20.4, { c: 0xfff0d2 }); B2.box("lum", 20, 0.08, 0.5, 0, 17.0, 26.8, { c: 0xfff0d2 });
      for (const q of [[-6.4, 33.4], [6.4, 33.4]]) seat(F0, q[0], q[1], 0, 2.4); K.lockers(R, B0, 0, 7, 7.2, 0, 8); K.lockers(R, B0, 0, -7, 7.2, 0, 8); hang(B0, 0, 4.72, 12.4, 0, 6, 0.6, [{ jp: "おみやげ", en: "Souvenirs" }, { jp: "ロッカー", en: "Lockers" }, { jp: "お手洗い", en: "Toilets" }], { drop: 0.25 }); hang(B0, -12.4, 4.72, 31.6, 0, 5, 0.62, [{ a: "up" }, { jp: "改札・のりば", en: "Ticket gates · Platforms 1–8" }], { drop: 0.25 });
      // ---- 2F, outside the gates
      arcade(F1, -1, 57.6, GZ, 5, 11.45 - 6, ["coffee", "@clothes", "bags", "crafts", "=optician", "paper", "travel", "drug"]); arcade(F1, 1, 57.6, GZ, 5, 5.45, ["wear", "@eleven", "cosme", "=records", "toys", "books", "flowers", "gifts"]); gatesRow(F1, -10.5, 10.5, GZ, -31, 31);
      for (const s of [-1, 1]) { K.ticketMachines(R, B1, 1, s * 17.6, GZ + 0.5, 7, 0); island(F1, s * 24.4, 26, 4.4, 3.3, s < 0 ? "wagashi" : "cakes"); island(F1, s * 24.4, 18.6, 4.4, 3.3, s < 0 ? "tea" : "bakery"); for (let i = 0; i < 3; i++) F1.fix(DESIGN("coffee"), f => f.dine(s * (15.4 + i * 4.4), 54.6, 2, { ry: PI / 2 })); seat(F1, s * 21, 46, s * PI / 2, 2.4); seat(F1, s * 21, 40, s * PI / 2, 2.4); K.plant(root, s * 15.4, 6, 46, true); F1.solid(s * 15.4 - 0.45, s * 15.4 + 0.45, 45.5, 46.5); }
      B1.plate("wood", 18.6, 1.62, 0.16, 0, 10.6, GZ + 1.5, { c: 0xb98450 }); hang(B1, 0, 11.2, GZ + 1.6, 0, 17.8, 0.3, [{ jp: "発車案内", en: "" }, { jp: "Departures", en: "" }, { jp: "1–8番線", en: "" }], { wall: 1 }); hang(B1, 10.4, 10.75, 15.4, 0, 4.6, 0.6, [{ a: "up" }, { jp: "レストラン街 3F", en: "Restaurants · Train terrace" }], { drop: 0.3 });
      // ---- inside the gates, on the way to the trains
      arcade(F1, -1, GZ, BACK, 5, 5.45, ["bento", "gifts"]); arcade(F1, 1, GZ, BACK, 5, 5.45, ["bakery", "@sushi"]); island(F1, -21, 1.2, 5, 3.4, "bento"); island(F1, 21, 1.2, 5, 3.4, "wagashi"); island(F1, -9, 0.6, 4.6, 3.2, "bakery"); island(F1, 9, 0.6, 4.6, 3.2, "cakes");
      // ---- 3F: restaurant street, and the terrace over the trains
      arcade(F2, -1, 57.6, GAL, 5, 5.4, ["soba", "izakaya", "=izakaya", "ramen", "tempura", "udon", "@street", "curry", "izakaya"]); arcade(F2, 1, 57.6, GAL, 5, 5.4, ["tempura", "curry", "ramen", "=wagashi", "soba", "izakaya", "coffee", "udon", "ramen"]);
      for (const s of [-1, 1]) { for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) F2.fix(DESIGN("udon"), f => f.dine(s * (17 + i * 4.6), 54 - j * 4.4, j % 2 ? 2 : 4)); for (let j = 0; j < 2; j++) F2.fix(DESIGN("soba"), f => f.dine(s * 23.6, 27 - j * 5, 4)); B2.push(s * 21.6, 12, 49.6, 0); for (const a of [-7, 0, 7]) for (const b of [-6.4, 6.4]) B2.box("wood", 0.16, 3.2, 0.16, a, 1.6, b, { c: 0x6a4428 }); for (const b of [-6.4, 6.4]) { B2.box("wood", 14.4, 0.2, 0.16, 0, 3.2, b, { c: 0x6a4428 }); for (let a = -6.3; a < 7; a += 1.4) { ball(B2, "lum", a, 2.78, b, 0.2, 0.27, 0.2, Math.round(a * 10) % 4 ? 0xff8a58 : 0xffe0ae); rod(B2, "darksteel", 0.09, 0.04, a, 3.05, b); } } for (let a = -7; a <= 7; a += 0.7) B2.box("wood", 0.07, 0.12, 13, a, 3.34, 0, { c: 0x8a5a34 }); B2.pop(); for (const a of [-7, 0, 7]) for (const b of [-6.4, 6.4]) F2.solid(s * 21.6 + a - 0.1, s * 21.6 + a + 0.1, 49.6 + b - 0.1, 49.6 + b + 0.1); }
      for (const s of [-1, 1]) { planter(F2, s * 20.6, 38.6, 0, 7); planter(F2, s * 19, 8.6, 0, 6); island(F2, s * 9, 11.6, 4.6, 3.2, s < 0 ? "deli" : "sake"); for (let j = 0; j < 3; j++) { F2.fix(DESIGN("curry"), f => f.dine(s * 27.6, 36 - j * 4.6, 2, { ry: PI / 2 })); F2.fix(DESIGN("udon"), f => f.dine(s * (19.4), 29.4 - j * 4.4, 2)); } for (let i = 0; i < 2; i++) F2.fix(DESIGN("tempura"), f => f.dine(s * (25 + i * 3), 11.4, 4)); planter(F1, s * 26, 46, PI / 2, 8); planter(F1, s * 21.5, 35, 0, 6); planter(F0, s * 21, 35.4, 0, 6); }
      K.balustrade(R, B2, 2, "x", -31, 31, GAL + 0.15, []); for (const x of [-20, -12, -4, 4, 12, 20]) { seat(F2, x, GAL + 2.6, PI, 2.6); } for (let x = -30; x <= 30; x += 3) F2.post(x, GAL + 0.75, PI, "look"); hang(B2, 0, 15.9, 12, 0, 5.4, 0.62, [{ jp: "電車テラス", en: "Train terrace" }], { bg: "#7c4a24", drop: 0.7 });
      // ---- the train hall
      const end2 = END - 22; for (const p of [[-36, -32.2], [-24.8, -13.3], [-5.9, 5.9], [13.3, 24.8], [32.2, 36]]) { sheet(BH, "marble", p[0], p[1], END - 20, HEADZ, 6, { c: 0xd6e3ff, light: (x, z) => 0.8 + 0.22 * Math.min(1, Math.min(x - p[0], p[1] - x) / 2.5) }); BH.box("limestone", p[1] - p[0], 1.8, 0.2, (p[0] + p[1]) / 2, 5.05, END - 20, { c: 0xe8e2d4 }); } sheet(BH, "marble", -36, 36, HEADZ, BACK, 6, { c: 0xd6e3ff });
      pits.forEach(p => { BH.box("limestone", p.x1 - p.x0, 1.9, 0.16, (p.x0 + p.x1) / 2, 5.06, HEADZ + 0.06, { c: 0xe8e2d4 }); BH.box("paint", p.x1 - p.x0, 1.1, 0.12, (p.x0 + p.x1) / 2, 6.55, HEADZ + 0.2, { c: 0xf4ecdc }); BH.box("plastic", p.x1 - p.x0, 0.2, 0.14, (p.x0 + p.x1) / 2, 6.95, HEADZ + 0.2, { c: 0xf0c01c }); H1.solid(p.x0, p.x1, HEADZ - 0.1, HEADZ + 0.35); });
      const TRK = [[-30.6, -32.2, 1, "commuter"], [-26.4, -24.8, -1, "commuter"], [-11.7, -13.3, 1, "commuter"], [-7.5, -5.9, -1, "commuter"], [7.5, 5.9, 1, "commuter"], [11.7, 13.3, -1, "commuter"], [26.6, 24.8, 1, "shinkansen"], [30.4, 32.2, -1, "shinkansen"]];
      const ts = TRK.map((q, i) => track(R, { ax: "z", num: String(i + 1), c0: q[0], edge: q[1], dir: q[2], kind: q[3], n: q[3] === "commuter" ? 4 : 3, u0: HEADZ - 1.9, y: 6, lv: 1, lim: [END, HEADZ - 0.2], c: LINE[i], from: 1, to: -1, lvl: 1 }));
      ts.forEach((t, i) => { platformEdge(H1, t); trackBed(BH, t, 6, -104, HEADZ); BH.box("darksteel", 1.9, 0.9, 0.5, t.c0, 5.5, HEADZ - 0.5); for (const s of [-0.6, 0.6]) rod(BH, "rubber", 0.16, 0.5, t.c0 + s, 5.75, HEADZ - 0.9, { rx: PI / 2 }); BH.box("plastic", 1.9, 0.2, 0.06, t.c0, 6.05, HEADZ - 0.78, { c: 0xd8382c }); if (i % 3 === 1) { t.phase = "arr"; t.t = 2; t.off = 999; } });
      sheet(BH, "concrete", -60, 60, -104, END - 20, 4.3, { c: 0x8f857a, step: 8 }); for (const s of [-1, 1]) BH.box("brick", 0.4, 3.4, 44, s * 37, 6, -82, { c: 0xc88468 });
      { const card = inAdd(root, 160, 70, 0.1, 0, 24, -103.2, "#c9dfea"); card.userData.streetCard = true; card.userData.pbrDone = true; }
      // the roof: white folds on cedar beams, on columns that branch
      { const y0 = 19.6, y1 = 22.4, p = 5.6; for (let z = GAL + 1.4, k = 0; z > END - 2; z -= p, k++) { const L = Math.hypot(p / 2, y1 - y0), a = Math.atan2(y1 - y0, p / 2); BH.box("lum", 73, 0.06, L, 0, (y0 + y1) / 2, z - p * 0.25, { rx: a, c: 0xc9b898 }); BH.box("lum", 73, 0.06, L, 0, (y0 + y1) / 2, z - p * 0.75, { rx: -a, c: 0xded0b2 }); BH.box("wood", 73, 0.5, 0.26, 0, y0 - 0.1, z, { c: 0xc08c56 }); BH.box("wood", 73, 0.3, 0.18, 0, y1 - 0.15, z - p / 2, { c: 0xc08c56 }); for (let x = -36; x <= 36; x += 4.5) { bar(BH, "wood", [x, y0 - 0.06, z], [x + 2.25, y1 - 0.2, z - p / 2], 0.14, 0.28, 0xb98450); bar(BH, "wood", [x + 2.25, y1 - 0.2, z - p / 2], [x + (x < 36 ? 4.5 : 0), y0 - 0.06, z - p], 0.14, 0.28, 0xb98450); } }
        for (const q of [-1, 1]) BH.box("paint", 0.2, 3.9, GAL - END + 4, q * 36.4, 20.7, (GAL + END) / 2, { c: 0xeadfca });
        for (const x of [-19, 0, 19]) for (let z = -14; z > END; z -= 14) { const col = H1; BH.push(x, 6, z, 0); rod(BH, "limestone", 0.34, 8.4, 0, 4.2, 0, { c: 0xfaf3e4 }); rod(BH, "granite", 0.46, 0.5, 0, 0.25, 0, { c: 0x8a7e70 }); rod(BH, "wood", 0.42, 0.3, 0, 8.4, 0, { c: 0xb98450 }); BH.pop(); for (const a of [-1, 1]) for (const b of [-1, 1]) bar(BH, "wood", [x + a * 0.2, 14.4, z + b * 0.2], [x + a * 5, y0 - 0.2, z + b * 2.8], 0.24, 0.24, 0xc08c56); col.solid(x - 0.45, x + 0.45, z - 0.45, z + 0.45); for (const f of [0, PI / 2, PI, -PI / 2]) { BH.push(x, 6, z, f); BH.box("darksteel", 0.78, 1.3, 0.06, 0, 1.9, 0.38); BH.quad("goodsglow", 0.66, 1.24, 0, 1.9, 0.415, adUv(Math.abs(Math.round(x + z)) + Math.round(f * 2), 150, 284)); BH.pop(); } } }
      for (const s of [-1, 1]) { for (const y of [7.5, 11.2]) BH.box("limestone", 0.12, 0.34, 62, s * (W / 2 - 0.08), y, -27, { c: 0xf6eedd }); K.glassBand(R, BH, s < 0 ? "left" : "right", END, GAL, 11.6, 18.9, 4); for (let z = -2; z > END; z -= 7) BH.box("limestone", 0.3, 13, 0.7, s * (W / 2 - 0.1), 12.5, z, { c: 0xf6eedd }); }
      BH.box("wood", 73, 1.1, 0.5, 0, 19.2, END - 0.5, { c: 0xb98450 }); for (const z of [END - 1, -78, -97]) { BH.box("darksteel", 72, 0.26, 0.26, 0, 11.4, z); for (const x of [-34, -19, 0, 19, 34]) BH.box("darksteel", 0.26, 6, 0.26, x, 8.6, z); }
      // the wall over the concourse, where the third floor looks out: the clock and the name of the place
      BH.box("limestone", 62, 0.9, 0.3, 0, 11.75, GAL - 0.1, { c: 0xf6eedd }); BH.push(0, 11.75, GAL - 0.28, PI); BH.quad("goodsglow", 9, 0.7, 0, 0, 0, wayUv([{ jp: "東都ステーションシティ", en: "Tōkonto Station City" }], 9, 0.7, "#8a2f26")); BH.pop(); for (const f of [[GAL - 0.3, PI]]) { BH.push(-8, 11.9, f[0], f[1]); rod(BH, "wood", 0.95, 0.2, 0, 0, 0.1, { rx: PI / 2, c: 0x7c4a24 }); rod(BH, "lum", 0.82, 0.22, 0, 0, 0.11, { rx: PI / 2, c: 0xfff8e6 }); for (let k = 0; k < 12; k++) BH.box("darksteel", 0.05, 0.16, 0.02, Math.sin(k * PI / 6) * 0.68, Math.cos(k * PI / 6) * 0.68, 0.23, { rz: -k * PI / 6 }); BH.pop(); }
      // platform furniture: names, boards, benches, kiosks, waiting rooms, vending machines
      const tt = []; [[-34.1, [0]], [-19.05, [1, 2]], [0, [3, 4]], [19.05, [5, 6]], [34.1, [7]]].forEach((q, pi) => { const x = q[0], wide = q[1].length > 1;
        for (const z of [-10.6, -28, -45]) { q[1].forEach((ti, k) => { const t = ts[ti], X = wide ? x + (k ? 1 : -1) * 2.6 : x; hang(BH, X, 9.5, z, 0, wide ? 4.3 : 3.4, 0.56, [{ n: t.num, c: t.c, jp: ti > 5 ? "新幹線" : ["環状線", "東西線", "港線", "中央線", "南北線", "湾岸線"][ti], en: ti > 5 ? "Shinkansen" : ["Kanjō Loop", "Tōzai Line", "Harbour Line", "Chūō Line", "Namboku Line", "Bayside Line"][ti] }], { drop: 4 }); tt.push([X, 8.9, z, 0, ti, wide ? 4.3 : 3.4]); BH.box("darksteel", (wide ? 4.3 : 3.4) + 0.06, 0.58, 0.15, X, 8.9, z); }); }
        if (!wide) return; for (const z of [-17, -24, -38]) { seat(H1, x - 0.32, z, -PI / 2, 2.6); seat(H1, x + 0.32, z, PI / 2, 2.6); BH.push(x, 6, z - 2.1, 0); for (const a of [-1.5, 1.5]) BH.box("steel", 0.06, 2.3, 0.06, a, 1.15, 0); for (const f of [0, PI]) { BH.push(0, 2.0, 0, f); BH.quad("goodsglow", 3.0, 1.07, 0, 0, 0.05, nameUv("東都", "とうこんと", "Tōkonto", "#15894f")); BH.pop(); } BH.plate("darksteel", 3.1, 1.16, 0.08, 0, 2.0, 0); BH.pop(); H1.solid(x - 1.6, x + 1.6, z - 2.2, z - 2.0); }
        for (let k = 0; k < 4; k++) K.vendMachine(BH, K.VEND_ORDER[(pi * 4 + k) % K.VEND_ORDER.length], x - 1.62 + k * 1.08, 6, -32.6, 0); K.bin3(BH, x + 3.2, 6, -32.6, 0); H1.solid(x - 2.2, x + 4, -33.1, -32.1); H1.post(x - 0.6, -31.5, PI, "look"); island(H1, x, -49.6, 4.2, 3.0, ["deli", "bento", "gifts"][pi - 1] === "gifts" ? "cakes" : ["deli", "bento"][pi - 1]); });
      for (let i = 0; i < 8; i++) tt.push([-6.6 + (i >> 1) * 4.4, 10.74 - (i & 1) * 0.54, GZ + 1.56, 0, i, 4.3]);
      R.trackList = tt; hang(BH, 0, 9.8, END + 1, 0, 4.4, 0.5, [{ a: "up" }, { jp: "屋外ホーム", en: "Open-air platforms" }], { drop: 3 });
      BH.box("steel", 5, 0.08, 0.08, -3.4, 7.1, END + 0.1); BH.box("steel", 5, 0.08, 0.08, 3.4, 7.1, END + 0.1); R.spots.push({ x: 0, z: -56.9, y: 6, label: "out to the open-air platforms", act: "toPlatform", walk: true }); R.platformGate = { x: 0, w: 2, z: -D / 2, y: 6, arrive: [0, END + 3.6] };   // (clear of the way out, or you would walk straight back)
      for (const q of [[-19, -4.9], [0, -4.9], [19, -4.9]]) hang(BH, q[0], 10.3, q[1], 0, 9, 0.8, q[0] < 0 ? [{ n: "1", c: LINE[0] }, { n: "2", c: LINE[1] }, { n: "3", c: LINE[2], jp: "環状・東西・港", en: "Loop · Tōzai · Harbour" }] : q[0] ? [{ n: "6", c: LINE[5] }, { n: "7", c: LINE[6] }, { n: "8", c: LINE[7], jp: "湾岸・新幹線", en: "Bayside · Shinkansen" }] : [{ n: "4", c: LINE[3] }, { n: "5", c: LINE[4], jp: "中央・南北線", en: "Chūō · Namboku" }], { drop: 1.2, back: [{ jp: "改札口", en: "Gates and exit", exit: 1 }] });
      R.titleView = k => ({ at: [3.2 * Math.sin(k), 14.6 + 0.3 * Math.sin(k * 0.7), 6.2], look: [5 * Math.sin(k * 0.6), 7.5, -34] });
      done(R, [B0, B1, B2, BH, BD], "Tōkonto Station City"); return R;
    });
  }

  // ---- the city stations ------------------------------------------------------------------------------------------------------------------------------
  // [wall, its colour, ceiling, floor tint, line colour]
  const LOOK = [["brick", 0xffc4a4, "fold", 0xfff3e0, "#15894f", "marble"], ["tile", 0x9cc4bd, "vault", 0xf6f4ec, "#1f7fa8", "marble"], ["wood", 0xc99a68, "coffer", 0xf4e4cc, "#a8562a", "terrazzo"], ["tile", 0xe9c77e, "fold", 0xfff3da, "#d8642a", "marble"], ["limestone", 0xf2dfc4, "vault", 0xfff6ea, "#8a3a5a", "terrazzo"], ["tile", 0xd99a86, "coffer", 0xfbeee2, "#c0392b", "marble"], ["concrete", 0xe0d6c6, "fold", 0xf1ece2, "#3f6b9a", "marble"]];
  const SETS = [["coffee", "bakery", "gifts", "books", "flowers", "drug"], ["wagashi", "cakes", "bento", "tea", "cosme", "toys"], ["deli", "juice", "sake", "paper", "crafts", "wear"], ["bakery", "bags", "shoes", "flowers", "coffee", "gifts"]];
  function city(s, key, st) {
    const name = (s.name || "Station").replace(/\s*station$/i, ""); if (/mizuho|瑞穂/i.test(name + " " + (s.city || ""))) return null;
    used = {}; let rise = 4.8; try { if (st && st.conc && st.conc.deckY) rise = st.conc.deckY - (s.groundY !== undefined ? s.groundY : world.surfaceY(s.door[0], s.door[1])); } catch (e) { /* a usual one */ }
    const hU = Math.round(clamp(rise, 4.4, 6.4) * 10) / 10, W = 46, D = 62, H = hU + 5.6, R = room(s, key, W, D, H, false, st), A = R.atlas = SR.ownAtlas(1536, 1024), signs = SIGNS = R.signs = SR.ownAtlas(1664, 1408), seed = Math.floor(rng("look" + name)() * 997), L = LOOK[seed % LOOK.length], c = L[4]; return SR.scope(A, () => {
      const B0 = batch(), B1 = batch(), BH = batch(), root = R.group, r = R.rnd, run = hU * 1.75 + 2.6, z0 = 19, z1 = z0 - run, GZ = z1 - 4.4, BACK = -13, EDGE = -18, EDGE2 = -25.4, sx = W / 2, dp = 5, line = sx - dp, top = hU - 0.55; SR.goods();
      R.lv = [{ y: 0, holes: [{ x0: -sx, x1: sx, z0: -D / 2, z1: BACK }], cols: [] }, { y: hU, holes: [{ x0: -sx, x1: sx, z0: z1, z1: D / 2 }, { x0: -sx, x1: sx, z0: EDGE2, z1: EDGE }], cols: [] }]; R.clear = Math.min(4.6, hU - 0.6);
      const F0 = new Floor(R, B0, 0, r), F1 = new Floor(R, B1, 1, r), lit = (x, z) => 0.8 + 0.2 * Math.min(1, (line - Math.abs(x)) / 3);
      sheet(B0, L[5], -line, line, BACK + 5, D / 2, 0, { c: L[5] === "marble" ? 0xd6e3ff : L[3], light: lit }); sheet(B1, L[5], -sx, sx, EDGE, z1, hU, { c: L[5] === "marble" ? 0xd6e3ff : L[3], light: lit }); sheet(BH, "granite", -sx - 24, sx + 24, -D / 2, EDGE2, hU, { c: 0xd6e3ff }); for (let x = -15; x <= 15; x += 6) { sheet(B0, "granite", x - 0.2, x + 0.2, BACK + 5, D / 2, 0.004, { c: 0xe0c8a8, step: 4 }); sheet(B1, "granite", x - 0.2, x + 0.2, EDGE + 1.3, z1, hU + 0.004, { c: 0xe0c8a8, step: 4 }); } for (let z = 27; z > BACK + 5; z -= 6) sheet(B0, "granite", -line, line, z - 0.2, z + 0.2, 0.005, { c: 0xe0c8a8, step: 4 }); slatCeiling(B0, -line, line, BACK + 5, z1, hU - 0.5, []); B1.box("wood", 2 * line, 0.55, 0.12, 0, hU - 0.28, z1 + 0.05, { c: 0xc08c56 }); B1.box("lum", 2 * line, 0.05, 0.06, 0, hU - 0.52, z1 + 0.1, { c: 0xffe3b0 });
      for (const s of [-1, 1]) { B0.box(L[0], 0.3, H, D / 2 - BACK, s * (sx + 0.1), H / 2, (D / 2 + BACK) / 2, { c: L[1] }); B1.box(L[0], 0.34, 1.3, D / 2 - z1, s * (line + 0.1), hU + 0.4, (D / 2 + z1) / 2, { c: L[1] }); K.glassBand(R, B1, s < 0 ? "left" : "right", z1 + 0.5, D / 2 - 0.5, hU + 1.3, H - 0.5, 3.4); sheet(B1, "paint", s < 0 ? -sx : line, s < 0 ? -line : sx, z1, D / 2, hU + 1.05, { c: 0xf0e6d4, step: 4 }); B0.box("limestone", 0.5, H, 0.5, s * line, H / 2, z1 - 0.4, { c: 0xf6eedd }); }
      // the street side
      K.glassBand(R, B0, "front", -sx + 0.3, sx - 0.3, 0.12, hU - 0.3, 3, (a, bw) => Math.abs(a) < 2.4 + bw / 2 - 0.1); K.glassBand(R, B0, "front", -sx + 0.3, sx - 0.3, hU + 0.4, H - 0.4, 3); B0.box("limestone", W, 0.62, 0.4, 0, hU + 0.02, D / 2 - 0.15, { c: 0xf6eedd }); B0.box("limestone", 5, Math.max(0.5, hU - 2.9), 0.4, 0, (hU + 2.9) / 2, D / 2 - 0.15, { c: 0xf6eedd }); hang(B0, 0, 3.55, D / 2 - 0.42, PI, 4.6, 0.7, [{ jp: "出口", en: name + " · exit to the street", exit: 1 }], { wall: 1 }); for (const k of [-1, 1]) interiorDoorAdd(R, k * 1.1, D / 2 - 0.2, PI, 1.1, 1.1); B0.box("rubber", 4.2, 0.02, 2.2, 0, 0.012, D / 2 - 1.3, { c: 0x4a4540 });
      // the roof
      for (const q of [-1, 1]) if (L[2] !== "coffer") BH.box("paint", 0.2, 2.1, D / 2 - EDGE + 1, q * (sx + 0.15), H + 0.8, (D / 2 + EDGE) / 2, { c: 0xeadfca });
      if (L[2] === "fold") { for (let z = D / 2, k = 0; z > EDGE - 1; z -= 4.6) { const a = Math.atan2(1.6, 2.3), l = Math.hypot(1.6, 2.3); BH.box("lum", W, 0.06, l, 0, H + 0.8, z - 1.15, { rx: a, c: 0xcdbc9c }); BH.box("lum", W, 0.06, l, 0, H + 0.8, z - 3.45, { rx: -a, c: 0xe0d2b6 }); BH.box("wood", W, 0.42, 0.2, 0, H - 0.05, z, { c: 0xc08c56 }); for (let x = -sx + 1; x < sx; x += 4, k++) { bar(BH, "wood", [x, H, z], [x + 2, H + 1.45, z - 2.3], 0.12, 0.22, 0xb98450); bar(BH, "wood", [x + 2, H + 1.45, z - 2.3], [x + 4 > sx ? x : x + 4, H, z - 4.6], 0.12, 0.22, 0xb98450); } } }
      else if (L[2] === "vault") { const nn = 14, pts = []; for (let i = 0; i <= nn; i++) { const a = PI * i / nn; pts.push([-Math.cos(a) * sx, H - 0.2 + Math.sin(a) * 4.2]); } for (let i = 0; i < nn; i++) { const p = pts[i], q = pts[i + 1], l = Math.hypot(q[0] - p[0], q[1] - p[1]); BH.box(i % 3 === 1 ? "lum" : "paint", l + 0.06, 0.08, D / 2 - EDGE + 1, (p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (D / 2 + EDGE) / 2, { rz: Math.atan2(q[1] - p[1], q[0] - p[0]), c: i % 3 === 1 ? 0xe8dcc0 : 0xf6efe0 }); for (let z = D / 2 - 1; z > EDGE; z -= 4.6) bar(BH, "limestone", [p[0], p[1] - 0.12, z], [q[0], q[1] - 0.12, z], 0.3, 0.34, 0xfbf4e6); } }
      else coffers(BH, -sx, sx, EDGE - 0.6, D / 2, H, []);
      // the flights, and what lines them
      K.addRamp(R, B0, "stairs", -3.2, z0, z1, 0, hU, 2.6); K.addRamp(R, B0, "up", -0.9, z0, z1, 0, hU); K.addRamp(R, B0, "down", 0.9, z0, z1, 0, hU); F0.solid(-4.6, 1.7, z1, z0 - 2.2); K.balustrade(R, B1, 1, "x", -line, line, z1, [[-4.5, 1.6]]); for (const x of [-10, 10]) { screenColumn(F0, x, z1 - 1.4, hU - 0.5, seed + x); screenColumn(F0, x, 23, H, seed + x + 3, { s: 0.8 }); }
      const S0 = SETS[seed % 4], S1 = SETS[(seed + 1) % 4], soti = /soti/i.test(name); arcade(F0, -1, D / 2 - 0.4, BACK + 5, dp, top, ["@eleven", S0[0], S0[1], "=" + ["kissaten", "records", "optician", "ceramics"][seed % 4], S0[2], S0[3]]); arcade(F0, 1, D / 2 - 0.4, BACK + 5, dp, top, [soti ? "@sushi" : "@ramen", S1[0], S1[1], "=" + ["usedbooks", "camera", "dagashi", "watches"][seed % 4], S1[2], S1[3]]); rowBack(F0, BACK, -line, line, 5, top, [S0[4], S1[4], "travel", S1[5], S0[5]]);
      island(F0, -9.6, 14, 4.4, 3.2, ["cakes", "bento", "wagashi"][seed % 3]); island(F0, 9.6, 14, 4.4, 3.2, ["bakery", "deli", "juice"][seed % 3]); K.lockers(R, B0, 0, -7.4, z1 - 3.4, PI, 7); seat(F0, 7.4, z1 - 3.4, 0, 2.6); for (const s of [-1, 1]) { K.plant(root, s * 5.4, 0, 27.4, true); F0.solid(s * 5.4 - 0.4, s * 5.4 + 0.4, 27, 27.8); }
      hang(B0, -2, Math.min(hU + 1.6, H - 1), z0 + 1.2, 0, 5, 0.66, [{ a: "up" }, { n: "1", c }, { n: "2", c: mix(c, "#000000", 0.25), jp: "改札・のりば", en: "Gates · Platforms" }], { drop: 1 }); hang(B0, 9.5, hU - 1.15, z1 - 4, 0, 4.4, 0.5, [{ jp: "食品・おみやげ", en: "Food and gifts" }], { drop: 0.3 });
      // the gate floor
      const nU = 1; arcade(F1, -1, z1 - 0.3, GZ, dp, 5.2, [["coffee", "wear", "books"][seed % 3]].slice(0, nU)); arcade(F1, 1, z1 - 0.3, GZ, dp, 5.2, [["drug", "flowers", "cosme"][seed % 3]]); gatesRow(F1, -6.3, 6.3, GZ, -line, line); B1.plate("wood", 6.7, 1.72, 0.16, 0, hU + 4.85, GZ + 0.36, { c: 0xb98450 }); K.ticketMachines(R, B1, 1, 11.4, GZ + 0.5, 4, 0); K.ticketMachines(R, B1, 1, -11.4, GZ + 0.5, 4, 0);
      const inner = (GZ - BACK) / 2 > 5 ? 2 : 1; arcade(F1, -1, GZ, BACK, dp, 5.2, ["bento", S1[0]].slice(0, inner + 0)); arcade(F1, 1, GZ, BACK, dp, 5.2, [S0[1], "gifts"].slice(0, inner)); if (GZ - BACK > 9) { island(F1, -8.6, (GZ + BACK) / 2 - 0.6, 4.2, 3.0, "bakery"); island(F1, 8.6, (GZ + BACK) / 2 - 0.6, 4.2, 3.0, "wagashi"); }
      for (const s of [-1, 1]) { planter(F1, s * 2.9, BACK + 2.8, 0, 4.4); screenColumn(F1, s * 13.6, BACK + 1.0, hU + 4.9, seed + 2 + s, { s: 0.8 }); screenColumn(F1, s * 13.8, z1 - 2.2, hU + 5, seed + 5 + s, { s: 0.8 }); planter(F0, s * 11, 21, PI / 2, 5); }
      // the platforms: trains through the building, the far platform across the tracks
      const ta = track(R, { ax: "x", num: "1", c0: EDGE - 1.6, edge: EDGE, dir: -1, kind: "commuter", n: 5, u0: 50.2, y: hU, lv: 1, lim: [-sx, sx], c, from: 1, to: 1 }), tb = track(R, { ax: "x", num: "2", c0: EDGE2 + 1.6, edge: EDGE2, dir: 1, kind: "commuter", n: 5, u0: 50.2, y: hU, lv: 1, lim: [-sx, sx], c: mix(c, "#000000", 0.25), from: -1, to: -1, far: true }); tb.phase = "arr"; tb.off = 999; tb.t = 3;
      const HF = new Floor(R, BH, 1, r); R.floors[1] = F1.fake; HF.fake = F1.fake; for (const t of [ta, tb]) { platformEdge(HF, t); trackBed(BH, t, hU, -sx - 44, sx + 44); }
      BH.box(L[0], W + 48, H + 1, 0.3, 0, (H + 1) / 2, -D / 2 - 0.1, { c: L[1] }); BH.box("limestone", W, 0.3, 0.1, 0, hU + 1.2, -D / 2 + 0.1, { c: 0xf6eedd }); for (let x = -18; x <= 18; x += 4.5) { BH.box("darksteel", 3.1, 1.8, 0.08, x, hU + 2.5, -D / 2 + 0.1); BH.quad("goodsglow", 3.0, 1.7, x, hU + 2.5, -D / 2 + 0.15, Math.abs(x) === 9 || x === 0 ? nameUv(s.jp || name, s.jp ? name : "えき", name + " Station", c) : adUv(Math.round(x + 50), 300, 170)); }
      // over the tracks: a lower roof with a band of daylight, and the mouths the trains come through
      { const y = hU + 5.0, z = (EDGE - D / 2) / 2; BH.box("paint", W, 0.1, 13.4, 0, y, z - 0.2, { c: 0xf3ebdc }); for (let x = -sx + 2; x < sx; x += 3.2) BH.box("wood", 0.2, 0.4, 13.2, x, y - 0.25, z - 0.2, { c: 0xb98450 }); for (const q of [EDGE + 2.4, EDGE2 - 2]) BH.box("lum", W - 2, 0.06, 0.24, 0, y - 0.5, q, { c: 0xfff0d2 }); for (const s of [-1, 1]) { BH.box(L[0], 0.5, H - hU - 4 + 1, 13.4, s * (sx + 0.1), hU + 4 + (H - hU - 3) / 2, z - 0.2, { c: L[1] }); BH.box("limestone", 0.7, 0.4, 13.4, s * sx, hU + 3.95, z - 0.2, { c: 0xf6eedd }); BH.box(L[0], 0.5, 4.4, -BACK - 18 + 5 + 0.01 + (EDGE2 + D / 2) * 0, s * (sx + 0.1), hU + 2.1, 0, { c: L[1] }); BH.box(L[0], 0.5, 4.4, 5, s * (sx + 0.1), hU + 2.1, (BACK + EDGE) / 2, { c: L[1] }); } BH.box(L[0], W, H - y + 1.4, 0.3, 0, (H + y + 1.4) / 2, EDGE - 0.5, { c: L[1] }); }
      const tt = [[0, hU + 5.26, GZ + 0.42, 0, 0, 6.4], [0, hU + 4.44, GZ + 0.42, 0, 1, 6.4]]; for (const x of [-13, 0, 13]) { hang(BH, x, hU + 3.5, EDGE + 2.6, 0, 4.2, 0.54, [{ n: "1", c, jp: "のりば", en: "Platform 1" }], { drop: 1 }); BH.box("darksteel", 4.26, 0.58, 0.15, x, hU + 2.92, EDGE + 2.6); tt.push([x, hU + 2.92, EDGE + 2.6, 0, 0, 4.2]); } R.trackList = tt;
      for (const s of [-1, 1]) { for (let k = 0; k < 3; k++) K.vendMachine(BH, K.VEND_ORDER[(seed + k + (s > 0 ? 5 : 0)) % K.VEND_ORDER.length], s * 20.2 - s * k * 1.08, hU, BACK + 0.45 - 0.6, PI); F1.solid(s * 17.4, s * 21, BACK - 0.6, BACK + 0.35); seat(HF, s * 6, -15.2, PI, 2.6); } hang(BH, 0, hU + 3.5, BACK + 1.2, 0, 5.4, 0.56, [{ jp: "電車がまいります", en: "Trains for all stops" }], { drop: 1, back: [{ jp: "改札口", en: "Gates and exit", exit: 1 }] });
      for (const s of [-1, 1]) { const card = inAdd(root, 0.1, 40, 60, s * 66, 10, -14, "#c9dfea"); card.userData.streetCard = true; card.userData.pbrDone = true; }
      R.platformGate = { x: 0, w: 3, z: -D / 2, y: hU, arrive: [0, EDGE + 2.2] }; R.titleView = null; done(R, [B0, B1, BH], name); return R;
    });
  }

  // ---- hooking in ------------------------------------------------------------------------------------------------------------------------------------
  const timed = f => function (s, key, st) { trim(); const t = performance.now(), R = f(s, key, st); if (R) { R.buildMs = Math.round(performance.now() - t); M.built[key] = R.buildMs; } return R; };
  SM.builders.central = timed(central); SM.builders.local = timed(city);
  function trim() {                                              // the city keeps three of its stations fitted out; the rest are built again when you go back
    const l = Object.keys(interior.rooms).map(k => [k, interior.rooms[k]]).filter(q => q[1].city && !q[1].central && q[1] !== interior.room && !(interior.stack && interior.stack.room === q[1])).sort((a, b) => (a[1].used || 0) - (b[1].used || 0)); while (l.length > 2) { const q = l.shift(), R = q[1]; R.dead = true; R.group.traverse(o => { if (o.isMesh && !o.userData.shared && !o.isSkinnedMesh && o.geometry && /station|·|boards/.test(o.name)) o.geometry.dispose(); }); if (R.group.parent) R.group.parent.remove(R.group); R.owned.forEach(m => m.dispose()); SR.forget(R.atlas); SR.forget(R.signs); delete interior.rooms[q[0]]; }
  }
  M.report = () => Object.keys(interior.rooms).filter(k => interior.rooms[k].city).map(k => { const R = interior.rooms[k]; let tris = 0, draws = 0; R.group.traverse(o => { if (!o.isMesh || o.isSkinnedMesh) return; const g = o.geometry, n = g.index ? g.index.count : g.attributes.position.count; if (o.isInstancedMesh && !o.count) return; draws++; tris += n / 3 * (o.isInstancedMesh ? o.count : 1); }); return { key: k, ms: R.buildMs, tris: Math.round(tris), draws, tracks: R.tracks.length, folk: R.folk ? R.folk.length : 0, atlas: [R.atlas.y + R.atlas.row, R.atlas.hs, R.signs.y + R.signs.row, R.signs.hs] }; });
  // can you get from the street to every shop, every platform door and every floor?
  M.audit = R => { const bad = [], s = R.start || [0, R.D / 2 - 1.6]; const go = (lv, x, z, tag) => { const p = journey(R, 0, s[0], s[1], lv, x, z); if (!p) bad.push(tag + " " + lv + ":" + x.toFixed(1) + "," + z.toFixed(1)); }; R.floors.forEach((f, lv) => f.posts.forEach(p => go(lv, p.x, p.z, "post"))); R.tracks.forEach(t => { if (!t.far) t.doors.forEach(d => { const a = t.edge - t.dir * 1.3; go(t.lv, t.ax === "x" ? d : a, t.ax === "x" ? a : d, "door " + t.num); }); }); R.spots.forEach(q => { if (q.act === "store" || q.act === "platforms" || q.act === "toPlatform") go(R.lv.findIndex(l => Math.abs(l.y - (q.y || 0)) < 0.1), q.x, q.z, q.act); }); return { ok: !bad.length, bad }; };
  // the pieces, for game/airport-city.js: the same shops, signs, platforms and people in a terminal
  M.kit = { mat, batch, rod, ball, bar, sheet, sheets, arches, P, shopSign, wayUv, hang, adUv, nameUv, Floor, KIND, DESIGN, glassCase, openShop, glazedShop, arcade, rowBack, island, planter, seat, screenColumn, slatCeiling, ringCeiling, coffers, slabEdge, ringG, track, platformEdge, trackBed, room, gatesRow, done, crowd, INK, YEL, HEAD, BODY, tier, rng, mix, dark, hex,
    fresh: signs => { used = {}; SIGNS = signs; },
    drop: key => { const R = interior.rooms[key]; if (!R) return; R.dead = true; R.group.traverse(o => { if (o.isMesh && !o.userData.shared && !o.isSkinnedMesh && o.geometry && /station|·|boards|airport/.test(o.name)) o.geometry.dispose(); }); if (R.group.parent) R.group.parent.remove(R.group); R.owned.forEach(m => m.dispose()); SR.forget(R.atlas); SR.forget(R.signs); delete interior.rooms[key]; } };
  console.log("[StationCity] " + M.version + " ready");
})();
