// ---- Shop rooms: every shop you can walk into is its own piece of architecture, full of stock and people (2027-01-01) -------------------
// Duncan: "interiors are populated and look unique and architecturally designed like train stations and city designs ... very populated and
// just like real life".
//
// Until now every shop of a kind shared one 24 x 17 m box per town, with a flat ceiling, five shelves and four people. Now:
//
//   DESIGN     each shop gets a design of its own: a ceiling structure (timber vault, coffers, lantern roof, folded plates, kumiko lattice,
//              hung wave, steel trusses, gassho rafters, dome), walls (arcade, tile, brick, battens, shoji, board-marked concrete, book walls),
//              a floor, a palette and a plan. No two shops of a kind in the same town share one; the choice follows the shop, so it is always the same.
//   STOCK      shelves are filled edge to edge with printed goods (drinks, bento, snacks, medicine, books, pet food, boxes), rails with
//              clothes, tables with folded shirts and stacks of books. The things you can buy stand at eye level with their glow, as before.
//   PEOPLE     browsers at the shelves who take things down and read them, a queue at the till that moves, staff behind it, diners at the
//              tables and the counter, people coming in from the door and going out again. They walk round the furniture (a grid search).
//   KEPT       buying, trying on, sitting down to eat, robbing the till, the lift, the luxury counters and the doors all work as they did.
//
// Everything that does not move is merged by material (StationMall.Batch), so a full shop draws in fewer calls than the old bare one.
// Off: ?shoprooms=0. Console: ShopRooms.report(), ShopRooms.audit().
(function () {
  "use strict";
  if (/[?&]shoprooms=0\b/.test(location.search) || typeof THREE !== "object" || !window.StationMall || !StationMall.Batch) return;
  const SM = StationMall, T = THREE, PI = Math.PI, TAU = PI * 2;
  const M = window.ShopRooms = { version: "1.0.0", on: true, rooms: 0, people: 0, errors: [] };
  const tier = () => (typeof gfx === "object" && gfx && gfx.tier) || "high";
  const guard = () => !!(window.GPU_GUARD && GPU_GUARD.on);
  const lean = () => tier() === "low" || guard();
  const clampN = (v, a, b) => Math.max(a, Math.min(b, v));
  const hashS = s => { let h = 2166136261; s = String(s); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  function rng(seed) { let a = hashS(seed) || 1; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const hex = c => typeof c === "number" ? c : new T.Color(c).getHex();
  const mix = (a, b, k) => "#" + new T.Color(a).lerp(new T.Color(b), k).getHexString();
  const isDark = c => { const o = new T.Color(c); return o.r * 0.3 + o.g * 0.59 + o.b * 0.11 < 0.5; };
  M.rng = rng; M.mix = mix; M.isDark = isDark;

  // ---- materials the station does not have -------------------------------------------------------------------------------------------------
  const loader = new T.TextureLoader(), texC = new Map();
  function tex(path, srgb, tile) {
    const k = path + "|" + tile; if (texC.has(k)) return texC.get(k);
    const t = loader.load(path); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(1 / tile, 1 / tile); t.anisotropy = lean() ? 2 : 8; if (srgb) t.encoding = T.sRGBEncoding; texC.set(k, t); return t;
  }
  const I = "art/interior/", P = "art/pbr/", R0 = "art/realism/";
  const SETS = {
    brick:   [R0 + "brick-color.jpg", R0 + "brick-normal.jpg", R0 + "brick-roughness.jpg", 1.6, 1, 0.3],
    slate:   [I + "slate_floor.jpg", I + "slate_floor_nor.jpg", P + "stone_rough.jpg", 1.6, 0.85, 0.3],
    marble:  [I + "marble_01.jpg", I + "marble_01_nor.jpg", P + "tile_rough.jpg", 2.4, 0.5, 0.5],
    tatami:  [I + "tatami_mat.jpg", I + "tatami_mat_nor.jpg", P + "fabric_rough.jpg", 1.8, 0.95, 0.2],
    boards:  [I + "wood_floor.jpg", I + "wood_floor_nor.jpg", P + "wood_rough.jpg", 1.8, 0.7, 0.35],
    wood:    [P + "wood_col.jpg", P + "wood_nor.jpg", P + "wood_rough.jpg", 1.0, 0.65, 0.35],
    velvet:  [P + "fabric_col.jpg", P + "fabric_nor.jpg", P + "fabric_rough.jpg", 0.4, 1, 0.15],
    leaf:    [P + "leaf_col.jpg", P + "leaf_nor.jpg", P + "leaf_rough.jpg", 0.4, 0.8, 0.3]
  };
  const mats = {};
  function mat(k) {
    if (mats[k]) return mats[k];
    let m;
    if (k === "goods" || k === "goodslit") {
      const A = goods();
      m = new T.MeshStandardMaterial({ map: A.tex, normalMap: tex(P + "plastic_nor.jpg", false, 0.5), roughnessMap: tex(P + "plastic_rough.jpg", false, 0.5), roughness: 0.62, metalness: 0, vertexColors: true });
      m.normalScale.set(0.02, 0.02);
      if (k === "goodslit") { m.emissive = new T.Color(1, 1, 1); m.emissiveMap = A.tex; m.emissiveIntensity = 0.5; }
    } else if (SETS[k]) {
      const s = SETS[k];
      m = new T.MeshStandardMaterial({ map: tex(s[0], true, s[3]), normalMap: tex(s[1], false, s[3]), roughnessMap: tex(s[2], false, s[3]), roughness: s[4], metalness: 0, envMapIntensity: s[5], vertexColors: true });
      m.normalScale.set(0.7, 0.7);
    } else return SM.mat(k);
    m.userData.shDry = true; m.userData.pbrDone = true; m.userData.shopRoom = k;
    return (mats[k] = m);
  }
  M.mat = mat;
  // Prints that belong to one shop (its signs, menus, posters) go in a small atlas of its own, which goes when the shop does; what every shop
  // shares (the packets on the shelves) is in the one big atlas. A print remembers where it was made, and a batch files it under that atlas.
  let SCOPE = null, ids = 0;
  M.scope = (A, f) => { const was = SCOPE; SCOPE = A; try { return f(); } finally { SCOPE = was; } };
  M.ownAtlas = (w, h) => { const k = lean() ? 0.5 : 1, A = new SM.Atlas(w * k, k, h * k); A.id = ++ids; A.mats = {}; A.drop = () => { Object.keys(A.mats).forEach(q => A.mats[q].dispose()); A.tex.dispose(); A.c.width = A.c.height = 1; }; return A; };
  const atlasBy = new Map();
  const ownMat = (k, base) => { const i = k.indexOf("@"), A = atlasBy.get(+k.slice(i + 1)), n = k.slice(0, i); if (A.mats[n]) return A.mats[n]; const m = A.mats[n] = (base || mat)(n).clone(); m.map = A.tex; if (m.emissiveMap) m.emissiveMap = A.tex; m.userData = { shDry: true, pbrDone: true, shopRoom: n }; return m; };
  // A plant is leaves, not balls: wherever a planter asks for a green ball it gets a tuft the same size, single pointed leaves standing off a
  // small heart, for about as many triangles as the ball had.
  const tufts = new Map();
  function tuft(ball) {
    if (tufts.has(ball)) return tufts.get(ball);
    const n = Math.max(20, Math.round(ball.index.count / 6)), p = [], nn = [], u = [], ix = [], O = new T.Vector3(), S = new T.Vector3(), D = new T.Vector3(), U = new T.Vector3(), up = new T.Vector3(0.02, 1, 0.01);
    const heart = new T.SphereGeometry(0.66, 5, 3); p.push(...heart.attributes.position.array); nn.push(...heart.attributes.normal.array); u.push(...heart.attributes.uv.array); ix.push(...heart.index.array);
    for (let i = 0; i < n; i++) {
      const y = 1 - 1.75 * (i + 0.5) / n, q = Math.sqrt(1 - y * y), a = i * 2.39996, t = Math.sin(i * 12.9898) * 43758.5453, r = t - Math.floor(t), l = 0.62 + 0.3 * r, w = l * 0.27;
      O.set(Math.cos(a) * q, y, Math.sin(a) * q); S.crossVectors(O, up).normalize(); U.crossVectors(S, O); const turn = r * 6.283;
      D.copy(S).multiplyScalar(Math.cos(turn)).addScaledVector(U, Math.sin(turn)).addScaledVector(O, 0.62).normalize(); S.crossVectors(D, O).normalize(); const b = p.length / 3, root = O.clone().multiplyScalar(0.58);
      // root, one side, the tip, the other side; the middle bends up, and the light falls on it as on the whole plant
      for (const [along, side, lift] of [[0, 0, 0], [0.45, w, 0.05], [1, 0, -0.06], [0.45, -w, 0.05]]) { const v = root.clone().addScaledVector(D, along * l).addScaledVector(S, side).addScaledVector(O, lift); p.push(v.x, v.y, v.z); const m = O.clone().addScaledVector(S, side * 2.4).addScaledVector(D, along * 0.5).normalize(); nn.push(m.x, m.y, m.z); u.push(0.5 + side, along); }
      const A = new T.Vector3(...p.slice(b * 3, b * 3 + 3)), B1 = new T.Vector3(...p.slice(b * 3 + 3, b * 3 + 6)).sub(A), C1 = new T.Vector3(...p.slice(b * 3 + 6, b * 3 + 9)).sub(A);
      if (B1.cross(C1).dot(O) > 0) ix.push(b, b + 1, b + 2, b, b + 2, b + 3); else ix.push(b, b + 2, b + 1, b, b + 3, b + 2);
    }
    const G = new T.BufferGeometry(); G.setAttribute("position", new T.Float32BufferAttribute(p, 3)); G.setAttribute("normal", new T.Float32BufferAttribute(nn, 3)); G.setAttribute("uv", new T.Float32BufferAttribute(u, 2)); G.setIndex(ix); tufts.set(ball, G); return G;
  }
  const batch = base => { const B = new SM.Batch(), q = B.quad, g = B.geo, key = (k, uv) => { if (!uv || !uv.own) return k; atlasBy.set(uv.own.id, uv.own); return k + "@" + uv.own.id; }; B.matOf = k => k.indexOf("@") > 0 ? ownMat(k, base) : (base || mat)(k); B.quad = function (k, w, h, x, y, z, uv, o) { return q.call(this, key(k, uv), w, h, x, y, z, uv, o); }; B.geo = function (k, G, x, y, z, o) { if (k === "leaf" && G.type === "SphereGeometry") { G = tuft(G); o = Object.assign({}, o, { ry: (x * 7.3 + z * 11.9 + y * 5.1) % 6.283 }); } return g.call(this, key(k, o && o.uv), G, x, y, z, o); }; return B; };
  M.forget = A => { atlasBy.delete(A.id); A.drop(); };
  M.batch = batch;

  // ---- printed goods: one atlas shared by every shelf and every shop window in the city ---------------------------------------------------
  let GA = null;
  const GOODS = {};                                       // category -> [{uv, w, h, d, c, round}]
  function goods() {
    if (GA) return GA;
    GA = new SM.Atlas(2048, lean() ? 0.5 : 1, 2048); if (lean()) { GA.c.width = GA.size = 1024; GA.c.height = GA.hs = 1024; }
    const r = rng("goods"), pick = a => a[Math.floor(r() * a.length)];
    const PAL = [["#c8372d", "#fff3dc"], ["#1d4f91", "#ffffff"], ["#1f7a4d", "#f4e9c8"], ["#e8a33d", "#3a1f0a"], ["#5b3a7a", "#f4d9ff"], ["#d96a8a", "#fff6f8"], ["#22262d", "#e8c46a"], ["#f2c230", "#a31d1d"], ["#2a9ab0", "#ffffff"], ["#8a5a34", "#fbeed6"], ["#f4f1e8", "#c8372d"], ["#6aa84f", "#ffffff"], ["#e8711a", "#ffffff"], ["#f7f7f4", "#1d4f91"]];
    const add = (cat, n, w, h, d, draw, o) => {
      GOODS[cat] = GOODS[cat] || [];
      for (let i = 0; i < n; i++) { const p = PAL[(i * 5 + Math.floor(r() * 3) + cat.length) % PAL.length], pw = (o && o.px) || 96, ph = Math.round(pw * h / w);
        const uv = GA.add(cat + "|" + i, pw, ph, (g, W, H) => draw(g, W, H, p, i)); GOODS[cat].push(Object.assign({ uv, w, h, d, c: p[0] }, o || {})); }
    };
    const grad = (g, W, H, c) => { const q = g.createLinearGradient(0, 0, W, 0); q.addColorStop(0, mix(c, "#000000", 0.35)); q.addColorStop(0.3, mix(c, "#ffffff", 0.12)); q.addColorStop(0.7, c); q.addColorStop(1, mix(c, "#000000", 0.4)); g.fillStyle = q; g.fillRect(0, 0, W, H); };
    const word = (g, t, x, y, px, col, max, seed) => { const SF = window.SignFonts; g.textAlign = "center"; g.textBaseline = "middle"; if (SF) { const st = SF.style("pack|" + seed, { text: t, mood: "food", stable: true }); SF.text(g, t, x, y, st, col, "#888", px, max); } else { g.fillStyle = col; g.font = "800 " + px + "px sans-serif"; g.fillText(t, x, y, max); } };
    const DR = ["緑茶", "COLA", "水", "麦茶", "珈琲", "GANBARE", "ゆず", "MILK", "桃", "SODA", "紅茶", "BEER"];
    add("bottle", 12, 0.075, 0.23, 0.075, (g, W, H, p, i) => { grad(g, W, H, i % 3 ? mix(p[0], "#dfeee8", 0.35) : "#3a2a1c"); g.fillStyle = p[1]; g.fillRect(0, 0, W, H * 0.09); g.fillStyle = p[0]; g.fillRect(0, H * 0.34, W, H * 0.42); g.fillStyle = p[1]; g.fillRect(0, H * 0.36, W, H * 0.02); word(g, DR[i], W / 2, H * 0.55, W * 0.36, p[1], W * 0.8, DR[i]); }, { round: 1, px: 72 });
    add("can", 10, 0.066, 0.125, 0.066, (g, W, H, p, i) => { grad(g, W, H, p[0]); g.fillStyle = "#c8ccd0"; g.fillRect(0, 0, W, H * 0.06); g.fillRect(0, H * 0.95, W, H * 0.05); g.fillStyle = p[1]; g.beginPath(); g.ellipse(W / 2, H * 0.5, W * 0.36, H * 0.24, -0.3, 0, 7); g.fill(); word(g, DR[(i * 7 + 1) % 12], W / 2, H * 0.5, W * 0.28, p[0], W * 0.62, i); }, { round: 1, px: 72 });
    const SN = ["ポテト", "えびせん", "CHOCO", "あられ", "のり塩", "CORN", "GUM", "せんべい", "枝豆", "COOKIE", "うす塩", "WASABI"];
    add("snack", 12, 0.17, 0.24, 0.06, (g, W, H, p, i) => { grad(g, W, H, p[0]); g.fillStyle = "rgba(255,255,255,.35)"; g.fillRect(0, 0, W, H * 0.05); g.fillRect(0, H * 0.95, W, H * 0.05); g.fillStyle = mix(p[0], "#ffffff", 0.75); g.beginPath(); g.ellipse(W / 2, H * 0.66, W * 0.38, H * 0.2, 0, 0, 7); g.fill(); g.fillStyle = ["#e8b84a", "#d9743a", "#6a3a1a"][i % 3]; for (let k = 0; k < 7; k++) { g.beginPath(); g.ellipse(W * (0.28 + (k % 4) * 0.15), H * (0.6 + (k % 3) * 0.06), W * 0.09, H * 0.04, k, 0, 7); g.fill(); } word(g, SN[i], W / 2, H * 0.3, W * 0.24, p[1], W * 0.88, SN[i]); });
    add("bento", 8, 0.24, 0.17, 0.06, (g, W, H, p, i) => { g.fillStyle = "#14161a"; g.fillRect(0, 0, W, H); g.fillStyle = "#f6f2e6"; g.fillRect(W * 0.05, H * 0.08, W * 0.5, H * 0.84); g.fillStyle = "#1f2d20"; g.fillRect(W * 0.24, H * 0.36, W * 0.12, H * 0.26); g.fillStyle = ["#a8642a", "#e8804a", "#7a3a1f", "#d8a04a"][i % 4]; g.beginPath(); g.ellipse(W * 0.76, H * 0.3, W * 0.17, H * 0.18, 0.2, 0, 7); g.fill(); g.fillStyle = "#e8c83a"; g.fillRect(W * 0.6, H * 0.58, W * 0.14, H * 0.3); g.fillStyle = "#5f9a44"; g.fillRect(W * 0.78, H * 0.58, W * 0.16, H * 0.3); g.fillStyle = p[0]; g.fillRect(W * 0.3, H * 0.78, W * 0.4, H * 0.18); g.fillStyle = "#fff"; g.font = "700 " + H * 0.13 + "px sans-serif"; g.textAlign = "center"; g.fillText("¥" + (480 + i * 30), W * 0.5, H * 0.92); }, { tilt: 1, px: 128 });
    add("onigiri", 6, 0.1, 0.1, 0.05, (g, W, H, p) => { g.fillStyle = "#e9efe9"; g.fillRect(0, 0, W, H); g.fillStyle = "#1c2a20"; g.beginPath(); g.moveTo(W / 2, H * 0.06); g.lineTo(W * 0.95, H * 0.95); g.lineTo(W * 0.05, H * 0.95); g.fill(); g.fillStyle = p[0]; g.fillRect(W * 0.3, H * 0.5, W * 0.4, H * 0.28); }, { px: 56 });
    const CN = ["醤油", "味噌", "塩", "とんこつ", "CURRY", "旨辛"];
    add("cup", 6, 0.1, 0.11, 0.1, (g, W, H, p, i) => { grad(g, W, H, p[1]); g.fillStyle = p[0]; g.fillRect(0, H * 0.25, W, H * 0.45); word(g, CN[i], W / 2, H * 0.48, W * 0.3, p[1], W * 0.8, CN[i]); }, { round: 1, px: 72 });
    const MD = ["のど", "胃腸", "VITA C", "目薬", "かぜ", "鎮痛", "MASK", "整腸", "湿布", "MINT", "DHA", "鉄"];
    add("med", 12, 0.11, 0.15, 0.05, (g, W, H, p, i) => { g.fillStyle = "#f8f9f6"; g.fillRect(0, 0, W, H); g.fillStyle = p[0]; g.fillRect(0, H * 0.58, W, H * 0.42); g.beginPath(); g.arc(W * 0.78, H * 0.58, W * 0.2, 0, 7); g.fill(); word(g, MD[i], W * 0.48, H * 0.3, W * 0.28, p[0] === "#f4f1e8" || p[0] === "#f7f7f4" ? "#c8372d" : p[0], W * 0.84, MD[i]); g.fillStyle = "rgba(255,255,255,.8)"; for (let k = 0; k < 3; k++) g.fillRect(W * 0.1, H * (0.72 + k * 0.08), W * (0.7 - k * 0.12), H * 0.025); });
    add("care", 8, 0.07, 0.2, 0.05, (g, W, H, p, i) => { grad(g, W, H, mix(p[0], "#ffffff", 0.45)); g.fillStyle = "#f4f4f2"; g.fillRect(0, 0, W, H * 0.16); g.fillStyle = p[0]; g.fillRect(W * 0.12, H * 0.36, W * 0.76, H * 0.38); g.fillStyle = "#fff"; g.font = "700 " + W * 0.2 + "px sans-serif"; g.textAlign = "center"; g.fillText(["SHAMPOO", "SOAP", "肌", "髪"][i % 4], W / 2, H * 0.56, W * 0.7); }, { px: 56 });
    add("petfood", 8, 0.3, 0.44, 0.13, (g, W, H, p, i) => { grad(g, W, H, p[0]); g.fillStyle = mix(p[0], "#ffffff", 0.8); g.beginPath(); g.arc(W / 2, H * 0.58, W * 0.32, 0, 7); g.fill(); g.fillStyle = ["#6a4a2e", "#3a3a3c", "#c98a4a", "#8a8a88"][i % 4]; g.beginPath(); g.arc(W / 2, H * 0.58, W * 0.18, 0, 7); g.fill(); g.beginPath(); g.moveTo(W * 0.33, H * 0.5); g.lineTo(W * 0.36, H * 0.4); g.lineTo(W * 0.47, H * 0.48); g.moveTo(W * 0.67, H * 0.5); g.lineTo(W * 0.64, H * 0.4); g.lineTo(W * 0.53, H * 0.48); g.fill(); g.fillStyle = "#fff"; g.beginPath(); g.arc(W * 0.44, H * 0.57, W * 0.025, 0, 7); g.arc(W * 0.56, H * 0.57, W * 0.025, 0, 7); g.fill(); word(g, ["いぬ", "NEKO", "ねこ", "WAN!"][i % 4], W / 2, H * 0.17, W * 0.24, p[1], W * 0.8, "pet" + i); });
    add("box", 12, 0.24, 0.2, 0.16, (g, W, H, p, i) => { g.fillStyle = i % 3 ? "#f6f6f3" : "#1b1e23"; g.fillRect(0, 0, W, H); g.fillStyle = p[0]; g.fillRect(0, 0, W, H * 0.2); g.fillStyle = i % 3 ? "#2a2d33" : "#8ad0ff"; g.beginPath(); SMrr(g, W * 0.28, H * 0.34, W * 0.44, H * 0.4, 6); g.fill(); g.fillStyle = mix(p[0], "#8ad0ff", 0.5); g.fillRect(W * 0.32, H * 0.39, W * 0.36, H * 0.28); g.fillStyle = p[1]; g.font = "800 " + H * 0.13 + "px sans-serif"; g.textAlign = "center"; g.fillText(["SOTI", "PEAR", "PLAYBOX", "KONTO"][i % 4], W / 2, H * 0.15, W * 0.9); });
    add("tin", 8, 0.16, 0.2, 0.16, (g, W, H, p, i) => { grad(g, W, H, "#a9afb5"); g.fillStyle = p[0]; g.fillRect(0, H * 0.18, W, H * 0.6); word(g, ["塗料", "OIL", "釘", "WAX"][i % 4], W / 2, H * 0.47, W * 0.3, p[1], W * 0.8, "tin" + i); }, { round: 1, px: 80 });
    const BK = ["海辺の町", "夜の電車", "東京物語", "NAP BETTER", "風の歌", "雪国", "SALARY", "猫と珈琲", "MANGA 12", "静かな部屋", "京都", "LANTERNS"];
    add("cover", 12, 0.13, 0.19, 0.025, (g, W, H, p, i) => { const q = g.createLinearGradient(0, 0, W, H); q.addColorStop(0, p[0]); q.addColorStop(1, mix(p[0], "#101418", 0.5)); g.fillStyle = q; g.fillRect(0, 0, W, H); g.fillStyle = p[1]; g.globalAlpha = 0.85; if (i % 3 === 0) { g.beginPath(); g.arc(W * 0.6, H * 0.62, W * 0.26, 0, 7); g.fill(); } else if (i % 3 === 1) for (let k = 0; k < 6; k++) g.fillRect(W * 0.1 + k * W * 0.14, H * (0.9 - k * 0.07), W * 0.08, H * (0.05 + k * 0.06)); else { g.beginPath(); g.moveTo(0, H * 0.9); g.lineTo(W * 0.4, H * 0.5); g.lineTo(W * 0.6, H * 0.72); g.lineTo(W, H * 0.45); g.lineTo(W, H); g.lineTo(0, H); g.fill(); } g.globalAlpha = 1; word(g, BK[i], W / 2, H * 0.2, W * 0.2, p[1], W * 0.86, BK[i]); });
    // rows of spines, 0.6 m at a time
    for (let k = 0; k < 8; k++) { GOODS.spines = GOODS.spines || []; GOODS.spines.push({ w: 0.6, h: 0.22, d: 0.15, c: "#7a6a58", uv: GA.add("spines|" + k, 300, 104, (g, W, H) => { g.fillStyle = "#1a1512"; g.fillRect(0, 0, W, H); let x = 0; while (x < W) { const w = 7 + r() * 11, h = H * (0.74 + r() * 0.25), p = pick(PAL), c = mix(p[0], "#4a3a2e", r() * 0.35); g.fillStyle = c; g.fillRect(x, H - h, w - 1, h); g.fillStyle = "rgba(0,0,0,.3)"; g.fillRect(x + w - 2, H - h, 1.5, h); g.fillStyle = "rgba(255,255,255,.18)"; g.fillRect(x, H - h, 1.2, h); g.fillStyle = p[1]; g.globalAlpha = 0.8; g.fillRect(x + w * 0.3, H - h * 0.85, w * 0.35, h * (0.25 + r() * 0.3)); g.fillRect(x + 1, H - h * 0.16, w - 3, 2); g.globalAlpha = 1; x += w; } }) }); }
    // the price strip along a shelf edge, a menu board, and plain white for lamps
    GOODS.strip = { uv: GA.add("strip", 512, 20, (g, W, H) => { g.fillStyle = "#fdfdf8"; g.fillRect(0, 0, W, H); for (let x = 4; x + 38 < W; x += 42) { g.fillStyle = r() < 0.25 ? "#ffd21c" : "#fff"; g.fillRect(x, 1, 36, H - 2); g.fillStyle = "#c8202a"; g.font = "800 13px sans-serif"; g.textAlign = "left"; g.fillText("¥" + (98 + Math.floor(r() * 90) * 10), x + 2, H * 0.78); } }) };
    return GA;
  }
  function SMrr(g, x, y, w, h, r) { g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  M.goods = () => { goods(); return GOODS; };
  // a print of our own in the same atlas (signs, menus, posters)
  function print(key, w, h, draw) { goods(); if (!SCOPE) return GA.add(key, w, h, draw); const uv = SCOPE.add(key, w, h, draw); uv.own = SCOPE; return uv; }
  M.print = print;
  function signUv(text, sub, bg, ink, mood, wM, hM, seed) {
    const w = Math.round(clampN(wM * 90, 80, 620)), h = Math.round(clampN(w * hM / wM, 24, 420));
    return SM.signed(print("sign|" + [text, sub, bg, ink, w, h, seed].join("|"), w, h, g => {
      const SF = window.SignFonts, st = SF ? SF.style("room|" + (seed || text), { text: text + (sub || ""), mood: mood, stable: true }) : null;
      if (st) SF.panel(g, 0, 0, w, h, st, bg, ink); else { g.fillStyle = bg; g.fillRect(0, 0, w, h); }
      g.textAlign = "center"; g.textBaseline = "middle";
      const y = sub ? h * 0.42 : h * 0.52;
      if (st) SF.text(g, text, w / 2, y, st, ink, bg, h * (sub ? 0.46 : 0.58), w * 0.82, h * (sub ? 0.5 : 0.68)); else { g.fillStyle = ink; SignShape.text(g, text, w / 2, y, w * 0.82, h * 0.5, "800 {}px sans-serif"); }
      if (sub) { g.fillStyle = ink; g.globalAlpha = 0.85; SignShape.text(g, sub, w / 2, h * 0.79, w * 0.8, h * 0.15, "600 {}px 'Konto Sans',sans-serif"); g.globalAlpha = 1; }
    }));
  }
  M.signUv = signUv;
  function menuUv(title, rows, bg, ink, seed, w, h) {
    const F = "'Konto Sans',sans-serif";
    return SM.signed(print("menu|" + seed, w || 200, h || 260, (g, W, H) => { g.fillStyle = bg; g.fillRect(0, 0, W, H); g.strokeStyle = ink; g.globalAlpha = 0.6; SignShape.border(g, 0, 0, W, H, 5, 2); g.globalAlpha = 1; g.fillStyle = ink; g.textBaseline = "middle"; g.textAlign = "center"; SignShape.text(g, title, W / 2, H * 0.13, W * 0.74, H * 0.1, "800 {}px " + F); rows.forEach((q, i) => { const y = H * (0.28 + i * 0.64 / rows.length); g.textAlign = "left"; SignShape.text(g, q[0], W * 0.1, y, W * 0.48, H * 0.06, "600 {}px " + F); g.textAlign = "right"; SignShape.text(g, q[1], W * 0.9, y, W * 0.28, H * 0.06, "600 {}px " + F); }); }));
  }
  M.menuUv = menuUv;

  // an advertisement for something the shop sells: the product itself, large, on a plain ground
  const ADS = { eleven: ["bottle", "bento", "can", "cup", "onigiri", "snack"], petmart: ["petfood", "petfood", "tin"], pharmacy: ["med", "care", "med"], books: ["cover"], clothes: ["box"], arms: ["tin", "box"], dokoto: ["box"], plaza: ["cover", "bento", "care", "snack"] }, LINES = ["あたらしい毎日", "夏の新作", "今だけ", "人気 No.1", "季節限定", "FRESH EVERY DAY", "NEW IN", "ご自愛ください"];
  M.advert = (brand, i, trim) => print("ad|" + brand + "|" + i % 6 + trim, 320, 180, (g, W, H) => { const l = GOODS[(ADS[brand] || ADS.plaza)[i % (ADS[brand] || ADS.plaza).length]], bg = [trim, mix(trim, "#ffffff", 0.82), "#f2e3c6", "#24282e", mix(trim, "#f0a860", 0.6), "#dfe8e6"][i % 6], ink = isDark(bg) ? "#fff8ea" : "#23272c"; g.fillStyle = bg; g.fillRect(0, 0, W, H); g.fillStyle = mix(bg, isDark(bg) ? "#ffffff" : "#000000", 0.1); g.beginPath(); g.arc(W * 0.3, H * 0.56, H * 0.4, 0, 7); g.fill();
    for (let k = 0; k < 3; k++) { const q = l[(i * 5 + k * 3) % l.length], S = GA.c.width, u = q.uv, sw = (u[2] - u[0]) * S, sh = (u[3] - u[1]) * S, h = H * (k === 1 ? 0.74 : 0.58), w = h * q.w / q.h; g.drawImage(GA.c, u[0] * S, (1 - u[3]) * S, sw, sh, W * (0.14 + k * 0.16) - w / 2, H * 0.9 - h, w, h); }
    const SF = window.SignFonts, t = LINES[(i * 3 + brand.length) % 8], st = SF && SF.style("ad" + brand + i, { text: t, mood: "shop", stable: true }); g.textAlign = "center"; g.textBaseline = "middle"; if (st) SF.text(g, t, W * 0.75, H * 0.36, st, ink, bg, H * 0.17, W * 0.4); g.fillStyle = ink; SignShape.text(g, "¥" + (128 + (i * 137) % 900), W * 0.75, H * 0.68, W * 0.4, H * 0.2, "800 {}px 'Konto Sans',sans-serif"); });

  // ---- shapes -------------------------------------------------------------------------------------------------------------------------------
  const cyl = {}, CY = n => cyl[n] || (cyl[n] = new T.CylinderGeometry(1, 1, 1, n, 1));
  const ball = new T.SphereGeometry(1, 10, 8);
  const shade = new T.LatheGeometry([[0.06, 0.34], [0.1, 0.3], [0.26, 0.1], [0.34, 0]].map(p => new T.Vector2(p[0], p[1])), 20);
  const lathe = (p, n) => new T.LatheGeometry(p.map(q => new T.Vector2(q[0], q[1])), n || 24), jacket = lathe([[0.001, 0], [0.2, 0.0], [0.205, 0.06], [0.18, 0.28], [0.19, 0.42], [0.215, 0.58], [0.205, 0.67], [0.13, 0.73], [0.06, 0.76], [0.001, 0.76]]), sleeve = new T.CylinderGeometry(0.062, 0.048, 0.56, 12);
  const bust = new T.LatheGeometry([[0.001, 0], [0.13, 0.01], [0.15, 0.12], [0.125, 0.3], [0.16, 0.5], [0.175, 0.62], [0.09, 0.7], [0.05, 0.74], [0.05, 0.84], [0.001, 0.85]].map(p => new T.Vector2(p[0], p[1])), 18);
  const bowlG = new T.LatheGeometry([[0.05, 0], [0.06, 0.012], [0.11, 0.05], [0.13, 0.085], [0.122, 0.085], [0.1, 0.05], [0.001, 0.03]].map(p => new T.Vector2(p[0], p[1])), 14);
  const shirtG = (() => { const s = new T.Shape(); s.moveTo(-0.07, 0); s.lineTo(-0.22, -0.06); s.lineTo(-0.29, -0.42); s.lineTo(-0.2, -0.44); s.lineTo(-0.17, -0.2); s.lineTo(-0.18, -0.72); s.lineTo(0.18, -0.72); s.lineTo(0.17, -0.2); s.lineTo(0.2, -0.44); s.lineTo(0.29, -0.42); s.lineTo(0.22, -0.06); s.lineTo(0.07, 0); s.quadraticCurveTo(0, -0.05, -0.07, 0); const g = new T.ExtrudeGeometry(s, { depth: 0.035, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 1, curveSegments: 4 }); g.translate(0, 0, -0.0175); return g; })();
  function rod(B, k, r, h, x, y, z, o) { o = o || {}; B.geo(k, CY(o.n || 12), x, y, z, Object.assign({}, o, { sc: [r, h, o.r2 || r] })); }
  // one printed thing, standing at x,y(bottom),z(front) of the current frame and facing +z
  function item(B, G, x, y, z, k) {
    k = k || 1; const w = G.w * k, h = G.h * k, d = G.d * k;
    if (G.round) { rod(B, "goods", w / 2, h, x, y + h / 2, z - w / 2, { n: lean() ? 6 : 10, uv: G.uv, ry: (x * 37) % 0.7 }); return; }
    if (G.tilt) { B.box("plastic", w, d, h, x, y + d / 2 + 0.01, z - h / 2, { c: 0x17191d }); B.quad("goods", w, h, x, y + d + 0.012, z - h / 2, G.uv, { rx: -PI / 2 }); return; }
    B.box("paint", w, h, d, x, y + h / 2, z - d / 2, { c: hex(mix(G.c, "#ffffff", 0.15)) });
    B.quad("goods", w, h, x, y + h / 2, z + 0.002, G.uv);
  }
  M.item = item;
  // a tier of a shelf packed edge to edge with facings, the way a shop fills one
  function fill(B, cats, x0, x1, y, z, room, rnd) {
    let x = x0;
    while (x < x1 - 0.05) {
      const list = GOODS[cats[Math.floor(rnd() * cats.length)]], G = list[Math.floor(rnd() * list.length)];
      const k = G.h > room ? room / G.h : 1, w = G.w * k + (G.round ? 0.006 : 0.012); let n = 2 + Math.floor(rnd() * 3); if (G.w > 0.4) n = 1;
      for (let i = 0; i < n && x + w <= x1; i++) { if (rnd() > 0.05) { item(B, G, x + w / 2, y, z - rnd() * 0.015, k); if (G.h * k * 2 < room && !G.round && !G.tilt) item(B, G, x + w / 2, y + G.h * k, z - 0.01, k); } x += w; }
      if (n === 0 || x + 0.05 >= x1) break;
      if (x + w > x1) break;
    }
  }
  M.fill = fill;

  // ---- a room being built --------------------------------------------------------------------------------------------------------------------
  // R carries the plan: colliders (in the room's own frame), browse posts, queue, staff posts, seats.
  function Frame(R, B, root, rnd, d) { this.R = R; this.B = B; this.root = root; this.rnd = rnd; this.d = d; }
  const F = Frame.prototype; M.Frame = Frame; M.someone = b => someone(b); M.uniform = (f, c, chef) => uniform(f, c, chef);
  // run f in a frame at x,z turned ry; solid: [w, d] adds a collider of that footprint centred dz in front
  F.at = function (x, z, ry, f, y) { this.B.push(x, y || 0, z, ry || 0); this.o = { x, z, ry: ry || 0 }; try { f.call(this, this.B); } finally { this.B.pop(); } return this; };
  F.w = function (lx, lz) { const o = this.o, c = Math.cos(o.ry), s = Math.sin(o.ry); return [o.x + lx * c + lz * s, o.z - lx * s + lz * c]; };
  F.solid = function (w, dp, lx, lz) { const p = this.w(lx || 0, lz || 0), c = Math.abs(Math.cos(this.o.ry)), s = Math.abs(Math.sin(this.o.ry)), hx = (w * c + dp * s) / 2, hz = (w * s + dp * c) / 2; this.R.colliders.push({ x0: p[0] - hx, x1: p[0] + hx, z0: p[1] - hz, z1: p[1] + hz }); };
  F.post = function (lx, lz, yaw, kind) { const p = this.w(lx, lz); this.R.posts.push({ x: p[0], z: p[1], yaw: this.o.ry + yaw, kind: kind || "browse" }); };
  F.sign = function (text, sub, bg, ink, w, h, x, y, z, ry, mood, lit) { const uv = signUv(text, sub, bg, ink, mood || "shop", w, h, text + this.d.key); this.B.push(x, y, z, ry || 0); this.B.plate("darksteel", w + 0.06, h + 0.06, 0.07, 0, 0, -0.045); this.B.quad(lit === false ? "goods" : "goodslit", w, h, 0, 0, 0, uv); this.B.pop(); };

  // ---- fixtures ------------------------------------------------------------------------------------------------------------------------------
  // a shelf unit facing +z, its back at z = 0; hero: things you can buy, standing on the top two tiers
  F.shelf = function (x, z, len, ry, o) {
    o = o || {}; const rnd = this.rnd, d = this.d, H = o.h || 1.55, dp = o.dp || 0.42, body = o.mat || d.fix, tint = o.c !== undefined ? o.c : d.fixC;
    this.at(x, z, ry, B => {
      const n = o.tiers || Math.max(3, Math.round(H / 0.38)), step = (H - 0.16) / n;
      B.box(body, len, H, 0.03, 0, H / 2, 0.015, { c: tint });
      B.box(body, len, 0.12, dp, 0, 0.06, dp / 2, { c: mix(d.trim, "#1a1c20", 0.5) });
      for (const s of [-1, 1]) B.box(body, 0.035, H, dp, s * (len / 2 - 0.017), H / 2, dp / 2, { c: tint });
      const hero = o.hero || [], heroT = hero.length ? Math.ceil(hero.length / Math.max(1, Math.floor((len - 0.2) / 0.36))) : 0, top = n - 1 - (H > 1.8 ? Math.round((H - 1.55) / step) : 0);
      for (let t = 0; t < n; t++) {
        const y = 0.13 + t * step, room = step - 0.05;
        B.box(body, len - 0.07, 0.022, dp, 0, y, dp / 2, { c: tint });
        B.quad("goods", len - 0.07, 0.034, 0, y - 0.002, dp + 0.004, [GOODS.strip.uv[0], GOODS.strip.uv[1], GOODS.strip.uv[0] + (GOODS.strip.uv[2] - GOODS.strip.uv[0]) * Math.max(1, Math.floor(Math.min(1, len / 4) * 12)) * 42 / 512, GOODS.strip.uv[3]]);
        if (heroT && t <= top && t > top - heroT) continue;
        if (o.spines) { const m = Math.max(1, Math.round((len - 0.1) / 0.6)), w = (len - 0.1) / m; for (let i = 0; i < m; i++) { if (rnd() < 0.16) { const cs = GOODS.cover; for (let q = 0; q < 3; q++) item(B, cs[Math.floor(rnd() * 12)], -len / 2 + 0.05 + (i + 0.2 + q * 0.3) * w, y + 0.012, dp - 0.06, Math.min(1.2, room / 0.2)); } else { const S = GOODS.spines[Math.floor(rnd() * 8)], h = Math.min(room, 0.25); B.box("paint", w, h * 0.96, 0.16, -len / 2 + 0.05 + (i + 0.5) * w, y + 0.012 + h / 2, dp - 0.15, { c: 0xd9ceb4 }); B.quad("goods", w, h, -len / 2 + 0.05 + (i + 0.5) * w, y + 0.012 + h / 2, dp - 0.068, S.uv); } } }
        else fill(B, o.goods || d.goods, -len / 2 + 0.05, len / 2 - 0.05, y + 0.012, dp - 0.03, room, rnd);
      }
      if (o.cap !== false) { B.box(body, len, 0.05, dp + 0.02, 0, H + 0.025, dp / 2, { c: d.trim }); }
      if (o.led) B.box("warmled", len - 0.1, 0.02, 0.04, 0, H - 0.01, dp - 0.03);
      if (o.title) { const w = Math.min(1.9, len * 0.6), uv = signUv(o.title, "", d.trim, isDark(d.trim) ? "#ffffff" : "#20242a", "shop", w, 0.24, d.key); B.plate("darksteel", w + 0.04, 0.28, 0.03, 0, H + 0.24, dp * 0.5 - 0.02); B.quad("goods", w, 0.24, 0, H + 0.24, dp * 0.5, uv); }
      // the things you can pick up
      if (hero.length) {
        const per = Math.ceil(hero.length / heroT), unit = new T.Group(); unit.position.set(x, 0, z); unit.rotation.y = ry; this.root.add(unit);
        hero.forEach((it, i) => { const row = Math.floor(i / per), c = i % per, m = Math.min(per, hero.length - row * per), mesh = inItemMesh(it); mesh.position.set((c - (m - 1) / 2) * Math.min(0.5, (len - 0.3) / m), 0.145 + (top - row) * step, dp - 0.14); const hT = mesh.userData.top || 0.3; if (hT > step - 0.05 && row > 0) mesh.scale.setScalar((step - 0.05) / hT); unit.add(mesh); this.R.items.push({ it, mesh, unit, shelf: o.si || 0, index: i, shelfItems: hero, face: ry }); });
      }
      if (!o.noSolid) this.solid(len, dp + 0.06, 0, dp / 2);
      if (!o.noPost) for (let p = -len / 2 + 0.5; p <= len / 2 - 0.4; p += 1.05) this.post(p, dp + 0.5, PI);
    });
    return this;
  };
  F.gondola = function (x, z, len, ry, o) {           // two shelves back to back with an end cap
    o = o || {}; const c = Math.sin(ry || 0) * 0.005, e = Math.cos(ry || 0) * 0.005;
    this.shelf(x + c, z + e, len, ry, Object.assign({}, o, { hero: o.heroA, si: o.siA, title: o.titleA }));
    this.shelf(x - c, z - e, len, (ry || 0) + PI, Object.assign({}, o, { hero: o.heroB, si: o.siB, title: o.titleB }));
    return this;
  };
  F.fridge = function (x, z, len, ry, cats) {
    const rnd = this.rnd;
    this.at(x, z, ry, B => {
      const H = 2.15, dp = 0.72, n = Math.max(1, Math.round(len / 0.8)), w = len / n;
      B.box("plastic", len, H, 0.05, 0, H / 2, 0.03, { c: 0xf0f4f6 }); B.box("steel", len, 0.28, dp, 0, H - 0.14 + 0.28, dp / 2); B.box("steel", len, 0.16, dp, 0, 0.08, dp / 2);
      B.quad("goodslit", len - 0.1, 0.2, 0, H + 0.14, dp + 0.006, signUv("COLD DRINKS  冷たい飲み物", "", this.d.trim, isDark(this.d.trim) ? "#ffffff" : "#222222", "shop", 5, 0.25, this.d.key));
      for (let i = 0; i <= n; i++) B.box("steel", 0.045, H, dp, -len / 2 + i * w, H / 2, dp / 2);
      for (let i = 0; i < n; i++) {
        const cx = -len / 2 + (i + 0.5) * w;
        for (let t = 0; t < 6; t++) { const y = 0.2 + t * 0.31; B.box("chrome", w - 0.06, 0.012, dp - 0.12, cx, y, dp / 2 - 0.03); fill(B, cats || ["bottle", "bottle", "can"], cx - w / 2 + 0.05, cx + w / 2 - 0.05, y + 0.01, dp - 0.14, 0.28, rnd); }
        B.box("led", 0.03, H - 0.3, 0.03, cx - w / 2 + 0.05, H / 2, dp - 0.06);
        B.box("glass", w - 0.05, H - 0.2, 0.015, cx, H / 2 + 0.08, dp); B.box("chrome", 0.025, 0.7, 0.03, cx + w / 2 - 0.1, 1.15, dp + 0.03);
      }
      this.solid(len, dp, 0, dp / 2); for (let p = -len / 2 + 0.5; p < len / 2 - 0.3; p += 1.2) this.post(p, dp + 0.55, PI, "reach");
    });
    return this;
  };
  F.chiller = function (x, z, len, ry, cats) {          // an open multi-deck: bento, sandwiches, onigiri
    const rnd = this.rnd;
    this.at(x, z, ry, B => {
      const H = 2.0, dp = 0.8;
      B.box("plastic", len, H, 0.05, 0, H / 2, 0.03, { c: 0xf4f6f7 }); B.box("plastic", len, 0.34, dp, 0, 0.17, dp / 2, { c: 0xe8ecee }); B.box("paint", len, 0.1, 0.02, 0, 0.26, dp + 0.01, { c: this.d.trim }); B.box("plastic", len, 0.1, dp * 0.7, 0, H, dp * 0.35, { c: 0xf4f6f7 }); B.box("led", len - 0.1, 0.03, 0.06, 0, H - 0.07, dp * 0.62);
      for (const s of [-1, 1]) { B.box("plastic", 0.05, H, dp * 0.7, s * len / 2, H / 2, dp * 0.35, { c: 0xf4f6f7 }); B.box("glass", 0.02, 1.0, dp * 0.3, s * len / 2, 0.84, dp * 0.84); }
      for (let t = 0; t < 4; t++) { const y = 0.36 + t * 0.38, q = dp - 0.06 - t * 0.09; B.box("chrome", len - 0.1, 0.015, q - 0.05, 0, y, q / 2); B.quad("goods", len - 0.1, 0.034, 0, y, q + 0.006, GOODS.strip.uv); fill(B, cats || ["bento", "onigiri", "bento"], -len / 2 + 0.08, len / 2 - 0.08, y + 0.01, q - 0.02, 0.3, rnd); }
      this.solid(len, dp, 0, dp / 2); for (let p = -len / 2 + 0.5; p < len / 2 - 0.3; p += 1.1) this.post(p, dp + 0.5, PI, "reach");
    });
    return this;
  };
  // the counter: customers on its +z side, staff behind it on -z
  F.counter = function (x, z, len, ry, o) {
    o = o || {}; const d = this.d;
    this.at(x, z, ry, B => {
      const c = o.c || d.trim;
      B.box(o.mat || d.counterM || "wood", len, 0.96, 0.62, 0, 0.48, 0, { c: o.body || d.counterC || c }); B.box(d.topM || "marble", len + 0.1, 0.05, 0.74, 0, 0.985, 0, { c: d.topC || 0xffffff });
      B.box("darksteel", len, 0.08, 0.54, 0, 0.04, -0.01); for (let p = -len / 2 + 0.25; p < len / 2; p += 0.5) B.box("wood", 0.03, 0.8, 0.02, p, 0.52, 0.32, { c: mix(d.counterC || c, "#000000", 0.25) });
      const tills = o.tills || 1, step = len / tills;
      for (let i = 0; i < tills; i++) { const tx = -len / 2 + step * (i + 0.5);
        B.box("plastic", 0.34, 0.03, 0.3, tx, 1.02, -0.06, { c: 0x22262b }); B.box("plastic", 0.03, 0.2, 0.03, tx, 1.12, -0.12, { c: 0x22262b }); B.box("plastic", 0.36, 0.25, 0.03, tx, 1.3, -0.1, { c: 0x1a1d21, rx: -0.15 }); B.box("led", 0.32, 0.21, 0.004, tx, 1.3, -0.082, { rx: -0.15, c: 0x9fd6c0 }); B.box("plastic", 0.1, 0.05, 0.16, tx + 0.28, 1.035, 0.16, { c: 0x2c3036 }); B.box("rubber", 0.3, 0.012, 0.2, tx - 0.3, 1.016, 0.14);
        const s = this.w(tx, -0.75); this.R.staffAt.push({ x: s[0], z: s[1], yaw: (ry || 0), till: i === 0 }); }
      if (o.snack) { const sx = len / 2 - 0.45; B.box("steel", 0.7, 0.06, 0.45, sx, 1.04, 0); B.box("glass", 0.7, 0.42, 0.45, sx, 1.27, 0); B.box("warmled", 0.64, 0.02, 0.05, sx, 1.47, 0.1); for (let i = 0; i < 12; i++) B.geo("fabric", ball, sx - 0.26 + (i % 4) * 0.17, 1.1 + Math.floor(i / 4) * 0.0, -0.12 + Math.floor(i / 4) * 0.12, { sc: [0.055, 0.035, 0.045], c: i % 2 ? 0xb8702c : 0xf2e8d4 }); B.box("chrome", 0.66, 0.012, 0.42, sx, 1.24, 0); for (let i = 0; i < 8; i++) B.geo("fabric", ball, sx - 0.26 + (i % 4) * 0.17, 1.275, -0.08 + Math.floor(i / 4) * 0.15, { sc: [0.06, 0.04, 0.05], c: 0xc9843c }); }
      for (let i = 0; i < 3; i++) item(B, GOODS.snack[(i * 5) % 12], -len / 2 + 0.16 + i * 0.1, 1.01, 0.3, 0.45);
      this.solid(len + 0.1, 0.8);
      // the line of people waiting to pay, out from the first till and then along
      const q = o.queue || 5; for (let i = 0; i < q; i++) { const lx = -len / 2 + step * 0.5 - (o.qside || 0) * Math.max(0, i - 1) * 0.85, lz = i === 0 ? 0.85 : i === 1 ? 1.65 : 1.65 + (o.qside ? 0 : (i - 1) * 0.8), p = this.w(lx, lz); this.R.queue.push({ x: p[0], z: p[1], yaw: (ry || 0) + (i < 2 || !o.qside ? PI : o.qside * PI / 2) }); }
      this.R.till = { x, z, ry: ry || 0 };
    });
    return this;
  };
  F.table = function (x, z, w, dp, o) {                   // a display table, something laid out on it, people all round it
    o = o || {}; const rnd = this.rnd, d = this.d, h = o.h || 0.82;
    this.at(x, z, o.ry || 0, B => {
      B.box("wood", w, 0.06, dp, 0, h, 0, { c: o.c || d.tableC || "#c9a27a" }); for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.box(o.leg || "darksteel", 0.06, h, 0.06, sx * (w / 2 - 0.08), h / 2, sz * (dp / 2 - 0.08)); B.box("wood", w - 0.16, 0.03, dp - 0.16, 0, 0.22, 0, { c: o.c || d.tableC || "#c9a27a" });
      const y = h + 0.03;
      if (o.kind === "shirts") { const cols = o.cols || d.cloth; for (let lv = 0; lv < 2; lv++) for (let ix = 0; ix < Math.floor(w / 0.36); ix++) for (let iz = 0; iz < 2; iz++) { const n = 3 + Math.floor(rnd() * 5), c = cols[(ix + iz * 2 + lv) % cols.length]; for (let k = 0; k < n; k++) B.box("velvet", 0.28, 0.028, 0.32, -w / 2 + 0.24 + ix * 0.36 + rnd() * 0.012, (lv ? 0.235 : y) + 0.016 + k * 0.031, (iz - 0.5) * 0.42, { c: mix(c, "#ffffff", k % 2 * 0.06) }); } }
      else if (o.kind === "books") { for (let ix = 0; ix < Math.floor(w / 0.19); ix++) for (let iz = 0; iz < Math.floor(dp / 0.26); iz++) { const n = 1 + Math.floor(rnd() * 9), G = GOODS.cover[Math.floor(rnd() * 12)], px = -w / 2 + 0.13 + ix * 0.19, pz = -dp / 2 + 0.16 + iz * 0.26, hh = n * 0.024; B.box("paint", 0.13, hh, 0.19, px, y + hh / 2, pz, { c: 0xe6dcc4 }); B.quad("goods", 0.13, 0.19, px, y + hh + 0.002, pz, G.uv, { rx: -PI / 2 }); } const G = GOODS.cover[3]; B.plate("wood", 0.5, 0.34, 0.03, 0, y + 0.42, 0, { c: 0x4a3322 }); B.quad("goods", 0.46, 0.3, 0, y + 0.42, 0.018, signUv("今月の本", "staff picks", "#f6efdc", "#7a2a1a", "retro", 0.46, 0.3, "picks")); B.quad("goods", 0.46, 0.3, 0, y + 0.42, -0.018, signUv("今月の本", "staff picks", "#f6efdc", "#7a2a1a", "retro", 0.46, 0.3, "picks"), { ry: PI }); B.box("darksteel", 0.03, 0.26, 0.03, 0, y + 0.13, 0); }
      else if (o.kind === "phones") { for (let ix = 0; ix < Math.floor(w / 0.34); ix++) for (const s of [-1, 1]) { const px = -w / 2 + 0.2 + ix * 0.34; B.push(px, y, s * dp * 0.27, s > 0 ? 0 : PI); B.box("chrome", 0.05, 0.1, 0.05, 0, 0.05, 0); B.box("plastic", 0.085, 0.17, 0.01, 0, 0.14, 0.02, { c: 0x121418, rx: -0.5 }); B.quad("goodslit", 0.075, 0.155, 0, 0.143, 0.027, GOODS.box[(ix * 3 + (s > 0 ? 1 : 0)) % 12].uv, { rx: -0.5 }); B.pop(); } }
      else { const kinds = o.goods || d.goods; for (const s of [-1, 1]) { B.push(0, 0, 0, s > 0 ? 0 : PI); for (let t = 0; t < 3; t++) fill(B, kinds, -w / 2 + 0.08 + t * 0.12, w / 2 - 0.08 - t * 0.12, y + t * 0.16, dp / 2 - 0.05 - t * 0.12, 0.3, rnd); B.pop(); } B.box("wood", w - 0.3, 0.16, dp - 0.3, 0, y + 0.08, 0, { c: o.c || "#c9a27a" }); B.box("wood", w - 0.5, 0.32, dp - 0.55, 0, y + 0.16, 0, { c: o.c || "#c9a27a" }); }
      this.solid(w, dp); for (let p = -w / 2 + 0.4; p <= w / 2 - 0.3; p += 1.0) { this.post(p, dp / 2 + 0.45, PI, "look"); this.post(p, -dp / 2 - 0.45, 0, "look"); }
    });
    return this;
  };
  F.rail = function (x, z, len, ry, o) {                  // clothes on a rail
    o = o || {}; const rnd = this.rnd, cols = o.cols || this.d.cloth;
    this.at(x, z, ry, B => {
      const h = o.h || 1.5; rod(B, "chrome", 0.016, len, 0, h, 0, { rz: PI / 2 }); for (const s of [-1, 1]) { rod(B, "chrome", 0.016, h, s * len / 2, h / 2, 0); B.box("chrome", 0.04, 0.02, 0.5, s * len / 2, 0.01, 0); }
      let px = -len / 2 + 0.08, c = cols[Math.floor(rnd() * cols.length)], run = 0;
      while (px < len / 2 - 0.05) { if (run-- <= 0) { c = cols[Math.floor(rnd() * cols.length)]; run = 3 + Math.floor(rnd() * 5); } const k = 0.9 + rnd() * 0.25; B.geo("velvet", shirtG, px, h - 0.06, 0, { sc: [0.85, k, 1], ry: PI / 2 + (rnd() - 0.5) * 0.25, c: mix(c, "#ffffff", rnd() * 0.08) }); B.box("chrome", 0.006, 0.07, 0.006, px, h - 0.03, 0); px += 0.06 + rnd() * 0.022; }
      if (!o.wall) this.solid(len, 0.55); else this.solid(len, 0.6);
      for (let p = -len / 2 + 0.45; p < len / 2 - 0.2; p += 1.1) { this.post(p, 0.72, PI, "reach"); if (!o.wall) this.post(p, -0.72, 0, "reach"); }
    });
    return this;
  };
  F.bust = function (x, z, ry, c, y) { this.at(x, z, ry, B => { const e = (k, X, Y, Z, a, b, q, o) => B.geo(k, ball, X, Y, Z, Object.assign({ sc: [a, b, q], c }, o)), sh = mix(c, "#000000", 0.18); rod(B, "darksteel", 0.17, 0.02, 0, 0.01, 0, { n: 20 }); rod(B, "chrome", 0.016, 0.8, 0, 0.4, 0);
    B.geo("velvet", jacket, 0, 0.72, 0, { sc: [1, 1, 0.62], c }); for (const q of [-1, 1]) { B.geo("velvet", sleeve, q * 0.245, 1.12, 0, { c, rz: q * 0.1 }); e("velvet", q * 0.198, 1.385, 0, 0.066, 0.06, 0.07); B.box("velvet", 0.07, 0.3, 0.012, q * 0.055, 1.28, 0.125, { c: sh, rz: q * 0.28, rx: -0.06 }); B.box("velvet", 0.1, 0.02, 0.012, q * 0.1, 0.95, 0.12, { c: sh }); } B.box("velvet", 0.07, 0.26, 0.01, 0, 1.3, 0.122, { c: isDark(c) ? 0xf4f1ea : 0x2a3040 }); for (const q of [1.08, 1.0]) rod(B, "plastic", 0.011, 0.008, 0.02, q, 0.123, { rx: PI / 2, c: 0x2a2420 }); rod(B, "wood", 0.052, 0.1, 0, 1.51, 0, { c: 0xc9a27a }); e("wood", 0, 1.57, 0, 0.05, 0.025, 0.05, { c: 0xc9a27a });
    if (!y) this.solid(0.45, 0.45); }, y); return this; };
  F.pendant = function (x, y, z, o) { o = o || {}; const B = this.B, H = this.R.H, s = o.s || 1, c = o.c || this.d.trim; B.box("darksteel", 0.014, Math.max(0.1, H - y - 0.3), 0.014, x, y + 0.3 * s + Math.max(0.1, H - y - 0.3) / 2, z); if (o.kind === "globe") B.geo("warmled", ball, x, y + 0.15, z, { sc: [0.16 * s, 0.16 * s, 0.16 * s] }); else if (o.kind === "paper") { B.geo("warmled", ball, x, y + 0.15, z, { sc: [0.3 * s, 0.24 * s, 0.3 * s], c: o.c || 0xfff0d8 }); for (const k of [-0.5, 0, 0.5]) rod(B, "wood", 0.302 * s * Math.sqrt(1 - k * k), 0.008, x, y + 0.15 + k * 0.24 * s, z, { c: 0x8a6a48, n: 20 }); } else { B.geo("paint", shade, x, y, z, { sc: [s, s, s], c: c }); B.geo("warmled", ball, x, y + 0.08, z, { sc: [0.08 * s, 0.08 * s, 0.08 * s] }); } return this; };
  // somewhere to eat: a table for two or four, dishes on it, seats taken by diners
  F.dine = function (x, z, seats, o) {
    o = o || {}; const rnd = this.rnd, d = this.d, w = seats > 2 ? 1.3 : 0.7;
    this.at(x, z, o.ry || 0, B => {
      const c = o.c || d.tableC || "#8a5a34"; B.box("wood", w, 0.05, 0.75, 0, 0.73, 0, { c }); B.box("darksteel", 0.09, 0.7, 0.09, 0, 0.36, 0); B.box("plastic", w * 0.6, 0.03, 0.5, 0, 0.015, 0, { c: 0x26282c });
      for (const s of [-1, 1]) for (let i = 0; i < seats / 2; i++) {
        const sx = seats > 2 ? (i - 0.5) * 0.62 : 0, sz = s * 0.72;
        if (o.bench) { if (i === 0) { B.box("velvet", w, 0.1, 0.46, 0, 0.42, sz, { c: o.seat || d.trim }); B.box("wood", w, 0.38, 0.44, 0, 0.19, sz, { c: mix(c, "#000000", 0.3) }); B.box("velvet", w, 0.62, 0.09, 0, 0.8, sz + s * 0.26, { c: o.seat || d.trim }); B.box("wood", w + 0.04, 0.05, 0.13, 0, 1.13, sz + s * 0.26, { c }); } }
        else { B.box("wood", 0.4, 0.04, 0.4, sx, 0.45, sz, { c }); for (const a of [-1, 1]) for (const b of [-1, 1]) B.box("wood", 0.035, 0.44, 0.035, sx + a * 0.17, 0.22, sz + b * 0.17, { c }); B.box("wood", 0.4, 0.09, 0.03, sx, 0.84, sz + s * 0.18, { c }); for (const a of [-1, 1]) B.box("wood", 0.035, 0.46, 0.035, sx + a * 0.17, 0.66, sz + s * 0.18, { c }); }
        const p = this.w(sx, sz + s * 0.07); this.R.diners.push({ x: p[0], z: p[1], yaw: (o.ry || 0) + (s > 0 ? PI : 0), y: 0 });
        B.geo("plastic", bowlG, sx, 0.757, s * 0.18, { c: [0xf4f1e8, 0x1d2a44, 0x8a1f1a][Math.floor(rnd() * 3)] }); rod(B, "plastic", 0.1, 0.012, sx, 0.815, s * 0.18, { c: [0xb8742c, 0xe8d9a0, 0x7a3a1a][Math.floor(rnd() * 3)], n: 14 }); rod(B, "glass", 0.03, 0.11, sx + 0.19, 0.81, s * 0.12); B.box("wood", 0.008, 0.008, 0.22, sx - 0.17, 0.762, s * 0.18, { c: 0xc8372d });
      }
      rod(B, "plastic", 0.025, 0.12, w * 0.5 - 0.1, 0.815, 0, { c: 0x5a1a12 }); B.box("wood", 0.12, 0.1, 0.1, w * 0.5 - 0.24, 0.805, 0, { c: 0xc9a27a });
      this.solid(w, o.bench ? 2.1 : 1.85);
    });
    return this;
  };
  F.plant = function (x, z, big) { propPut(this.root, big ? "potted_plant_01" : "potted_plant_02", x, 0, z, x * 3, { h: big ? 1.55 : 0.9 }); this.R.colliders.push({ x0: x - 0.3, x1: x + 0.3, z0: z - 0.3, z1: z + 0.3 }); return this; };

  // ---- ceilings: the structure that gives a room its character -----------------------------------------------------------------------------
  // f(frame, W, D, H). Each returns the height at which the walls are met, so wall pieces stay under it.
  const seg = (B, k, x0, y0, x1, y1, t, len, z, c) => { const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy); B.box(k, L + t * 0.25, t, len, (x0 + x1) / 2, (y0 + y1) / 2, z, { rz: Math.atan2(dy, dx), c }); };
  const CEIL = {
    vault(f, W, D, H) {                                  // a barrel of boards on laminated ribs
      const B = f.B, d = f.d, n = 16, sp = H * 0.56, pt = i => { const a = PI * i / n; return [-Math.cos(a) * W / 2, sp + Math.sin(a) * (H - sp)]; };
      for (let i = 0; i < n; i++) { const a = pt(i), b = pt(i + 1); seg(B, d.ceilM || "boards", a[0], a[1], b[0], b[1], 0.06, D, 0, d.ceilC); }
      for (let z = -D / 2 + 0.8; z < D / 2; z += 2.0) for (let i = 0; i < n; i++) { const a = pt(i), b = pt(i + 1), k = 0.975; seg(B, "wood", a[0] * k, a[1] - 0.12, b[0] * k, b[1] - 0.12, 0.2, 0.16, z, d.beamC); }
      for (const s of [-1, 1]) { B.box("wood", 0.3, 0.3, D, s * (W / 2 - 0.15), sp - 0.1, 0, { c: d.beamC }); B.box("warmled", 0.05, 0.05, D - 0.5, s * (W / 2 - 0.36), sp + 0.06, 0); }
      for (let z = -D / 2 + 2.3; z < D / 2 - 1; z += 3.4) f.pendant(0, H - 2.2, z, { kind: d.lamp, s: 1.5, c: d.lampC });
      return sp - 0.25;
    },
    coffer(f, W, D, H) {
      const B = f.B, d = f.d, nx = Math.max(4, Math.round(W / 2)), nz = Math.max(3, Math.round(D / 2)), cx = W / nx, cz = D / nz, dp = 0.42;
      B.box(d.ceilM || "concrete", W, 0.1, D, 0, H + 0.02, 0, { c: d.ceilC });
      for (let i = 0; i <= nx; i++) B.box(d.ceilM || "concrete", 0.22, dp, D, -W / 2 + i * cx, H - dp / 2, 0, { c: d.beamC }); for (let j = 0; j <= nz; j++) B.box(d.ceilM || "concrete", W, dp, 0.22, 0, H - dp / 2, -D / 2 + j * cz, { c: d.beamC });
      for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const x = -W / 2 + (i + 0.5) * cx, z = -D / 2 + (j + 0.5) * cz; if ((i + j) % 2 === 0) B.box(d.warm ? "warmled" : "led", cx - 0.9, 0.04, cz - 0.9, x, H - 0.06, z); else { rod(B, "darksteel", 0.09, 0.2, x, H - 0.3, z); rod(B, "warmled", 0.07, 0.02, x, H - 0.41, z); } }
      return H - dp;
    },
    lantern(f, W, D, H) {                                // a raised roof light down the middle, glazed, on slim trusses
      const B = f.B, d = f.d, low = H - 1.15, w = W * 0.42, sw = (W - w) / 2;
      for (const s of [-1, 1]) { B.box(d.ceilM || "paint", sw, 0.1, D, s * (w / 2 + sw / 2), low + 0.05, 0, { c: d.ceilC }); B.box("paint", 0.1, H - low, D, s * w / 2, (H + low) / 2, 0, { c: d.ceilC }); B.box("warmled", 0.06, 0.04, D - 0.4, s * (w / 2 - 0.1), low + 0.1, 0); for (let z = -D / 2 + 1.5; z < D / 2; z += 2.2) B.box("led", sw * 0.55, 0.03, 0.22, s * (w / 2 + sw / 2), low - 0.01, z); }
      B.box("led", w, 0.03, D, 0, H + 0.03, 0, { c: 0xbfd8ee }); for (let z = -D / 2; z <= D / 2 + 0.01; z += D / 8) { B.box("steel", w, 0.1, 0.07, 0, H - 0.03, z, { c: d.beamC }); } for (let x = -w / 2; x <= w / 2; x += w / 5) B.box("steel", 0.05, 0.08, D, x, H - 0.03, 0, { c: d.beamC });
      for (let z = -D / 2 + D / 8; z < D / 2; z += D / 4) { rod(B, "steel", 0.03, w, 0, low + 0.12, z, { rz: PI / 2 }); for (let k = -2; k <= 2; k++) { const a = k * w / 5; rod(B, "steel", 0.018, H - low - 0.15, a, (H + low) / 2, z, { rz: k * 0.18 }); } }
      return low;
    },
    folded(f, W, D, H) {                                 // origami plates, light in the valleys
      const B = f.B, d = f.d, n = Math.round(W / 2.1), w = W / n, low = H - 0.85;
      for (let i = 0; i < n; i++) { const x = -W / 2 + i * w; seg(B, d.ceilM || "paint", x, low, x + w / 2, H, 0.07, D, 0, d.ceilC); seg(B, d.ceilM || "paint", x + w / 2, H, x + w, low, 0.07, D, 0, mix(d.ceilC || "#ffffff", d.trim, 0.12)); B.box(d.warm ? "warmled" : "led", 0.09, 0.035, D - 0.3, x + (i ? 0 : 0.06), low - 0.03, 0); }
      return low;
    },
    lattice(f, W, D, H) {                                // kumiko: a fine timber grid over glowing paper
      const B = f.B, d = f.d, y = H - 0.35; B.box("paint", W, 0.08, D, 0, H, 0, { c: d.ceilC });
      const nx = Math.max(2, Math.round(W / 4.5)), nz = Math.max(2, Math.round(D / 4.5)), bx = W / nx, bz = D / nz;
      for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const x = -W / 2 + (i + 0.5) * bx, z = -D / 2 + (j + 0.5) * bz, w = bx - 0.9, l = bz - 0.9; B.box("warmled", w, 0.02, l, x, H - 0.08, z, { c: 0xffe9c8 }); for (let k = 0; k <= 8; k++) { B.box("wood", 0.035, 0.07, l, x - w / 2 + k * w / 8, y, z, { c: d.beamC }); B.box("wood", w, 0.05, 0.03, x, y, z - l / 2 + k * l / 8, { c: d.beamC }); } for (const s of [-1, 1]) { B.box("wood", 0.1, 0.3, l + 0.1, x + s * w / 2, y + 0.06, z, { c: d.beamC }); B.box("wood", w + 0.1, 0.3, 0.1, x, y + 0.06, z + s * l / 2, { c: d.beamC }); } }
      for (let i = 0; i <= nx; i++) B.box("wood", 0.3, 0.4, D, -W / 2 + i * bx, H - 0.16, 0, { c: d.beamC }); for (let j = 0; j <= nz; j++) B.box("wood", W, 0.34, 0.26, 0, H - 0.14, -D / 2 + j * bz, { c: d.beamC });
      return H - 0.4;
    },
    wave(f, W, D, H) {                                   // hung battens that roll like the sea
      const B = f.B, d = f.d, n = 7, l = D / n; B.box("paint", W, 0.08, D, 0, H + 0.02, 0, { c: mix(d.ceilC || "#333333", "#22262b", 0.55) });
      const y = (x, z) => H - 0.75 + Math.sin(x * 0.75 + z * 0.35) * 0.32 + Math.sin(z * 0.6) * 0.16;
      for (let x = -W / 2 + 0.15; x < W / 2; x += 0.3) for (let i = 0; i < n; i++) { const z0 = -D / 2 + i * l, a = y(x, z0), b = y(x, z0 + l); B.box(d.battM || "wood", 0.06, 0.16, Math.hypot(l, b - a) + 0.02, x, (a + b) / 2, z0 + l / 2, { rx: -Math.atan2(b - a, l), c: d.beamC }); }
      for (let x = -W / 2 + 1.5; x < W / 2; x += 3) for (let z = -D / 2 + 1.4; z < D / 2; z += 2.6) { B.box(d.warm ? "warmled" : "led", 0.16, 0.05, 1.5, x, y(x, z) - 0.14, z); }
      return H - 1.25;
    },
    truss(f, W, D, H) {                                  // a workshop roof: steel trusses, duct, track lights
      const B = f.B, d = f.d, low = H - 1.0; B.box("galv", W, 0.06, D, 0, H + 0.02, 0, { c: d.ceilC || 0x8a9096 }); for (let x = -W / 2; x < W / 2; x += 0.5) B.box("galv", 0.16, 0.08, D, x, H - 0.03, 0, { c: d.ceilC || 0x8a9096 });
      for (let z = -D / 2 + 1.4; z < D / 2; z += 3) { B.box("darksteel", W, 0.14, 0.12, 0, low, z, { c: d.beamC }); B.box("darksteel", W, 0.12, 0.12, 0, H - 0.12, z, { c: d.beamC }); const n = Math.round(W / 1.5), w = W / n; for (let i = 0; i < n; i++) { const x = -W / 2 + i * w; seg(B, "darksteel", x, i % 2 ? H - 0.12 : low, x + w, i % 2 ? low : H - 0.12, 0.07, 0.07, z, d.beamC); } }
      rod(B, "galv", 0.26, D - 0.6, W * 0.3, low + 0.45, 0, { rx: PI / 2, n: 18 }); for (let z = -D / 2 + 1; z < D / 2; z += 1.2) rod(B, "steel", 0.275, 0.05, W * 0.3, low + 0.45, z, { rx: PI / 2, n: 18 });
      for (const x of [-W * 0.3, 0, W * 0.12]) { B.box("darksteel", 0.05, 0.05, D - 1, x, low - 0.15, 0); for (let z = -D / 2 + 1; z < D / 2 - 0.6; z += 1.25) { rod(B, "darksteel", 0.055, 0.17, x, low - 0.28, z, { rx: 0.35 }); rod(B, "warmled", 0.045, 0.012, x, low - 0.365, z - 0.03, { rx: 0.35 }); } }
      return low - 0.1;
    },
    gassho(f, W, D, H) {                                 // a farmhouse roof: steep rafters, smoked beams
      const B = f.B, d = f.d, sp = H * 0.52; for (const s of [-1, 1]) { seg(B, "boards", s * W / 2, sp, 0, H, 0.08, D, 0, d.ceilC); for (let z = -D / 2 + 0.5; z < D / 2; z += 1.0) seg(B, "wood", s * W / 2, sp - 0.1, 0, H - 0.12, 0.17, 0.13, z, d.beamC); B.box("wood", 0.3, 0.34, D, s * (W / 2 - 0.15), sp - 0.1, 0, { c: d.beamC }); for (const k of [0.35, 0.7]) B.box("wood", 0.12, 0.14, D, s * W / 2 * (1 - k), sp + (H - sp) * k - 0.28, 0, { c: d.beamC }); }
      B.box("wood", 0.26, 0.34, D, 0, H - 0.3, 0, { c: d.beamC }); for (let z = -D / 2 + 2.2; z < D / 2; z += 3.4) { B.box("wood", W, 0.3, 0.26, 0, sp + 0.02, z, { c: d.beamC }); B.box("wood", 0.22, H - sp - 0.3, 0.22, 0, (H + sp) / 2, z, { c: d.beamC }); for (const s of [-1, 1]) { f.pendant(s * W * 0.22, sp - 0.95, z, { kind: d.lamp || "paper", s: 1, c: d.lampC }); } }
      return sp - 0.25;
    },
    dome(f, W, D, H) {
      const B = f.B, d = f.d, low = H - 1.5, r = Math.min(W, D) * 0.34; const n = 56;
      // the flat ceiling round the opening, cut as a ring of trapezoids would be: strips stop at the circle
      const m = 24; for (let i = 0; i < m; i++) { const z = -D / 2 + (i + 0.5) * D / m, h = Math.abs(z) < r ? Math.sqrt(r * r - z * z) : 0; if (!h) B.box("paint", W, 0.08, D / m + 0.005, 0, low + 0.04, z, { c: d.ceilC }); else for (const s of [-1, 1]) B.box("paint", W / 2 - h, 0.08, D / m + 0.005, s * (h + (W / 2 - h) / 2), low + 0.04, z, { c: d.ceilC }); }
      const g = new T.SphereGeometry(r + 0.05, 32, 10, 0, TAU, 0, PI / 2); g.scale(-1, (H - low) / r, 1); B.geo("paint", g, 0, low, 0, { c: mix(d.ceilC || "#ffffff", d.trim, 0.18), s: 6 });
      for (let i = 0; i < n; i++) { const a = i / n * TAU; B.box("paint", 0.18, 0.22, TAU * r / n + 0.03, Math.cos(a) * r, low - 0.02, Math.sin(a) * r, { ry: -a, c: d.archC }); B.box("warmled", 0.05, 0.05, TAU * r / n, Math.cos(a) * (r + 0.02), low + 0.14, Math.sin(a) * (r + 0.02), { ry: -a }); }
      rod(B, "led", r * 0.22, 0.04, 0, H - 0.06, 0, { n: 24 });
      for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, R1 = (r + W / 2) / 2; const x = Math.cos(a) * R1, z = Math.sin(a) * (r + D / 2) / 2; if (Math.abs(x) < W / 2 - 0.5) { rod(B, "darksteel", 0.09, 0.03, x, low - 0.01, z); rod(B, "warmled", 0.07, 0.03, x, low - 0.02, z); } }
      // a ring lamp on cables
      for (let i = 0; i < 24; i++) { const a = i / 24 * TAU, q = r * 0.55; B.box("warmled", 0.05, 0.07, TAU * q / 24 + 0.01, Math.cos(a) * q, low - 0.35, Math.sin(a) * q, { ry: -a }); B.box("chrome", 0.06, 0.02, TAU * q / 24 + 0.01, Math.cos(a) * q, low - 0.3, Math.sin(a) * q, { ry: -a }); if (i % 6 === 0) B.box("darksteel", 0.01, H - low + 0.2, 0.01, Math.cos(a) * q, (H + low) / 2 - 0.15, Math.sin(a) * q); }
      return low;
    }
  };

  // ---- walls: f(frame, len, h) in a frame whose origin is the middle of the wall at the floor, facing into the room (+z) ------------------
  const WALL = {
    plain(f, L, h) { const B = f.B, d = f.d, n = Math.max(2, Math.round(L / 2.3)), w = L / n, lo = 2.3, c = mix(d.wallC, d.dark ? "#ffffff" : "#000000", 0.07); B.box("wood", L, 0.18, 0.05, 0, 0.09, 0.025, { c: d.beamC }); B.box("wood", L, 0.1, 0.1, 0, h - 0.05, 0.05, { c: d.beamC }); B.box("wood", L, 0.05, 0.06, 0, lo - 0.05, 0.03, { c: d.beamC });
      for (let i = 0; i < n; i++) { const x = -L / 2 + (i + 0.5) * w; for (const s of [-1, 1]) B.box("paint", 0.035, h - lo - 0.3, 0.03, x + s * (w / 2 - 0.12), (h + lo) / 2, 0.015, { c }); for (const y of [lo + 0.13, h - 0.2]) B.box("paint", w - 0.24, 0.035, 0.03, x, y, 0.015, { c }); const ph = Math.min(0.95, h - lo - 0.55); if (ph > 0.35) { const pw = ph * 1.78 > w - 0.5 ? w - 0.5 : ph * 1.78; B.box("wood", pw + 0.08, pw / 1.78 + 0.08, 0.04, x, (h + lo) / 2 - 0.02, 0.03, { c: d.beamC }); B.quad("goodslit", pw, pw / 1.78, x, (h + lo) / 2 - 0.02, 0.055, M.advert(f.R.brand, i + d.k, d.trim)); B.box("warmled", pw * 0.5, 0.025, 0.04, x, (h + lo) / 2 + pw / 3.56 + 0.1, 0.12); } } },
    arcade(f, L, h) {                                     // piers and round arches, the bay behind in a deeper colour
      const B = f.B, d = f.d, n = Math.max(2, Math.round(L / 2.7)), w = L / n, pw = 0.34, r = (w - pw) / 2, sp = Math.min(h - r - 0.25, 2.5), m = d.archM || "limestone", c = d.archC;
      for (let i = 0; i <= n; i++) { const x = -L / 2 + i * w; B.box(m, pw, sp, 0.3, x, sp / 2, 0.15, { c }); B.box(m, pw + 0.12, 0.14, 0.4, x, sp, 0.18, { c: mix(c || "#ffffff", "#ffffff", 0.3) }); B.box(m, pw + 0.1, 0.24, 0.38, x, 0.12, 0.17, { c: mix(c || "#ffffff", "#000000", 0.25) }); }
      for (let i = 0; i < n; i++) { const cx = -L / 2 + (i + 0.5) * w, k = 11; for (let j = 0; j < k; j++) { const a0 = PI * j / k, a1 = PI * (j + 1) / k, q = r + 0.1; seg(B, m, cx - Math.cos(a0) * q, sp + 0.07 + Math.sin(a0) * q, cx - Math.cos(a1) * q, sp + 0.07 + Math.sin(a1) * q, 0.24, 0.3, 0.15, j === 5 ? mix(c || "#ffffff", d.trim, 0.35) : c); } B.box("warmled", 0.3, 0.04, 0.04, cx, sp + r * 0.72, 0.06); }
      const top = sp + r + 0.32; if (h > top + 0.1) { B.box(m, L, h - top, 0.3, 0, (h + top) / 2, 0.15, { c }); B.box(m, L, 0.1, 0.42, 0, top + 0.05, 0.21, { c: mix(c || "#ffffff", "#ffffff", 0.3) }); }
    },
    tile(f, L, h) { const B = f.B, d = f.d, t = Math.min(h, 2.35); B.box("tile", L, t, 0.05, 0, t / 2, 0.025, { c: d.tileC || d.trim, s: 1.6 }); B.box("tile", L, 0.09, 0.07, 0, t + 0.045, 0.035, { c: mix(d.tileC || d.trim, "#000000", 0.35) }); B.box("granite", L, 0.14, 0.07, 0, 0.07, 0.035, { c: 0x555555 }); B.box("warmled", L - 0.3, 0.03, 0.05, 0, t + 0.11, 0.04); },
    brick(f, L, h) { const B = f.B, d = f.d; B.box("brick", L, h, 0.08, 0, h / 2, 0.04, { c: d.brickC || 0xffffff }); const n = Math.max(2, Math.round(L / 3.6)); for (let i = 0; i <= n; i++) { const x = -L / 2 + i * L / n; B.box("brick", 0.45, h, 0.2, x, h / 2, 0.1, { c: d.brickC || 0xffffff }); B.box("darksteel", 0.5, 0.06, 0.24, x, h - 0.2, 0.12); } B.box("darksteel", L, 0.16, 0.1, 0, 0.08, 0.05); },
    batten(f, L, h) { const B = f.B, d = f.d; B.box("paint", L, h, 0.02, 0, h / 2, 0.01, { c: mix(d.beamC || "#333333", "#101010", 0.6) }); for (let x = -L / 2 + 0.05; x < L / 2; x += 0.13) B.box("wood", 0.055, h, 0.05, x, h / 2, 0.045, { c: d.battC || d.beamC }); B.box("wood", L, 0.16, 0.08, 0, 0.08, 0.05, { c: mix(d.beamC || "#333333", "#000000", 0.3) }); },
    shoji(f, L, h) { const B = f.B, d = f.d, n = Math.max(2, Math.round(L / 1.5)), w = L / n, t = Math.min(h, 2.7); B.box("warmled", L, t - 0.75, 0.02, 0, (t + 0.75) / 2, 0.02, { c: 0xe8d8b4 }); B.box("wood", L, 0.72, 0.05, 0, 0.36, 0.03, { c: d.battC || d.beamC }); for (let i = 0; i <= n; i++) B.box("wood", 0.1, t, 0.1, -L / 2 + i * w, t / 2, 0.06, { c: d.beamC }); for (let i = 0; i < n; i++) for (let k = 1; k < 4; k++) B.box("wood", 0.022, t - 0.75, 0.03, -L / 2 + (i + k / 4) * w, (t + 0.75) / 2, 0.045, { c: d.beamC }); for (let y = 0.75; y <= t; y += (t - 0.75) / 6) B.box("wood", L, 0.022, 0.03, 0, y, 0.045, { c: d.beamC }); B.box("wood", L, 0.16, 0.16, 0, t + 0.06, 0.08, { c: d.beamC }); },
    concrete(f, L, h) { const B = f.B, d = f.d, n = Math.max(2, Math.round(L / 1.8)), w = L / n, m = Math.max(2, Math.round(h / 1.1)), q = h / m; for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const x = -L / 2 + (i + 0.5) * w, y = (j + 0.5) * q; B.box("concrete", w - 0.012, q - 0.012, 0.05, x, y, 0.025, { c: mix(d.concC || "#c9c7c2", "#8a8a88", ((i * 7 + j * 3) % 5) * 0.06) }); for (const a of [-1, 1]) rod(B, "darksteel", 0.014, 0.01, x + a * w * 0.3, y, 0.053, { rx: PI / 2 }); } },
    books(f, L, h) {                                      // shelves to the spring of the roof, a rail and a ladder, a gallery line of light
      const B = f.B, d = f.d, rnd = f.rnd, t = Math.min(h, 4.2), n = Math.max(2, Math.round(L / 1.25)), w = L / n, m = Math.floor((t - 0.3) / 0.34);
      B.box("wood", L, t, 0.03, 0, t / 2, 0.015, { c: mix(d.beamC, "#000000", 0.3) }); for (let i = 0; i <= n; i++) B.box("wood", 0.06, t, 0.36, -L / 2 + i * w, t / 2, 0.18, { c: d.beamC });
      for (let j = 0; j <= m; j++) { const y = 0.16 + j * (t - 0.2) / m; B.box("wood", L, 0.03, 0.34, 0, y, 0.17, { c: d.beamC }); if (j < m && y > 2.1) for (let i = 0; i < n; i++) { const S = GOODS.spines[Math.floor(rnd() * 8)], k = (w - 0.08) / 2; for (const s of [0, 1]) { if (rnd() < 0.06) continue; B.quad("goods", k, 0.25, -L / 2 + i * w + 0.04 + k * (s + 0.5), y + 0.14, 0.27, GOODS.spines[Math.floor(rnd() * 8)].uv); } B.box("paint", w - 0.08, 0.24, 0.14, -L / 2 + (i + 0.5) * w, y + 0.135, 0.19, { c: 0xcfc2a4 }); } }
      B.box("wood", L, 0.18, 0.44, 0, t + 0.07, 0.22, { c: d.beamC }); rod(B, "chrome", 0.02, L - 0.3, 0, 2.32, 0.44, { rz: PI / 2 });
      const lx = L * 0.22; for (const s of [-1, 1]) B.box("wood", 0.05, t * 0.98, 0.07, lx + s * 0.22, t * 0.48, 0.62 - 0.08, { rx: -0.07, c: 0xb98a5a }); for (let y = 0.35; y < t - 0.3; y += 0.32) B.box("wood", 0.42, 0.035, 0.07, lx, y, 0.66 - y * 0.07, { c: 0xb98a5a });
    }
  };
  M.CEIL = CEIL; M.WALL = WALL;

  // ---- palettes: [wall, accent/trim, timber, counter, ceiling, cloth colours] --------------------------------------------------------------
  const PALETTES = {
    fresh:  ["#f3f5ef", "#0a6b42", "#c49a6c", "#dfe7df", "#fbfbf7"], sea:   ["#e6eef0", "#1d5f86", "#b89470", "#c9dbe2", "#f6fafb"], brickw: ["#efe3d2", "#a8482c", "#7a4a2e", "#8a4a32", "#f3ead9"],
    ink:    ["#3a3f46", "#d0a24a", "#4a3a2e", "#22262b", "#4a4f56"], moss:  ["#e4e6d6", "#4d6a3a", "#8a6a48", "#6a7a52", "#f4f3e6"], plum:   ["#eee2e6", "#7a3350", "#8a5a48", "#7a4458", "#faf3f4"],
    sand:   ["#efe7d8", "#b9793a", "#a87a4c", "#d8c19c", "#faf6ec"], navy:  ["#2f3f58", "#e0b050", "#6a4a32", "#24324a", "#3d4f6a"], coral:  ["#f8ebe4", "#d9604a", "#c9a27a", "#f0cdbf", "#fffaf6"],
    cedar:  ["#e8dcc6", "#8a2f22", "#5a3a24", "#6a432a", "#dcc8a8"], mint:  ["#e6f2ec", "#2e8f78", "#d0b48c", "#bfe0d2", "#fbfefc"], stone:  ["#dcdad4", "#4a5058", "#6a5a4a", "#a8a49c", "#eceae4"]
  };
  const CLOTH = { wear: ["#2a3550", "#e8e4da", "#7a4a3a", "#8a9a7a", "#22262b", "#c9b08a", "#5a6f8a", "#a83a32"], soft: ["#d8a48c", "#b85a50", "#5a7a9a", "#f4f0e8", "#5a6a48", "#c8742e", "#2e3a4e"] };
  // what a kind of shop may look like. Lists of different lengths, walked together, so the combinations do not repeat for a long while.
  const STYLE = {
    eleven:   { W: 15, D: 12, H: 4.3, ceil: ["lantern", "folded", "coffer", "wave", "truss"], wall: ["tile", "plain", "batten", "arcade"], floor: ["terrazzo", "tile", "granite"], pal: ["fresh", "coral", "sea", "sand", "mint", "stone", "moss"] },
    petmart:  { W: 16, D: 14, H: 4.8, ceil: ["vault", "truss", "wave", "lantern"], wall: ["batten", "tile", "brick", "plain", "concrete"], floor: ["concrete", "terrazzo", "boards"], pal: ["sea", "moss", "sand", "mint", "coral"] },
    pharmacy: { W: 16, D: 14, H: 4.6, ceil: ["folded", "dome", "coffer", "lantern", "vault"], wall: ["arcade", "tile", "plain", "shoji"], floor: ["terrazzo", "marble", "oak"], pal: ["mint", "fresh", "stone", "sea", "sand"] },
    books:    { W: 16, D: 14, H: 5.8, ceil: ["vault", "gassho", "coffer", "dome", "lantern"], wall: ["books"], floor: ["parquet", "boards", "carpet", "oak"], pal: ["cedar", "moss", "navy", "plum", "sand"] },
    clothes:  { W: 16, D: 15, H: 5.0, ceil: ["dome", "truss", "wave", "vault", "coffer", "folded"], wall: ["arcade", "brick", "batten", "concrete", "plain"], floor: ["parquet", "concrete", "marble", "oak"], pal: ["sand", "ink", "plum", "stone", "brickw", "navy"] },
    arms:     { W: 14, D: 11, H: 4.4, ceil: ["truss", "coffer"], wall: ["brick", "concrete", "batten"], floor: ["concrete", "boards"], pal: ["ink", "stone", "cedar"] },
    dokoto:   { W: 22, D: 17, H: 5.0, ceil: ["wave", "lantern", "folded", "coffer", "truss"], wall: ["batten", "tile", "concrete", "plain"], floor: ["terrazzo", "concrete", "granite"], pal: ["stone", "sea", "coral", "ink", "navy"] },
    plaza:    { W: 24, D: 18, H: 6.6, ceil: ["dome", "vault", "lantern", "coffer"], wall: ["arcade", "batten", "brick"], floor: ["marble", "terrazzo", "parquet", "slate"], pal: ["sand", "moss", "brickw", "plum"] },
    ramen:    { W: 16, D: 13, H: 5.0, ceil: ["truss", "gassho", "lattice", "coffer"], wall: ["tile", "brick", "batten"], floor: ["slate", "tile", "concrete"], pal: ["cedar", "ink", "brickw", "navy", "sand"] },
    sushi:    { W: 20, D: 15, H: 5.4, ceil: ["wave", "lattice", "lantern", "vault"], wall: ["batten", "tile", "shoji"], floor: ["terrazzo", "oak", "slate"], pal: ["coral", "sea", "sand", "cedar"] },
    sushiya:  { W: 17, D: 13, H: 4.8, ceil: ["lattice", "gassho", "wave"], wall: ["shoji", "batten", "plain"], floor: ["slate", "boards"], pal: ["cedar", "sand", "stone", "moss"] }
  };
  STYLE.street = STYLE.clothes;
  const GOODSOF = { eleven: ["snack", "snack", "cup", "can", "bottle"], petmart: ["petfood", "petfood", "tin", "snack"], pharmacy: ["med", "med", "care"], books: ["cover"], clothes: ["box"], street: ["box"], arms: ["tin", "box"], dokoto: ["box", "box", "med"] };
  // the lighter ceilings want headroom; these heights are added to the shop's own
  const LIFT = { vault: 1.1, gassho: 1.6, dome: 1.0, truss: 0.6, lantern: 0.6, wave: 0.5, lattice: -0.2, coffer: 0, folded: 0.2 };

  const order = {};
  function indexOf(s, key) {                               // which shop of its kind this is, across the country
    const b = s.brand; if (!order[b]) { order[b] = new Map(); let i = 0; shops.list.forEach(q => { if (q.brand === b && q.door) order[b].set(q.door.map(Math.round).join(","), i++); }); }
    const k = s.parent ? null : s.door && order[b].get(s.door.map(Math.round).join(",")); return k === undefined || k === null ? hashS(key) % 97 : k;
  }
  function design(s, opts, key) {
    const S = STYLE[s.brand], floors = { "dokoto:4": 0, "dokoto:3": 1, "dokoto:2": 2, "dokoto:1": 3, "dokoto:0": 4, "plaza:3": 0, "plaza:2": 1, "plaza:1": 2, "plaza:0": 3 }, k = floors[key] !== undefined ? floors[key] : indexOf(s, key), at = a => a[k % a.length];
    const P0 = PALETTES[at(S.pal)], c = at(S.ceil), r = rng(key + "|design"), dark = isDark(P0[0]);
    const grow = s.brand === "ramen" || s.brand === "sushi" || s.brand === "sushiya" || opts.extra || s.brand === "dokoto" ? 0 : [0, 1, -1][k % 3];
    return { k, key, ceil: c, wall: at(S.wall), floorM: at(S.floor), W: S.W + grow, D: S.D, H: S.H + LIFT[c], plan: Math.floor(k / 2) % 2 + (k % 2) * 2,
      wallC: P0[0], trim: P0[1], beamC: P0[2], battC: P0[2], counterC: P0[3], ceilC: P0[4], archC: dark ? mix(P0[0], "#ffffff", 0.35) : mix(P0[0], k % 2 ? P0[2] : P0[1], 0.34), tileC: k % 2 ? P0[1] : mix(P0[0], P0[1], 0.25), brickC: ["#ffffff", "#e8d8c8", "#f0ece6", "#b8a090"][k % 4], concC: dark ? "#8a8c90" : "#cfccc4",
      fix: k % 3 === 1 ? "wood" : "paint", fixC: k % 3 === 1 ? P0[2] : dark ? "#3a3e44" : "#f0efe9", tableC: P0[2], topC: dark ? "#3c3a38" : "#ffffff", goods: GOODSOF[s.brand] || ["snack"], cloth: k % 2 ? CLOTH.soft : CLOTH.wear,
      lamp: ["shade", "globe", "paper"][k % 3], warm: !/eleven|pharmacy|dokoto/.test(s.brand) || k % 2 === 1, dark, rnd: r };
  }

  // ---- the plans: one function for each kind of shop ------------------------------------------------------------------------------------------
  const PLAN = {
    eleven(f, W, D, d, st, T0) {
      const R = f.R, b = -D / 2, r = W / 2, l = -W / 2, across = d.plan % 2;
      f.fridge(-1.2, b + 0.14, W - 4.4, 0); f.chiller(l + 0.14, -0.6, D - 5.2, PI / 2);
      const S = i => st[i] && st[i].items, N = i => st[i] && st[i].name, mixG = [["snack"], ["cup", "can"], ["snack", "box"], ["care", "med"], ["can", "bottle", "cup"]];
      for (let i = 0; i < 3; i++) { const o = { h: 1.45, heroA: S(i * 2), siA: i * 2, titleA: N(i * 2), heroB: S(i * 2 + 1), siB: i * 2 + 1, titleB: N(i * 2 + 1), goods: mixG[(i + d.k) % 5] }; if (across) f.gondola(-1.9, b + 3.1 + i * 2.55, W - 10.2, 0, o); else f.gondola(l + 3.7 + i * 2.85, -1.0, D - 7.6, PI / 2, o); }
      f.counter(r - 1.75, 1.0, 5.4, -PI / 2, { tills: 2, snack: true, queue: 6, qside: 1, c: d.trim });
      f.at(r - 0.12, 1.0, -PI / 2, B => { B.box("wood", 5.2, 1.0, 0.4, 0, 0.5, 0.2, { c: d.beamC }); for (const y of [1.45, 1.95]) { B.box("wood", 5.2, 0.03, 0.26, 0, y, 0.13, { c: d.beamC }); fill(B, ["can", "box", "med"], -2.5, 2.5, y + 0.02, 0.24, 0.3, f.rnd); } for (let i = 0; i < 3; i++) B.quad("goodslit", 1.3, 0.6, -1.5 + i * 1.5, 2.75, 0.06, menuUv(["HOT SNACK", "COFFEE", "おでん"][i], [["からあげ", "¥210"], ["肉まん", "¥160"], ["Coffee M", "¥180"]], [d.trim, "#1b1e22", "#f6efdc"][i], i === 2 ? "#7a2a1a" : "#ffffff", "el" + i + d.trim, 260, 120)); });
      // coffee machines and the eat-in bar under the window, magazines by the door
      f.shelf(-W / 4 - 0.6, D / 2 - 0.16, W / 2 - 3.4, PI, { h: 0.98, dp: 0.34, spines: true, tiers: 2, cap: false });
      f.at(r - 2.9, D / 2 - 0.5, PI, B => { B.box("wood", 3.4, 0.05, 0.5, 0, 0.98, 0, { c: d.beamC }); for (let i = 0; i < 3; i++) { const x = -1.1 + i * 1.1; rod(B, "chrome", 0.02, 0.62, x, 0.33, 0.55); rod(B, "velvet", 0.17, 0.06, x, 0.66, 0.55, { c: d.trim }); rod(B, "chrome", 0.17, 0.02, x, 0.01, 0.55); const p = f.w(x, 0.55); R.diners.push({ x: p[0], z: p[1], yaw: 0, y: 0.18 }); rod(B, "paint", 0.035, 0.1, x + 0.2, 1.05, 0, { c: 0xf6f0e2 }); } f.solid(3.4, 1.3, 0, 0.3); });
    },
    petmart(f, W, D, d, st) {
      const b = -D / 2, r = W / 2, l = -W / 2, S = i => st[i] && st[i].items, N = i => st[i] && st[i].name;
      // a wall of aquariums
      f.at(l + 0.14, -1.0, PI / 2, B => { const n = 5, w = (D - 6) / n; B.box("wood", D - 5.9, 2.4, 0.06, 0, 1.2, 0.03, { c: d.beamC }); for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) { const x = -(D - 6) / 2 + (i + 0.5) * w, y = 0.62 + j * 0.86; B.box("led", w - 0.12, 0.62, 0.02, x, y + 0.34, 0.08, { c: [0x1f7fb8, 0x1f9a9a, 0x2a5aa8][(i + j) % 3] }); B.box("concrete", w - 0.14, 0.07, 0.44, x, y + 0.05, 0.3, { c: 0xe0cfa0 }); B.box("darksteel", w - 0.04, 0.05, 0.52, x, y, 0.3); B.box("led", w - 0.16, 0.03, 0.1, x, y + 0.67, 0.3); for (let q = 0; q < 5; q++) B.geo("leaf", ball, x - w / 2 + 0.2 + q * 0.3, y + 0.16, 0.2 + (q % 2) * 0.14, { sc: [0.05, 0.13, 0.05], c: 0x5fae4a }); for (let q = 0; q < 7; q++) B.geo("plastic", ball, x - w * 0.36 + f.rnd() * w * 0.72, y + 0.2 + f.rnd() * 0.36, 0.14 + f.rnd() * 0.3, { sc: [0.055, 0.028, 0.014], c: [0xff7a1a, 0xffd21c, 0xf4f4f4, 0x2a6ad8][q % 4] }); B.box("glass", w - 0.1, 0.64, 0.012, x, y + 0.35, 0.53); } f.solid(D - 5.9, 0.56, 0, 0.3); for (let p = -3.5; p < 3.6; p += 1.2) f.post(p, 1.0, PI, "look"); });
      f.shelf(1.2, b + 0.14, W - 6.2, 0, { h: 2.3, hero: S(0), si: 0, title: N(0), goods: ["petfood"] });
      for (let i = 0; i < 3; i++) { const o = { h: 1.5, heroA: S(i * 2 + 1), siA: i * 2 + 1, titleA: N(i * 2 + 1), heroB: S(i * 2 + 2), siB: i * 2 + 2, titleB: N(i * 2 + 2), goods: [["petfood"], ["tin", "snack"], ["petfood", "tin"]][i] }; if (d.plan % 2) f.gondola(0.6, b + 3.4 + i * 2.5, W - 9.4, 0, o); else f.gondola(l + 4.2 + i * 2.8, -1.1, D - 8, PI / 2, o); }
      f.counter(r - 1.75, 2.0, 4.0, -PI / 2, { tills: 1, queue: 5, qside: 1 });
      // the play pen with cat trees, and sacks on a pallet
      f.at(l + 2.9, D / 2 - 2.1, 0, B => { for (const s of [-1, 1]) { B.box("wood", 3.8, 0.08, 0.08, 0, 0.72, s * 1.2, { c: d.beamC }); for (let x = -1.9; x <= 1.9; x += 0.19) B.box("wood", 0.035, 0.72, 0.035, x, 0.36, s * 1.2, { c: d.beamC }); B.box("wood", 0.08, 0.08, 2.4, s * 1.9, 0.72, 0, { c: d.beamC }); for (let z = -1.2; z <= 1.2; z += 0.2) B.box("wood", 0.035, 0.72, 0.035, s * 1.9, 0.36, z, { c: d.beamC }); } B.box("velvet", 3.7, 0.03, 2.3, 0, 0.015, 0, { c: mix(d.trim, "#ffffff", 0.5) });
        for (const q of [[-1.1, 1.5], [0.9, 1.9]]) { rod(B, "velvet", 0.07, q[1], q[0], q[1] / 2, -0.3, { c: 0xc9a878 }); rod(B, "velvet", 0.3, 0.07, q[0], q[1], -0.3, { c: 0xe6d6bc }); rod(B, "velvet", 0.26, 0.06, q[0] + 0.2, q[1] * 0.55, -0.15, { c: 0xe6d6bc }); rod(B, "velvet", 0.4, 0.05, q[0], 0.03, -0.3, { c: 0xc9a878 }); }
        for (const q of [[-1.1, 1.54, -0.3, 0xe0a050], [0.2, 0.03, 0.5, 0x4a4a4c], [1.15, 1.1, -0.15, 0xf2efe8], [-0.6, 0.03, 0.7, 0xb08050]]) { B.geo("velvet", ball, q[0], q[1] + 0.11, q[2], { sc: [0.2, 0.11, 0.12], c: q[3] }); B.geo("velvet", ball, q[0] + 0.19, q[1] + 0.18, q[2] + 0.03, { sc: [0.085, 0.08, 0.08], c: q[3] }); for (const s of [-1, 1]) B.geo("velvet", ball, q[0] + 0.2, q[1] + 0.27, q[2] + 0.03 + s * 0.05, { sc: [0.015, 0.045, 0.025], c: q[3] }); B.geo("velvet", ball, q[0] - 0.24, q[1] + 0.06, q[2] + 0.1, { sc: [0.16, 0.025, 0.025], c: q[3] }); }
        f.solid(3.9, 2.5); f.post(-0.9, -1.7, 0, "look"); f.post(0.6, -1.7, 0, "look"); f.post(2.4, 0.2, -PI / 2, "look"); });
    },
    pharmacy(f, W, D, d, st) {
      const b = -D / 2, r = W / 2, l = -W / 2, S = i => st[i] && st[i].items, N = i => st[i] && st[i].name;
      f.counter(0, b + 1.75, 6.6, 0, { tills: 2, queue: 5, qside: -1 });
      // the dispensary behind: an apothecary wall of drawers and jars under the sign
      f.at(0, b + 0.14, 0, B => { B.box("wood", 8, 1.5, 0.4, 0, 0.75, 0.2, { c: d.beamC }); for (let i = 0; i < 16; i++) for (let j = 0; j < 4; j++) { B.box("wood", 0.45, 0.3, 0.03, -3.75 + i * 0.5, 0.25 + j * 0.35, 0.41, { c: mix(d.beamC, "#ffffff", 0.18) }); rod(B, "chrome", 0.016, 0.03, -3.75 + i * 0.5, 0.25 + j * 0.35, 0.44, { rx: PI / 2 }); } for (let t = 0; t < 2; t++) { B.box("wood", 8, 0.03, 0.3, 0, 1.52 + t * 0.44, 0.16, { c: d.beamC }); for (let i = 0; i < 24; i++) { rod(B, "plastic", 0.06, 0.22, -3.8 + i * 0.33, 1.65 + t * 0.44, 0.17, { c: [0x6a3a1a, 0xf4f1e8, 0x2a5a4a][(i + t) % 3] }); rod(B, "plastic", 0.035, 0.05, -3.8 + i * 0.33, 1.785 + t * 0.44, 0.17, { c: 0x1a1a1a }); } } });
      f.sign("処方せん受付", "PRESCRIPTIONS", d.trim, "#ffffff", 3.0, 0.42, 0, 2.62, b + 0.62);
      const g = [["med"], ["care"], ["med", "care"], ["med", "box"]];
      f.shelf(l + 0.14, -0.9, D - 6, PI / 2, { h: 2.1, hero: S(0), si: 0, title: N(0), goods: g[0], led: 1 }); f.shelf(r - 0.14, -0.9, D - 6, -PI / 2, { h: 2.1, hero: S(1), si: 1, title: N(1), goods: g[1], led: 1 });
      for (let i = 0; i < 4; i++) { const o = { h: 1.35, heroA: S(2 + i), siA: 2 + i, titleA: N(2 + i), goods: g[(i + 1) % 4] }; if (d.plan % 2) f.gondola((i % 2 ? 1 : -1) * 3.9, i < 2 ? -2.3 : 0.1, 4.6, 0, o); else f.gondola([-5.4, -2.6, 2.6, 5.4][i], -1.0, 4.2, PI / 2, o); }
      f.shelf(l + 3.2, D / 2 - 0.16, 4.2, PI, { h: 0.95, dp: 0.34, goods: ["snack", "bottle"], tiers: 2, cap: false });
    },
    books(f, W, D, d, st) {
      const b = -D / 2, r = W / 2, l = -W / 2, R = f.R, S = i => st[i] && st[i].items, N = i => st[i] && st[i].name;
      f.shelf(0, b + 0.5, W - 1.6, 0, { h: 2.1, hero: S(0), si: 0, title: N(0), spines: true, led: 1 }); f.shelf(l + 0.5, -1.2, D - 5.4, PI / 2, { h: 2.1, hero: S(1), si: 1, title: N(1), spines: true, led: 1 }); f.shelf(r - 0.5, -2.7, D - 8.2, -PI / 2, { h: 2.1, hero: S(2), si: 2, title: N(2), spines: true, led: 1 });
      if (d.plan % 2) { f.gondola(-4.6, -2.4, 4.4, 0, { h: 1.5, spines: true, heroA: S(3), siA: 3, titleA: N(3) }); f.gondola(3.4, -2.4, 4.4, 0, { h: 1.5, spines: true, heroA: S(4), siA: 4, titleA: N(4) }); f.table(-3.6, 0.9, 2.8, 1.2, { kind: "books" }); f.table(2.2, 0.9, 2.8, 1.2, { kind: "books" }); }
      else { for (const x of [-5.1, 4.2]) f.gondola(x, -2.0, 4.6, PI / 2, { h: 1.5, spines: true, heroA: S(x < 0 ? 3 : 4), siA: x < 0 ? 3 : 4, titleA: N(x < 0 ? 3 : 4) }); f.table(-0.5, -2.9, 3.2, 1.3, { kind: "books" }); f.table(-0.5, -0.3, 3.2, 1.3, { kind: "books" }); }
      f.counter(r - 1.75, D / 2 - 3.4, 3.6, -PI / 2, { tills: 1, queue: 4, qside: 1, mat: "wood" });
      // a reading corner: a rug, armchairs, a lamp
      f.at(l + 3.0, D / 2 - 2.0, 0, B => { B.box("velvet", 3.8, 0.015, 2.6, 0, 0.008, 0, { c: d.trim }); B.box("velvet", 3.5, 0.016, 2.3, 0, 0.01, 0, { c: mix(d.trim, "#efe0c8", 0.55) }); for (const q of [[-1.2, 0.2, PI / 2], [1.2, 0.2, -PI / 2], [0, 0.95, PI]]) { B.push(q[0], 0, q[1], q[2]); const c = mix(d.trim, d.beamC, 0.4); B.box("velvet", 0.72, 0.28, 0.66, 0, 0.3, 0, { c }); B.box("velvet", 0.72, 0.6, 0.16, 0, 0.62, -0.32, { c }); for (const s of [-1, 1]) { B.box("velvet", 0.14, 0.32, 0.7, s * 0.4, 0.46, -0.02, { c }); for (const t of [-1, 1]) B.box("wood", 0.05, 0.16, 0.05, s * 0.36, 0.08, t * 0.26, { c: d.beamC }); } B.pop(); const p = f.w(q[0] + Math.sin(q[2]) * 0.04, q[1] + Math.cos(q[2]) * 0.04); R.diners.push({ x: p[0], z: p[1], yaw: q[2], y: 0, read: 1 }); } rod(B, "wood", 0.35, 0.04, 0, 0.42, 0.05, { c: d.beamC, n: 20 }); rod(B, "darksteel", 0.03, 0.42, 0, 0.21, 0.05); B.box("paint", 0.2, 0.05, 0.27, 0.05, 0.47, 0.05, { c: 0xc8372d, ry: 0.4 }); f.solid(3.3, 2.0, 0, 0.3); });
    },
    clothes(f, W, D, d, st) {
      const b = -D / 2, r = W / 2, l = -W / 2, S = i => st[i] && st[i].items, N = i => st[i] && st[i].name, cl = d.cloth;
      f.counter(d.plan % 2 ? 0 : -1.5, b + 1.7, 3.6, 0, { tills: 1, queue: 4, qside: -1 });
      // changing rooms with curtains, at the back right
      f.at(r - 2.5, b + 0.1, 0, B => { for (let i = 0; i < 3; i++) { const x = -1.6 + i * 1.5; B.box("wood", 0.07, 2.4, 1.4, x - 0.72, 1.2, 0.7, { c: d.beamC }); B.box("chrome", 1.0, 1.9, 0.03, x, 1.1, 0.05); rod(B, "chrome", 0.018, 1.4, x, 2.2, 1.38, { rz: PI / 2 }); for (let k = 0; k < (i === 1 ? 5 : 10); k++) rod(B, "velvet", 0.075, 2.05, x - 0.62 + k * 0.137, 1.13, 1.38, { c: k % 2 ? d.trim : mix(d.trim, "#000000", 0.12) }); } B.box("wood", 0.07, 2.4, 1.4, 2.12, 1.2, 0.7, { c: d.beamC }); B.box("wood", 4.6, 0.25, 1.5, -0.1, 2.5, 0.72, { c: d.beamC }); f.solid(4.6, 1.5, 0, 0.7); });
      // wall bays: a rail below, a shelf of folded knitwear above
      const bay = (x, z, len, ry, i) => { f.at(x, z, ry, B => { B.box("wood", len, 0.05, 0.5, 0, 1.78, 0.27, { c: d.beamC }); for (let q = 0; q < Math.floor(len / 0.4); q++) { const c = cl[(q + i) % cl.length], n = 3 + Math.floor(f.rnd() * 5); for (let k = 0; k < n; k++) B.box("velvet", 0.3, 0.035, 0.34, -len / 2 + 0.25 + q * 0.4, 1.825 + k * 0.037, 0.27, { c: mix(c, "#ffffff", k % 2 * 0.07) }); } B.box("warmled", len - 0.1, 0.02, 0.03, 0, 1.745, 0.48); }); f.rail(x + Math.sin(ry) * 0.3, z + Math.cos(ry) * 0.3, len - 0.1, ry, { wall: true, h: 1.58 }); };
      bay(l + 0.16, -4.2, 3.4, PI / 2, 0); bay(l + 0.16, 3.2, 3.2, PI / 2, 2); bay(r - 0.16, 3.2, 3.2, -PI / 2, 3);
      f.shelf(l + 0.14, -0.6, 3.0, PI / 2, { h: 2.1, hero: S(0), si: 0, title: N(0), goods: ["box"], led: 1 }); f.shelf(r - 0.14, -2.0, 4.2, -PI / 2, { h: 2.1, hero: S(1), si: 1, title: N(1), goods: ["box"], led: 1 });
      if (S(2)) f.shelf(l + 2.7, b + 0.14, 3.2, 0, { h: 2.1, hero: S(2), si: 2, title: N(2), goods: ["box"], led: 1 });
      if (S(3)) f.gondola(-4.4, -2.9, 3.0, 0, { h: 1.3, heroA: S(3), siA: 3, titleA: N(3), heroB: S(4), siB: 4, titleB: N(4), goods: ["box"] }); else f.rail(-4.4, -2.9, 2.6, 0);
      if (d.plan % 2) { f.table(0, -1.0, 3.0, 1.15, { kind: "shirts" }); f.rail(4.3, -2.4, 2.4, PI / 2); f.rail(-4.4, 0.3, 2.6, 0); f.table(3.9, 0.3, 2.0, 1.0, { kind: "shirts" }); }
      else { f.table(-0.2, -2.6, 1.3, 2.2, { kind: "shirts" }); f.table(-0.2, 0.4, 2.6, 1.1, { kind: "shirts" }); f.rail(4.2, -0.4, 2.8, 0); f.rail(4.2, -2.6, 2.8, 0); f.rail(-4.4, 0.0, 2.6, 0); }
      for (const q of [[-2.3, D / 2 - 1.1, 0], [-3.3, D / 2 - 1.2, 1], [2.3, D / 2 - 1.1, 2], [3.3, D / 2 - 1.2, 3], [-2.2, 1.9, 4], [2.1, 1.9, 5]]) f.bust(q[0], q[1], q[1] > 4 ? 0 : 0.3, cl[(q[2] + d.k) % cl.length]);
    },
    arms(f, W, D, d, st) {
      const b = -D / 2, r = W / 2, l = -W / 2;
      f.shelf(-2.6, b + 0.14, 4.6, 0, { h: 2.1, hero: st[0] && st[0].items, si: 0, title: st[0] && st[0].name, goods: ["tin", "box"] }); f.shelf(3.0, b + 0.14, 5.0, 0, { h: 2.1, hero: st[1] && st[1].items, si: 1, title: st[1] && st[1].name, goods: ["tin", "box"] });
      f.shelf(l + 0.14, -0.6, D - 5, PI / 2, { h: 2.2, goods: ["tin"] }); f.gondola(-2.4, 0.2, 5, 0, { h: 1.4, goods: ["tin", "box"] }); f.counter(r - 1.75, 0.8, 3.8, -PI / 2, { queue: 3, qside: 1, mat: "darksteel" });
      f.at(r - 0.12, 0.8, -PI / 2, B => { B.box("wood", 4.2, 1.6, 0.04, 0, 1.9, 0.02, { c: d.beamC }); for (let i = 0; i < 9; i++) { const x = -1.8 + i * 0.45; rod(B, "wood", 0.022, 0.5 + (i % 3) * 0.15, x, 1.9, 0.07, { c: 0xb98a5a }); B.box("steel", 0.16, 0.07, 0.05, x, 2.2 + (i % 3) * 0.06, 0.07); } });
      f.at(l + 2.6, D / 2 - 1.1, 0, B => { for (let i = 0; i < 5; i++) B.box("wood", 0.9, 0.5, 0.6, (i % 3) * 0.95 - 0.95 + (i > 2 ? 0.45 : 0), i > 2 ? 0.76 : 0.25, 0, { c: 0xa87a4c }); f.solid(2.9, 0.7); });
    },
    dokoto(f, W, D, d, st, title) {
      const b = -D / 2, r = W / 2, l = -W / 2, S = i => st[i] && st[i].items, N = i => st[i] && st[i].name;
      f.shelf(-5.9, b + 0.14, 9.6, 0, { h: 2.2, hero: S(0), si: 0, title: N(0), led: 1 }); f.shelf(4.6, b + 0.14, 9.6, 0, { h: 2.2, hero: S(1), si: 1, title: N(1), led: 1 });
      // a wall of screens, all on
      f.at(l + 0.14, 0.2, PI / 2, B => { B.box("paint", D - 6, 3.1, 0.05, 0, 1.75, 0.03, { c: 0x14161a }); for (let j = 0; j < 2; j++) for (let i = 0; i < 6; i++) { const x = -(D - 8) / 2 + i * (D - 8) / 5, y = 1.05 + j * 1.25; B.box("plastic", 1.75, 1.02, 0.06, x, y + 0.35, 0.12, { c: 0x0c0d10 }); B.quad("goodslit", 1.68, 0.95, x, y + 0.35, 0.155, M.screen((i + j * 2 + d.k) % 6)); } B.box("paint", D - 6, 0.5, 0.5, 0, 0.25, 0.28, { c: 0x22262b }); f.solid(D - 6, 0.55, 0, 0.28); for (let p = -4.5; p < 4.6; p += 1.3) f.post(p, 1.5, PI, "look"); });
      for (let i = 0; i < 4; i++) { const o = { h: 1.6, heroA: S(2 + i), siA: 2 + i, titleA: N(2 + i), heroB: S(6 + i), siB: 6 + i, titleB: N(6 + i), goods: ["box", "box", "med"] }; if (d.plan % 2) f.gondola(-6.6 + i * 3.3, -3.4, 5.2, PI / 2, o); else f.gondola(i % 2 ? 2.9 : -5.0, i < 2 ? -5.2 : -2.4, 5.8, 0, o); }
      f.table(-5.0, 2.2, 3.6, 1.3, { kind: "phones", h: 0.9 }); f.table(3.6, 2.2, 3.6, 1.3, { kind: "phones", h: 0.9 }); f.table(-5.0, 5.2, 3.6, 1.3, { kind: "phones", h: 0.9 });
      f.counter(r - 1.75, 4.6, 5.0, -PI / 2, { tills: 3, queue: 6, qside: 1 });
      for (let i = 0; i < 4; i++) f.sign(["ポイント10倍", "SALE", "最新モデル", "TAX FREE"][i], "", i % 2 ? "#d4152c" : "#ffd21c", i % 2 ? "#ffffff" : "#c8101c", 2.2, 0.5, -7 + i * 4.4, f.low - 0.55, 0.4, 0, "shop");
    },
    plaza(f, W, D, d) {
      // the middle of the floor: a planted island with benches, kiosks and a pair of columns; the shops are along the back wall
      const R = f.R;
      f.at(0, 0.2, 0, B => { rod(B, d.floorM === "marble" ? "granite" : "marble", 2.0, 0.46, 0, 0.23, 0, { n: 32, c: mix(d.archC, d.trim, 0.1) }); rod(B, "wood", 2.15, 0.07, 0, 0.49, 0, { n: 32, c: d.beamC }); rod(B, "velvet", 1.5, 0.1, 0, 0.5, 0, { n: 24, c: 0x4a3626 }); rod(B, "wood", 0.11, 2.4, 0, 1.6, 0, { c: 0x6a4a30 }); for (let i = 0; i < 46; i++) { const a = i * 2.4, q = 0.25 + 0.95 * Math.sqrt((i % 23) / 23), y = 2.95 + Math.sin(i * 1.7) * 0.5; B.geo("leaf", ball, Math.cos(a) * q, y, Math.sin(a) * q, { sc: [0.34, 0.2, 0.34], rz: i, c: [0x6f9a4a, 0x86b45a, 0x5a8440][i % 3] }); } for (let i = 0; i < 26; i++) { const a = i * 2.4, q = 0.5 + (i % 5) * 0.19; B.geo("leaf", ball, Math.cos(a) * q, 0.64, Math.sin(a) * q, { sc: [0.15, 0.17, 0.15], c: [0x5f8a3e, 0x7aa850, 0xd98a9a, 0xe8c04a][i % 4] }); } for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + 0.2; R.diners.push({ x: Math.sin(a) * 1.9, z: 0.2 + Math.cos(a) * 1.9, yaw: a, y: 0.04 }); } f.solid(3.9, 3.9); });
      for (const s of [-1, 1]) f.at(s * 7.2, 2.6, s > 0 ? -PI / 2 : PI / 2, B => { B.box("wood", 3.0, 1.0, 1.2, 0, 0.5, 0, { c: d.counterC }); B.box("marble", 3.1, 0.05, 1.3, 0, 1.02, 0); for (const a of [-1, 1]) for (const c of [-1, 1]) B.box("darksteel", 0.06, 2.5, 0.06, a * 1.5, 1.25, c * 0.6); B.box("wood", 3.3, 0.12, 1.5, 0, 2.52, 0, { c: d.beamC }); B.quad("goodslit", 2.8, 0.4, 0, 2.28, 0.64, signUv(s > 0 ? "JUICE BAR" : "珈琲スタンド", "", d.trim, isDark(d.trim) ? "#ffffff" : "#222222", "cafe", 2.8, 0.4, "kiosk" + d.key)); fill(B, s > 0 ? ["bottle"] : ["cup", "snack"], -1.4, 1.4, 1.05, 0.55, 0.3, f.rnd); for (let i = 0; i < 9; i++) B.geo("plastic", ball, -1.2 + i * 0.3, 1.13, 0.2, { sc: [0.06, 0.06, 0.06], c: [0xe8801a, 0xd03a2a, 0x8ab83a][i % 3] }); const q = f.w(0, -0.95); R.staffAt.push({ x: q[0], z: q[1], yaw: f.o.ry, till: false }); f.solid(3.1, 1.3); for (const p of [-1, 0, 1]) f.post(p, 1.2, PI, "look"); });
      for (let i = 0; i < 6; i++) { const x = (i - 2.5) * 3.6, c = i % 2 ? d.trim : d.beamC; for (const q of [0, PI]) { f.B.push(x, f.low - 1.0, 3.9, q); f.B.quad("goods", 1.0, 1.78, 0, 0, 0.012, print("banner|" + i + d.key, 100, 178, (g, w, h) => { g.fillStyle = c; g.fillRect(0, 0, w, h); g.fillStyle = mix(c, "#ffffff", 0.16); for (let k = 0; k < 4; k++) { g.beginPath(); g.arc(w * (i % 2 ? 0.2 : 0.8), h * (0.9 - k * 0.1), w * (0.7 - k * 0.15), 0, 7); g.fill(); } g.fillStyle = "#fff6e6"; g.font = "800 34px 'Konto Kanban',serif"; g.textAlign = "center"; [..."市場祭食楽花"].slice(i, i + 1).forEach(t => g.fillText(t, w / 2, h * 0.36)); g.font = "700 12px 'Konto Sans',sans-serif"; g.fillText(["MARKET", "FESTIVAL", "FOOD", "TASTE", "MUSIC", "FLOWERS"][i], w / 2, h * 0.5); })); f.B.pop(); } f.B.box("chrome", 1.1, 0.02, 0.02, x, f.low - 0.1, 3.9); }
      for (const s of [-1, 1]) for (const z of [-2.2, 5.2]) f.at(s * (W / 2 - 1.0), z, 0, B => { B.box("wood", 0.9, 0.5, 2.4, 0, 0.25, 0, { c: d.beamC }); for (let i = 0; i < 30; i++) B.geo("leaf", ball, Math.cos(i * 2.4) * 0.3, 0.55 + (i % 6) * 0.1, -1.05 + i * 0.073, { sc: [0.17, 0.14, 0.17], c: [0x6f9a4a, 0x86b45a, 0x5a8440][i % 3] }); f.solid(0.9, 2.4); });
      f.dine(-7.6, -1.6, 2); f.dine(-4.6, -0.6, 2); f.dine(4.6, -0.6, 2);
      f.dine(-3.4, 6.2, 2); f.dine(3.4, 6.2, 2); f.dine(-5.6, 6.2, 4); f.dine(5.8, 6.2, 4);
      if (d.key === "plaza:0") { f.dine(-4, -3.4, 4); f.dine(4, -3.4, 4); }
    },
    sushi(f, W, D, d) { for (const s of [-1, 1]) { f.dine(s * 4.0, D / 2 - 1.75, 4, { bench: true, seat: d.trim }); f.dine(s * 7.4, D / 2 - 1.75, 4, { bench: true, seat: d.trim }); f.dine(s * 8.9, -1.3, 2, { ry: PI / 2 }); } for (const x of [-3.6, 0, 3.6]) f.pendant(x, 2.35, -1.3, { kind: "paper", s: 1.1 }); menus(f, W, D, d, [["マグロ", "¥250"], ["サーモン", "¥200"], ["いくら", "¥330"], ["玉子", "¥150"], ["大とろ", "¥450"]]); },
    sushiya(f, W, D, d) { menus(f, W, D, d, [["おまかせ", "¥12,000"], ["盛合せ", "¥4,800"], ["大とろ", "¥2,600"], ["うに", "¥2,900"]]); [-5, 5].forEach(x => f.at(x, 3.2, 0, B => { const c = "#4a2f1c"; for (const y of [0.24, 2.2]) B.box("wood", 0.1, 0.09, 3.5, 0, y, 0, { c }); for (let i = 0; i <= 10; i++) B.box("wood", i % 5 ? 0.06 : 0.1, 1.9, i % 5 ? 0.025 : 0.09, 0, 1.22, -1.7 + i * 0.34, { c }); for (let i = 1; i < 6; i++) B.box("wood", 0.06, 0.02, 3.4, 0, 0.24 + i * 0.33, 0, { c }); })); f.dine(-3.0, D / 2 - 1.35, 2, { ry: PI / 2 }); f.dine(3.0, D / 2 - 1.35, 2, { ry: PI / 2 }); },
    ramen(f, W, D, d) { for (const q of [[-5.9, 3.4], [-3.0, 3.4], [3.1, 3.4]]) f.dine(q[0], q[1], 4, { ry: 0, bench: d.k % 2 === 1, seat: d.trim }); for (let i = 0; i < 5; i++) f.pendant(-4.8 + i * 2.4, 2.4, 1.2, { kind: d.lamp, s: 0.9 }); menus(f, W, D, d, [["醤油", "¥980"], ["味噌", "¥1,050"], ["塩", "¥980"], ["替玉", "¥210"], ["餃子", "¥420"]]); }
  };
  PLAN.street = PLAN.clothes;
  // what fills the floor between the fixtures: each piece is put down only where an aisle stays clear all round it
  const FILL = {
    dump(f, B, ac) { const c = f.d.goods; B.box("wood", 0.8, 0.62, 0.8, 0, 0.31, 0, { c: ac }); B.box("chrome", 0.84, 0.03, 0.84, 0, 0.64, 0); B.quad("goods", 0.66, 0.3, 0, 0.34, 0.402, signUv("特価", "SALE", "#ffd21c", "#c8202a", "shop", 0.66, 0.3, "dump")); for (let i = 0; i < 26; i++) { const l = GOODS[c[i % c.length]], G = l[Math.floor(f.rnd() * l.length)], k = Math.min(1, 0.2 / G.h); B.push(-0.3 + (i % 5) * 0.15, 0.62 + Math.floor(i / 13) * 0.06, -0.28 + (Math.floor(i / 5) % 5) * 0.14, f.rnd() * 6); B.quad("goods", G.w * k, G.h * k, 0, 0.07, 0, G.uv, { rx: -1.1 }); B.box("paint", G.w * k, G.h * k, 0.03, 0, 0.055, -0.012, { rx: -1.1, c: hex(G.c) }); B.pop(); } },
    pyramid(f, B, ac) { const l = GOODS[f.d.goods[0]], G = l[Math.floor(f.rnd() * l.length)]; B.box("wood", 1.0, 0.14, 0.8, 0, 0.07, 0, { c: 0xb08850 }); for (const ry of [0, PI]) { B.push(0, 0, 0, ry); for (let t = 0; t < 4; t++) { const n = Math.max(1, Math.floor((0.96 - t * 0.2) / (G.w + 0.01))); for (let i = 0; i < n; i++) item(B, G, (i - (n - 1) / 2) * (G.w + 0.01), 0.14 + t * G.h, 0.38 - t * 0.07); } if (ry === 0) for (let t = 0; t < 4; t++) { const w = Math.max(G.w, 0.96 - t * 0.2 - 0.03); B.box("paint", w, G.h - 0.01, 0.62 - t * 0.14, 0, 0.14 + (t + 0.5) * G.h, 0, { c: hex(mix(G.c, "#ffffff", 0.35)) }); } B.pop(); } B.box("darksteel", 0.02, 0.5, 0.02, 0, 0.3 + G.h * 4, 0); B.plate("paint", 0.46, 0.26, 0.02, 0, 0.45 + G.h * 4, 0, { c: 0xffd21c }); for (const q of [0, PI]) { B.push(0, 0, 0, q); B.quad("goods", 0.44, 0.24, 0, 0.45 + G.h * 4, 0.014, signUv("新発売", "NEW", "#ffd21c", "#c8202a", "shop", 0.44, 0.24, "new")); B.pop(); } },
    baskets(f, B, ac) { for (let i = 0; i < 9; i++) { B.box("plastic", 0.46, 0.05, 0.32, 0, 0.1 + i * 0.06, 0, { c: i % 2 ? ac : mix(ac, "#000000", 0.15) }); } B.box("darksteel", 0.5, 0.06, 0.36, 0, 0.05, 0); B.geo("chrome", CY(8), 0, 0.72, 0, { sc: [0.2, 0.01, 0.01] }); },
    spinner(f, B, ac) { rod(B, "darksteel", 0.3, 0.03, 0, 0.015, 0, { n: 20 }); rod(B, "chrome", 0.02, 1.6, 0, 0.8, 0); for (let t = 0; t < 4; t++) for (let i = 0; i < 6; i++) { const G = GOODS.cover[(t * 5 + i * 3) % 12]; B.push(0, 0.4 + t * 0.33, 0, i * TAU / 6); B.quad("goods", 0.16, 0.24, 0, 0.12, 0.2, G.uv); B.box("chrome", 0.18, 0.02, 0.03, 0, 0, 0.19); B.pop(); } },
    standee(f, B, ac) { B.box("wood", 0.6, 1.5, 0.03, 0, 0.77, 0, { c: ac }); for (const q of [PI, 0]) { B.push(0, 0, 0, q); B.quad("goods", 0.56, 0.72, 0, 1.1, 0.02, menuUv("おすすめ", [["本日限り", "20%"], ["会員", "+5%"], ["NEW", "¥980"]], ac, isDark(ac) ? "#ffffff" : "#22262b", "stand" + f.d.key, 150, 190)); B.quad("goods", 0.56, 0.32, 0, 0.5, 0.02, M.screen(f.d.k % 6)); B.pop(); } B.box("darksteel", 0.5, 0.04, 0.4, 0, 0.02, 0); },
    rack(f, B, ac) { const cl = f.d.cloth; for (let i = 0; i < 26; i++) { const a = i / 26 * TAU; B.geo("velvet", shirtG, Math.cos(a) * 0.36, 1.26, Math.sin(a) * 0.36, { ry: -a, sc: [0.75, 0.95, 1], c: cl[Math.floor(i / 4) % cl.length] }); } rod(B, "chrome", 0.02, 1.35, 0, 0.67, 0); rod(B, "chrome", 0.4, 0.02, 0, 1.3, 0, { n: 20 }); rod(B, "darksteel", 0.32, 0.03, 0, 0.015, 0, { n: 20 }); },
    stack(f, B) { for (let t = 0; t < 7; t++) for (let i = 0; i < 2; i++) { const G = GOODS.cover[(t * 2 + i * 5) % 12]; B.box("paint", 0.2, 0.05, 0.28, -0.13 + i * 0.27, 0.5 + t * 0.052, 0, { c: hex(G.c), ry: (t % 3 - 1) * 0.08 }); if (t === 6) B.quad("goods", 0.2, 0.28, -0.13 + i * 0.27, 0.53 + t * 0.052, 0, G.uv, { rx: -PI / 2 }); } rod(B, "wood", 0.36, 0.05, 0, 0.45, 0, { n: 22, c: f.d.tableC }); rod(B, "darksteel", 0.04, 0.44, 0, 0.22, 0); rod(B, "darksteel", 0.24, 0.02, 0, 0.01, 0, { n: 20 }); },
    console(f, B, ac) { B.box("paint", 0.9, 1.0, 0.7, 0, 0.5, 0, { c: ac }); B.box("marble", 0.96, 0.04, 0.76, 0, 1.02, 0); for (const s of [0, PI]) { B.push(0, 0, 0, s); B.box("plastic", 0.66, 0.42, 0.03, 0, 1.34, 0.12, { c: 0x111317, rx: -0.12 }); B.quad("goodslit", 0.62, 0.38, 0, 1.34, 0.14, M.screen((f.d.k + (s ? 2 : 0)) % 6), { rx: -0.12 }); B.box("plastic", 0.2, 0.03, 0.12, 0, 1.06, 0.26, { c: 0x22262b }); B.pop(); } }
  };
  const FILLOF = { eleven: ["pyramid", "dump", "baskets", "pyramid", "spinner", "standee"], petmart: ["pyramid", "dump", "pyramid", "baskets", "standee"], pharmacy: ["dump", "pyramid", "baskets", "standee", "dump"], books: ["stack", "spinner", "stack", "standee"], clothes: ["rack", "stack", "rack", "standee"], dokoto: ["console", "pyramid", "standee", "console", "dump"], arms: ["pyramid", "dump"] }; FILLOF.street = FILLOF.clothes;
  function fillFloor(f, W, D, d, opts) {
    const kinds = FILLOF[f.R.brand]; if (!kinds) return; const R = f.R, keep = [{ x0: -1.45, x1: 1.45, z0: D / 2 - 4.2, z1: D / 2 }];
    if (opts.extra && /clothes|pharmacy/.test(R.brand)) for (const s of [-1, 1]) keep.push({ x0: s * 4.6 - 2.2, x1: s * 4.6 + 2.2, z0: D / 2 - 6.3, z1: D / 2 - 3.5 }); if (opts.lift) keep.push({ x0: W / 2 - 3.2, x1: W / 2, z0: -5.0, z1: -1.0 });
    R.queue.forEach(q => keep.push({ x0: q.x - 0.35, x1: q.x + 0.35, z0: q.z - 0.35, z1: q.z + 0.35 }));
    const hit = (l, x, z, g) => l.some(c => x + 0.48 + g > c.x0 && x - 0.48 - g < c.x1 && z + 0.48 + g > c.z0 && z - 0.48 - g < c.z1), pts = []; for (let x = -W / 2 + 0.9; x < W / 2 - 0.8; x += 0.35) for (let z = -D / 2 + 1; z < D / 2 - 0.8; z += 0.35) pts.push([x, z, f.rnd()]); pts.sort((a, b) => a[2] - b[2]);
    let n = 0; const mine = []; for (const p of pts) { if (n >= 12) break; if (hit(R.colliders, p[0], p[1], 0.86) || hit(keep, p[0], p[1], 0.05) || mine.some(m => Math.hypot(m[0] - p[0], m[1] - p[1]) < 2.1)) continue; f.at(p[0], p[1], Math.floor(f.rnd() * 4) * PI / 2, B => { FILL[kinds[n % kinds.length]](f, B, [d.trim, mix(d.trim, "#ffffff", 0.3), d.beamC][n % 3]); f.solid(0.9, 0.9); f.post(0, 0.95, PI, "look"); f.post(0, -0.95, 0, "look"); }); mine.push(p); n++; }
    R.fill = n;
  }
  function menus(f, W, D, d, rows) { for (const s of [-1, 1]) for (let i = 0; i < 4; i++) f.at(s * (W / 2 - 0.2), -D / 2 + 2 + i * 2.1, -s * PI / 2, B => { const dark = (i + d.k) % 2; B.plate("wood", 0.86, 1.14, 0.05, 0, 1.95, 0.12, { c: d.beamC }); B.quad("goods", 0.78, 1.06, 0, 1.95, 0.15, menuUv(["お品書き", "本日", "おすすめ", "飲み物"][i], i === 3 ? [["生ビール", "¥580"], ["ハイボール", "¥480"], ["緑茶", "¥200"], ["日本酒", "¥680"]] : rows, dark ? "#23272b" : "#f3e7c8", dark ? "#f4ecd8" : "#4a1f14", "m" + i + dark + rows[0][0], 190, 258)); }); }
  const SCR = [["#0b2a5a", "#58c0f0"], ["#5a1a3a", "#ffb05a"], ["#0f3a2a", "#a8e06a"], ["#2a1a5a", "#f07ad0"], ["#3a1408", "#ffd24a"], ["#08323a", "#7af0e0"]];
  M.screen = i => print("screen|" + i, 220, 124, (g, w, h) => { const q = g.createLinearGradient(0, 0, w, h), c = SCR[i]; q.addColorStop(0, c[0]); q.addColorStop(1, c[1]); g.fillStyle = q; g.fillRect(0, 0, w, h); g.globalAlpha = 0.55; g.fillStyle = c[0]; for (let k = 0; k < 4; k++) { g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 11) g.lineTo(x, h * (0.5 + k * 0.13) - Math.abs(Math.sin(x * 0.02 * (1 + k * 0.4) + i)) * h * 0.25); g.lineTo(w, h); g.fill(); } g.globalAlpha = 0.9; g.fillStyle = "#fff6e0"; g.beginPath(); g.arc(w * (0.3 + 0.08 * i), h * 0.28, h * 0.1, 0, 7); g.fill(); });

  // ---- the shell ------------------------------------------------------------------------------------------------------------------------------
  function shell(f, W, D, H, d, opts, name) {
    const B = f.B, h2 = D / 2, w2 = W / 2, t = 0.12, tint = /terrazzo|marble|granite|tile/.test(d.floorM) ? mix("#ffffff", d.wallC, d.dark ? 0.25 : 0.45) : /oak|parquet|boards/.test(d.floorM) ? mix("#ffffff", d.beamC, 0.3) : "#e4e0d8";
    B.box(d.floorM, W, 0.2, D, 0, -0.1, 0, { c: tint });
    // a border, and a path from the door laid in the accent stone
    const bm = d.floorM === "granite" ? "terrazzo" : "granite", bc = mix(d.trim, "#8a8a88", 0.55); for (const s of [-1, 1]) { B.box(bm, W - 0.6, 0.012, 0.22, 0, 0.003, s * (h2 - 0.6), { c: bc }); B.box(bm, 0.22, 0.012, D - 0.98, s * (w2 - 0.6), 0.003, 0, { c: bc }); if (!opts.noExit) B.box(bm, 0.1, 0.012, 3.0, s * 1.3, 0.004, h2 - 2.2, { c: bc }); }
    const wm = "paint", hw = H + 0.1; B.box(wm, W + 0.2, hw, t, 0, hw / 2, -h2, { c: d.wallC }); for (const s of [-1, 1]) B.box(wm, t, hw, D, s * w2, hw / 2, 0, { c: mix(d.wallC, "#ffffff", 0.08) });
    const side = (W - 2.4) / 2; for (const s of [-1, 1]) B.box(wm, side, hw, t, s * (1.2 + side / 2), hw / 2, h2, { c: d.wallC }); B.box(wm, 2.4, hw - 2.5, t, 0, 2.5 + (hw - 2.5) / 2, h2, { c: d.wallC });
    if (opts.noExit) B.box(wm, 2.4, hw, t + 0.02, 0, hw / 2, h2, { c: d.wallC });
    else { for (const s of [-1, 1]) B.box("darksteel", 0.12, 2.5, 0.2, s * 1.2, 1.25, h2, { c: 0xffffff }); B.box("darksteel", 2.5, 0.12, 0.2, 0, 2.5, h2); B.box("rubber", 2.1, 0.014, 1.2, 0, 0.01, h2 - 0.8);
      const card = inAdd(f.root, 2.3, 2.4, 0.04, 0, 1.2, h2 + 0.6, "#cfe6f2"); card.material = new T.MeshBasicMaterial({ color: 0xcfe6f2, fog: false }); card.userData.streetCard = true; }
    const low = f.low = CEIL[d.ceil](f, W, D, H);
    const back = WALL[d.wall] || WALL.plain, sidew = d.wall === "books" ? WALL.books : d.wall === "shoji" || d.k % 3 ? back : WALL.plain;
    f.at(0, -h2 + 0.06, 0, () => back(f, W - 0.1, low)); f.at(-w2 + 0.06, 0, PI / 2, () => sidew(f, D - 0.2, low)); f.at(w2 - 0.06, 0, -PI / 2, () => sidew(f, D - 0.2, low));
    // the shop's own name: over the door inside, and large on the back wall
    const dk = isDark(d.trim), ink = dk ? "#fff8ec" : "#22262b"; f.sign(name, "", d.trim, ink, Math.min(4.2, W * 0.24), 0.56, 0, Math.min(low - 0.4, 3.0), h2 - 0.14, PI, "shop");
    if (low > 3.3) f.sign(name, "", d.trim, ink, Math.min(6, W * 0.3), 0.8, 0, low - 0.55, -h2 + 0.5, 0, "shop");
  }

  // ---- the room --------------------------------------------------------------------------------------------------------------------------------
  M.takes = (s, opts) => !!(M.on && s && STYLE[s.brand] && !s.station && !(opts && opts.station));
  const keyOf = (s, opts) => (opts && opts.key) || "sr:" + s.brand + ":" + (s.city || "local") + ":" + (s.parent ? "in:" + (s.parent.name || "plaza") : (s.door || [0, 0]).map(Math.round).join(","));
  M.room = function (s, opts) { const k = keyOf(s, opts || {}); if (interior.rooms[k]) { interior.rooms[k].used = performance.now(); return interior.rooms[k]; } const A = M.ownAtlas(1024, 1024), R = M.scope(A, () => build(s, opts)); R.atlas = A; return R; };
  const build = function (s, opts) {
    opts = opts || {}; const key = keyOf(s, opts); if (interior.rooms[key]) { interior.rooms[key].used = performance.now(); return interior.rooms[key]; }
    const t0 = performance.now(), brand = s.brand, food = typeof RESTAURANT === "object" && RESTAURANT[brand], d = design(s, opts, key), W = d.W, D = d.D, H = d.H;
    goods();
    const slot = interior.count++, ox = -3000 - slot * 60, oz = -3000, fy = interior.floorY, root = new T.Group(); root.position.set(ox, fy, oz); root.name = "shop room · " + key;
    const stock = food ? [] : (opts.stock || inStock(s));
    const R = { brand, key, profile: { width: W, depth: D, height: H, wallHeight: H }, station: false, noLift: !!opts.noLift, W, D, H, group: root, ox, oz, colliders: [], items: [], stock, units: [], noExit: !!opts.noExit, posts: [], queue: [], staffAt: [], diners: [], design: d, shopRoom: true, used: t0 };
    const B = batch(), f = new Frame(R, B, root, d.rnd, d), name = opts.title || s.name || (SHOP_BRANDS[brand] && SHOP_BRANDS[brand].name) || brand, th = Object.assign({}, IN_THEME[brand] || IN_THEME.clothes, { trim: d.trim, wall: d.wallC });
    shell(f, W, D, H, d, opts, name);
    if (food) { const was = d.warm; ({ kaiten: kaitenBuild, sushiya: sushiyaBuild, ramen: ramenBuild })[food](R, root, th); d.warm = was; R.functional = true; }
    PLAN[brand](f, W, D, d, stock, name);
    if (!food && brand !== "plaza") fillFloor(f, W, D, d, opts);
    if (!food) { f.plant(-W / 2 + 0.7, D / 2 - 0.9, d.k % 2); if (brand !== "plaza" && opts.noExit) f.plant(W / 2 - 0.8, D / 2 - 0.9, 1); }
    B.build(root, "shop " + brand);
    if (opts.extra) opts.extra(R, root, th);
    // indoor light as in the stations: soft from above, no point lights
    const hemi = new T.HemisphereLight(d.warm ? 0xfff3e2 : 0xf4f7ff, mix("#b4aa9a", d.floorM === "slate" ? "#8a8680" : "#c8b498", 0.5), d.dark ? 1.2 : 1.05), key1 = new T.DirectionalLight(d.warm ? 0xffe9cc : 0xfff6ec, 0.55), fl = new T.DirectionalLight(0xe8f0ff, 0.22);
    key1.position.set(6, 22, 12); fl.position.set(-12, 16, -14); root.add(hemi, key1, key1.target, fl, fl.target);
    R.refurbishment = { lights: [], fans: [], temperature: 24, shopRoom: true };
    if (!food) { const c = R.staffAt.find(q => q.till) || R.staffAt[0]; if (c && brand !== "plaza") { R.clerk = new T.Group(); R.clerk.position.set(c.x, 0, c.z); R.clerk.rotation.y = c.yaw; root.add(R.clerk); } }
    root.visible = false; scene.add(root);
    R.entry = new T.Vector3(ox, fy, oz + D / 2 - (R.restaurant ? 1.9 : 2.6)); R.doorZ = oz + D / 2;
    R.retailIdentity = window.SalaryRetail && brand === "dokoto" ? SalaryRetail.identity(brand, key).name : name;
    R.crowd = [];                                         // (our own people, not the game's four)
    const tickWas = R.tick; R.tick = dt => { if (tickWas) tickWas(dt); try { crowd(R, Math.min(0.1, dt || 0)); } catch (e) { if (!M.crowdErr) { M.crowdErr = String(e && e.stack || e); console.warn("[ShopRooms] people", e); } } };
    interior.rooms[key] = R; M.rooms++; R.buildMs = Math.round(performance.now() - t0); trim(R);
    return R;
  };
  // a city has more shops than memory has room for: the ones you have not been near for longest are taken down
  function trim(keep) {
    const cap = lean() ? 10 : 26, mine = Object.keys(interior.rooms).filter(k => /^sr:/.test(k)).map(k => interior.rooms[k]); if (mine.length <= cap) return;
    mine.sort((a, b) => a.used - b.used); for (const R of mine.slice(0, mine.length - cap)) { if (R === keep || R === interior.room || (interior.stack && interior.stack.room === R)) continue; scene.remove(R.group); R.group.traverse(o => { if (o.isMesh && o.userData.stationMall && o.geometry) o.geometry.dispose(); }); if (R.atlas) M.forget(R.atlas); delete interior.rooms[R.key]; M.rooms--; }
  }

  // ---- people -----------------------------------------------------------------------------------------------------------------------------------
  const posesWas = window.storyPeoplePoses;
  if (typeof posesWas === "function") window.storyPeoplePoses = function (make) {
    posesWas(make);
    make("browse", { UpperArmR: [0.62, 0, 0.16], ForearmR: [0, 0, 1.5], UpperArmL: [0.55, 0, -0.14], ForearmL: [0, 0, -1.35], Neck: [-0.22, 0, 0], Spine: [-0.04, 0, 0] });
    make("reach", { UpperArmR: [1.3, 0, 0.1], ForearmR: [0, 0, 0.35], UpperArmL: [0.05, 0, -0.12], ForearmL: [0, 0, -0.3], Spine: [-0.06, 0, 0] });
    make("dine", { ThighR: [1.52, 0, 0.06], ThighL: [1.52, 0, -0.06], ShinR: [-1.5, 0, 0], ShinL: [-1.5, 0, 0], Spine: [-0.05, 0, 0], Neck: [-0.16, 0, 0], UpperArmR: [0.7, 0, 0.2], ForearmR: [0, 0, 1.75], UpperArmL: [0.5, 0, -0.2], ForearmL: [0, 0, -1.2] }, 0.44);
  };
  const has = (f, n) => f.acts[n] ? n : n === "dine" ? "sit" : "idle";
  function grid(R) {                                      // walkable cells
    const s = 0.32, nx = Math.floor(R.W / s), nz = Math.floor(R.D / s), g = new Uint8Array(nx * nz); for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) g[j * nx + i] = inBlocked(R, (i + 0.5) * s - R.W / 2, (j + 0.5) * s - R.D / 2, 0.24) ? 0 : 1;
    return (R.grid = { s, nx, nz, g });
  }
  const clearLine = (R, x0, z0, x1, z1) => { const G = R.grid, L = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(L / 0.15); for (let i = 1; i < n; i++) { const x = x0 + (x1 - x0) * i / n, z = z0 + (z1 - z0) * i / n, a = Math.floor((x + R.W / 2) / G.s), b = Math.floor((z + R.D / 2) / G.s); if (a < 0 || b < 0 || a >= G.nx || b >= G.nz || !G.g[b * G.nx + a]) return false; } return true; };
  function route(R, x0, z0, x1, z1) {                     // breadth first over the cells, then pulled straight
    const G = R.grid || grid(R), { s, nx, nz, g } = G, cell = (x, z) => { let bi = -1, bd = 9; const a = Math.floor((x + R.W / 2) / s), b = Math.floor((z + R.D / 2) / s); for (let dj = -3; dj <= 3; dj++) for (let di = -3; di <= 3; di++) { const i = a + di, j = b + dj; if (i < 0 || j < 0 || i >= nx || j >= nz || !g[j * nx + i]) continue; const q = di * di + dj * dj; if (q < bd) { bd = q; bi = j * nx + i; } } return bi; };
    const A = cell(x0, z0), Z = cell(x1, z1); if (A < 0 || Z < 0) return null;
    const from = new Int32Array(nx * nz).fill(-1), q = [Z]; from[Z] = Z; for (let h = 0; h < q.length && from[A] < 0; h++) { const c = q[h], i = c % nx, j = (c - i) / nx; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) { const u = i + a, v = j + b; if (u < 0 || v < 0 || u >= nx || v >= nz) continue; const n = v * nx + u; if (!g[n] || from[n] >= 0 || (a && b && (!g[j * nx + u] || !g[v * nx + i]))) continue; from[n] = c; q.push(n); } }
    if (from[A] < 0) return null; const pts = []; for (let c = A; c !== Z; c = from[c]) pts.push([(c % nx + 0.5) * s - R.W / 2, (Math.floor(c / nx) + 0.5) * s - R.D / 2]); pts.push([x1, z1]);
    const out = []; let p = [x0, z0], i = 0; while (i < pts.length) { let k = i; for (let t = Math.min(pts.length - 1, i + 30); t > i; t--) if (clearLine(R, p[0], p[1], pts[t][0], pts[t][1])) { k = t; break; } out.push(pts[k]); p = pts[k]; i = k + 1; }
    return out;
  }
  M.route = route;
  // what staff wear: a cap or a chef's hat, and an apron, hung on the bones so they move with them
  const _w = new T.Vector3();
  function uniform(fig, c, chef) {
    try {
      let head = null, sp = null; fig.body.traverse(o => { if (!o.isBone) return; if (!head && /head$/i.test(o.name)) head = o; if (!sp && /spine1?$/i.test(o.name)) sp = o; }); if (!head) return;
      fig.holder.updateMatrixWorld(true); const inv = fig.holder.matrixWorld.clone().invert(); head.getWorldPosition(_w).applyMatrix4(inv);
      const hat = new T.Mesh(new T.CylinderGeometry(chef ? 0.112 : 0.108, 0.108, chef ? 0.16 : 0.075, 20), new T.MeshStandardMaterial({ color: chef ? 0xf7f5ef : hex(c), map: mat("velvet").map, normalMap: mat("velvet").normalMap, roughnessMap: mat("velvet").roughnessMap })); hat.userData.shDry = true; fig.holder.add(hat); hat.position.set(_w.x, _w.y + (chef ? 0.225 : 0.19), _w.z + 0.015); hat.updateMatrixWorld(true); head.attach(hat);
      if (sp) { const g = new T.CylinderGeometry(0.19, 0.24, 0.78, 18, 1, true, -1.15, 2.3); g.scale(1, 1, 0.82); const ap = new T.Mesh(g, hat.material.clone()); ap.material.side = T.DoubleSide; ap.material.color.set(chef ? 0xeeeae0 : hex(c)); fig.holder.add(ap); sp.getWorldPosition(_w).applyMatrix4(inv); ap.position.set(_w.x, _w.y - 0.12, _w.z + 0.01); ap.updateMatrixWorld(true); sp.attach(ap); }
    } catch (e) { M.errors.push("uniform " + e); }
  }
  const COUNT = { ultra: 22, high: 16, medium: 10, low: 5 };
  let pack = [];
  function someone(business) { const a = pplLib.ready; if (!pack.length || pack.some(e => !a.includes(e))) pack = a.slice().sort(() => Math.random() - 0.5); let i = business ? pack.findIndex(e => e.business) : 0; const e = i >= 0 ? pack.splice(i, 1)[0] : a.filter(q => q.business)[0] || a[0]; return pplFigure(e, 0.95 + Math.random() * 0.08); }
  function put(R, w) { w.f.holder.position.set(w.x, w.y || 0, w.z); w.f.holder.rotation.y = w.yaw; R.group.add(w.f.holder); M.people++; R.folk.push(w); return w; }
  function begin(R) {
    if (R.folk || typeof pplLib !== "object" || !pplLib.ready || !pplLib.ready.length) return; R.folk = []; R.line = []; grid(R);
    let n = guard() ? 8 : COUNT[tier()] || 16; if (R.W > 20) n = Math.round(n * 1.4);
    // staff first
    const chefs = (R.chefs || []).concat(R.staff || [], R.chef ? [R.chef] : []); chefs.forEach((g, i) => { if (i > 1 && lean()) return; const fig = someone(false); g.children.forEach(c => { c.visible = false; }); g.add(fig.holder); pedPlay(fig, has(fig, i % 2 ? "browse" : "reach"), 0); uniform(fig, "#f7f5ef", true); R.folk.push({ f: fig, staff: true, t: Math.random() * 4, act: ["browse", "reach", "idle"] }); M.people++; });
    R.staffAt.forEach((q, i) => { if (i > 1 && lean()) return; const fig = someone(true); if (q.till && R.clerk) { R.clerk.add(fig.holder); pedPlay(fig, "idle", 0); uniform(fig, R.design.trim); R.clerkFig = fig; M.people++; return; } const w = put(R, { f: fig, staff: true, x: q.x, z: q.z, yaw: q.yaw, t: 3 + Math.random() * 6, act: ["idle", "browse", "idle", "bow"] }); pedPlay(w.f, "idle", 0); uniform(fig, R.design.trim); });
    // people eating: seats at the tables, and the counter of a restaurant (always leaving you a choice)
    const seats = R.diners.map(s => ({ s })); if (R.functional) (R.seats || []).forEach((s, i) => seats.push({ s: { x: s.x, z: s.z, yaw: s.face === undefined ? PI : s.face + PI, y: 0.16 }, i }));
    seats.sort(() => Math.random() - 0.5); const eaten = Math.min(Math.ceil(seats.length * 0.62), R.functional ? Math.round(n * 1.15) : Math.round(n * 0.4)), gone = new Set();
    seats.slice(0, eaten).forEach(q => { const fig = someone(false), w = put(R, { f: fig, sit: true, x: q.s.x, z: q.s.z, y: q.s.y, yaw: q.s.yaw, t: 2 + Math.random() * 8, act: q.s.read ? ["dine", "sit"] : ["dine", "sit", "dine"] }); pedPlay(w.f, has(fig, "dine"), 0); if (q.i !== undefined) gone.add(q.i); });
    if (gone.size && R.spots) R.spots = R.spots.filter(sp => sp.act !== "sit" || !gone.has(sp.seat));
    // and the shoppers
    const walkers = R.functional ? 2 : Math.max(3, n - Math.round(eaten * 0.5)), posts = R.posts.filter(p => !inBlocked(R, p.x, p.z, 0.15)); R.posts = posts;
    for (let i = 0; i < walkers; i++) {
      const w = { f: someone(false), x: 0, z: 0, yaw: 0, sp: 0.95 + Math.random() * 0.35, path: null, t: 1 + Math.random() * 9, seen: 0 };
      if (i < Math.min(R.queue.length, Math.ceil(walkers * 0.25))) { const q = R.queue[i]; Object.assign(w, { x: q.x, z: q.z, yaw: q.yaw, mode: "queue" }); R.line.push(w); put(R, w); pedPlay(w.f, "idle", 0); continue; }
      const free = posts.filter(p => !p.by); if (free.length) { const p = free[Math.floor(Math.random() * free.length)]; p.by = w; w.post = p; w.x = p.x; w.z = p.z; w.yaw = p.yaw; w.mode = "look"; } else { w.x = (i % 2 ? 1 : -1) * (1.1 + 0.6 * Math.floor(i / 2)); w.z = R.D / 2 - 2.5; w.mode = "look"; if (!R.noExit) { w.away = 2 + i * 5 + Math.random() * 5; w.f.holder.visible = false; } }          // (nowhere to stand: still on their way, not in a heap inside the door you come in by)
      put(R, w); pedPlay(w.f, pose(w), 0);
    }
  }
  const pose = w => { const k = w.post && w.post.kind, r = Math.random(); return has(w.f, k === "look" ? (r < 0.3 ? "browse" : r < 0.5 ? "folded" : "idle") : r < 0.42 ? "browse" : r < 0.7 ? "reach" : "idle"); };
  function go(R, w, x, z, yaw, mode) { const p = route(R, w.x, w.z, x, z); if (!p) { w.t = 1.5; return false; } w.path = p; w.end = yaw; w.mode = mode; pedPlay(w.f, "walk", 0.25, w.sp / (typeof WALK_SPEED === "number" ? WALK_SPEED : 1.4)); return true; }
  function next(R, w) {                                    // what someone does when they have finished looking
    if (w.post) { w.post.by = null; w.post = null; } w.seen++;
    if (w.seen > 2 + Math.random() * 3 && R.queue.length && R.line.length < R.queue.length) { const q = R.queue[R.line.length]; if (go(R, w, q.x, q.z, q.yaw, "queue")) { R.line.push(w); return; } }
    if (!R.noExit && (w.seen > 6 || (!R.posts.length && Math.random() < 0.6)) && go(R, w, (Math.random() - 0.5) * 0.9, R.D / 2 - 1.0, 0, "out")) return;
    const free = R.posts.filter(p => !p.by); if (!free.length) { if (!R.noExit && go(R, w, (Math.random() - 0.5), R.D / 2 - 1.0, 0, "out")) return; w.t = 4; return; }
    for (let k = 0; k < 4; k++) { const p = free[Math.floor(Math.random() * free.length)]; if (go(R, w, p.x, p.z, p.yaw, "look")) { p.by = w; w.post = p; return; } }
    w.t = 3;
  }
  function crowd(R, dt) {
    if (!R.folk) { begin(R); if (!R.folk) return; }
    const px = player.pos.x - R.ox, pz = player.pos.z - R.oz; let plans = 2;
    if (R.clerkFig && !(typeof robbery === "object" && robbery && robbery.on)) { R.clerkT = (R.clerkT || 5) - dt; if (R.clerkT < 0 && /^(idle|browse|bow)$/.test(R.clerkFig.clip)) { R.clerkT = 3 + Math.random() * 6; pedPlay(R.clerkFig, R.line.length && Math.random() < 0.7 ? has(R.clerkFig, "browse") : "idle", 0.4); } }
    for (const w of R.folk) {
      if (w.hold) { w.f.mixer.update(dt); continue; }   // talking to Seiko (talk.js)
      const far = Math.hypot(w.x - px, w.z - pz) > 9; w.acc = (w.acc || 0) + dt; if (far && w.acc < 0.05) continue; const step = w.acc; w.acc = 0;
      if (w.away > 0) { w.away -= step; if (w.away <= 0) { w.f.holder.visible = true; w.x = (Math.random() - 0.5) * 0.9; w.z = R.D / 2 + 0.9; w.seen = 0; w.path = [[w.x, R.D / 2 - 1.2]]; w.end = PI; w.mode = "in"; pedPlay(w.f, "walk", 0.1, w.sp / 1.4); } continue; }
      w.f.mixer.update(step);
      if (w.staff || w.sit) { w.t -= step; if (w.t <= 0) { w.t = 3 + Math.random() * 7; pedPlay(w.f, has(w.f, w.act[Math.floor(Math.random() * w.act.length)]), 0.6); } continue; }
      if (w.path && w.path.length) {
        const q = w.path[0], dx = q[0] - w.x, dz = q[1] - w.z, d = Math.hypot(dx, dz), mv = Math.min(d, w.sp * step); let nx = d > 1e-4 ? w.x + dx / d * mv : w.x, nz = d > 1e-4 ? w.z + dz / d * mv : w.z;
        // they step round each other (not at the very end of a walk: the place they are going to is theirs)
        if (d > 0.7) for (const o of R.folk) { if (o === w || o.sit || o.away > 0 || o.x === undefined) continue; const ex = nx - o.x, ez = nz - o.z, e = Math.hypot(ex, ez); if (e > 0.56 || e < 1e-3) continue; const k = (0.56 - e) * Math.min(1, step * 7) / e, sx = nx + ex * k - ez * k * 0.8, sz = nz + ez * k + ex * k * 0.8; if (!inBlocked(R, sx, sz, 0.24)) { nx = sx; nz = sz; } }
        if (Math.hypot(nx - px, nz - pz) < 0.62 && Math.hypot(nx - px, nz - pz) < Math.hypot(w.x - px, w.z - pz)) { w.held = (w.held || 0) + step; if (w.f.clip !== "idle") pedPlay(w.f, "idle", 0.2); if (w.held > 2.5) { w.held = 0; if (w.mode === "queue") R.line = R.line.filter(o => o !== w); w.path = null; w.mode = "look"; w.t = 0.5; } continue; }
        if (w.f.clip !== "walk") pedPlay(w.f, "walk", 0.2, w.sp / 1.4); w.held = 0; w.x = nx; w.z = nz; if (d > 0.02) { let a = Math.atan2(dx, dz) - w.yaw; a = Math.atan2(Math.sin(a), Math.cos(a)); w.yaw += a * Math.min(1, step * 9); }
        if (d - mv < 0.06) w.path.shift();
        if (!w.path.length) { w.path = null; if (w.mode === "out" && w.z < R.D / 2) { w.path = [[w.x, R.D / 2 + 1.1]]; } else if (w.mode === "out") { w.away = 4 + Math.random() * 14; w.f.holder.visible = false; } else { w.t = w.mode === "in" ? 0.1 : 4 + Math.random() * 12; pedPlay(w.f, w.mode === "look" ? pose(w) : "idle", 0.35); } }
      } else {
        if (w.end !== undefined && w.mode !== "in") { let a = w.end - w.yaw; a = Math.atan2(Math.sin(a), Math.cos(a)); w.yaw += a * Math.min(1, step * 6); }
        if (w.mode === "queue") { const i = R.line.indexOf(w), q = R.queue[i]; if (!q) { w.mode = "look"; w.t = 1; } else if (Math.hypot(q.x - w.x, q.z - w.z) > 0.1) { w.path = [[q.x, q.z]]; w.end = q.yaw; } else if (i === 0) { w.pay = (w.pay || 0) + step; if (w.pay > 7) { w.pay = 0; R.line.shift(); w.seen = 9; w.mode = "look"; w.t = 0; } } if (w.mode === "queue") { w.f.holder.position.set(w.x, 0, w.z); w.f.holder.rotation.y = w.yaw; continue; } }
        w.t -= step; if (w.t <= 0) { if (plans > 0) { plans--; if (w.mode === "look" && w.post && Math.random() < 0.45) { w.t = 3 + Math.random() * 6; pedPlay(w.f, pose(w), 0.45); w.seen += 0.3; } else next(R, w); } }
      }
      w.f.holder.position.set(w.x, 0, w.z); w.f.holder.rotation.y = w.yaw;
    }
  }
  M.crowd = crowd;

  // ---- ready before you reach the door: the nearest shop is fitted out while you are still walking up to it ---------------------------------
  let warmT = 0;
  const tickW = window.tick;
  if (typeof tickW === "function") window.tick = function (dt) {
    const r = tickW.apply(this, arguments); warmT += dt || 0;
    if (warmT > 0.8) { warmT = 0; try { warm(); } catch (e) { if (M.errors.length < 20) M.errors.push("warm " + e); } }
    return r;
  };
  function warm() {
    if (interior.active || (typeof title === "object" && title.on) || !player || !player.placed || typeof shops !== "object" || !shops.list) return;
    const fast = drive && drive.car && Math.abs(drive.car.speed || 0) > 8; if (fast) return; let best = null, bd = 55;
    for (const s of shops.list) { if (!s.door || s.vend || s.parent || s.mall || s.plaza || !STYLE[s.brand] || !interiorSupports(s)) continue; const q = Math.hypot(s.door[0] - player.pos.x, s.door[1] - player.pos.z); if (q < bd && !interior.rooms[keyOf(s)]) { bd = q; best = s; } }
    if (!best) return; const build = () => { if (!interior.active) interiorRoom(best); }; if (bd < 9) build(); else (window.requestIdleCallback ? requestIdleCallback(build, { timeout: 1500 }) : setTimeout(build, 50));
  }
  M.report = () => Object.keys(interior.rooms).filter(k => interior.rooms[k].shopRoom).map(k => { const R = interior.rooms[k], d = R.design; let tri = 0, calls = 0; R.group.traverse(o => { if (o.isMesh) { calls++; const g = o.geometry; tri += (g.index ? g.index.count : g.attributes.position.count) / 3; } }); return { key: k, ceil: d.ceil, wall: d.wall, floor: d.floorM, trim: d.trim, plan: d.plan, ms: R.buildMs, calls, tri: Math.round(tri), people: R.folk ? R.folk.length + (R.clerkFig ? 1 : 0) : 0, items: R.items.length }; });
  // can you walk from the door to everything there is to do? (the way in, every item, every spot, every shelf)
  M.audit = R => { grid(R); const from = [0, R.D / 2 - 1.6], bad = []; const reach = (x, z, tag) => { for (let a = 0; a < 12; a++) for (const q of [0, 0.5, 0.9, 1.4]) { const X = x + Math.cos(a * TAU / 12) * q, Z = z + Math.sin(a * TAU / 12) * q; if (!inBlocked(R, X, Z, 0.24) && route(R, from[0], from[1], X, Z)) return; } bad.push(tag); }; const v = new T.Vector3(); R.group.updateMatrixWorld(true); R.items.forEach(i => { i.mesh.getWorldPosition(v); reach(v.x - R.ox + Math.sin(i.face) * 0.6, v.z - R.oz + Math.cos(i.face) * 0.6, i.it.name); }); (R.spots || []).forEach(s => reach(s.x, s.z, s.label)); return { ok: !bad.length, bad, entry: !inBlocked(R, R.entry.x - R.ox, R.entry.z - R.oz, 0.3) }; };
})();
