// Sorano Flying School (2027-01-02). The only way to fly in Konto: lessons, a licence, then a school aircraft by the hour.
//
// A walk-in hangar at every airfield: beside the cargo depot at the big airport (ap.schoolSite, set by the airport), and a hangar on the apron of
// each small field. Instructor Arai is at the desk. Five lessons lead to the private licence; two more, where the runway is long enough, to the
// jet rating. Each is flown from that field's own runway with the game's own flight model (updateFlight in konto.html): rings to fly through,
// things to do, a score sheet at the end. With a licence the trainer can be hired from any school; with the rating, the jet.
// Airliners at the gates are locked. A gate barrier on an airfield lifts for anyone who comes up to it calmly.
//
//   flightSchool.state()            where things stand          flightSchool.start("solo", ap)   straight into a lesson
//   flightSchool.licence(jet)       grant it (console, tests)   flightSchool.sites               the schools
// Cheat: FLIGHTSCHOOL (5550176) goes to the nearest one. Off: ?flightschool=0 (airliners stay locked). Test: Game/tools/flight-school-test.mjs
(function () {
  "use strict";
  if (/[?&]flightschool=0\b/.test(location.search) || typeof THREE === "undefined" || typeof updateFlight !== "function" || !window.ShopAAA || !window.career) return;
  const T = THREE, PI = Math.PI, S = window.flightSchool = { version: "1.0.0", on: true, sites: [], L: null, hire: null, errors: [] };
  const fresh = () => ({ done: {}, lic: false, jet: false, mins: 0, landings: 0 });
  let st = S.st = fresh();
  const EYE = [0.72, 0.64, -0.27], NEAR = 5;                       // the pilot's eye in the trainer, and how much larger the aircraft is drawn from there
  const TRAINER = { vs: 24, vr: 28, vmax: 75, thr: 5.0, c0: 7.5e-4, ci: 12, pitchRate: 0.5, rollRate: 1.2, rudRate: 0.5, crashV: 4.5 };
  const PRICE = { hire: 25000, hireJet: 180000, excess: 150000, recover: 40000 };
  const clampN = (v, a, b) => Math.max(a, Math.min(b, v)), fail = (w, e) => { if (S.errors.length < 8) { S.errors.push(w + ": " + (e && e.stack || e)); console.warn("[FlightSchool] " + w, e); } };
  const padOn = () => pad.index >= 0;
  const KEY = { full: () => padOn() ? "Hold RT" : "Hold W", idle: () => padOn() ? "Hold LT" : "Hold S", up: () => padOn() ? "Ease the left stick back" : "Tap ↓ to raise the nose", hold: () => padOn() ? "Hold the left stick back" : "Hold ↓", down: () => padOn() ? "Ease the left stick forward" : "Tap ↑ to lower the nose", roll: () => padOn() ? "Left stick to bank" : "← and → to bank, ↓ to hold the nose up", brake: () => padOn() ? "LT, and let it roll out" : "Space to brake" };

  // ================================================================ the aircraft ================================================================
  const canvas = (w, h, f) => { const c = document.createElement("canvas"); c.width = w; c.height = h; f(c.getContext("2d"), w, h); const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = 8; return t; };
  const JPF = "'Noto Sans JP', 'Hiragino Sans', 'Yu Gothic', sans-serif", ENF = "'Konto Sans', Arial, sans-serif";
  // everything of one material in one mesh
  function builder() {
    const sets = new Map(), m4 = new T.Matrix4(), q4 = new T.Quaternion(), one = new T.Vector3(1, 1, 1);
    const put = (mat, g, x, y, z, rx, ry, rz) => { g = g.index ? g.toNonIndexed() : g.clone(); g.applyMatrix4(m4.compose(new T.Vector3(x || 0, y || 0, z || 0), q4.setFromEuler(new T.Euler(rx || 0, ry || 0, rz || 0)), one)); (sets.get(mat) || sets.set(mat, []).get(mat)).push(g); };
    return { put, box: (mat, w, h, d, x, y, z, rx, ry, rz) => { const g = ShopAAA.metricBox(w, h, d).clone(); g.scale(w, h, d); put(mat, g, x, y, z, rx, ry, rz); },
      done(root) { sets.forEach((l, mat) => { const g = new T.BufferGeometry(), N = l.reduce((s, q) => s + q.attributes.position.count, 0); for (const k of ["position", "normal", "uv"]) { const n = k === "uv" ? 2 : 3, a = new Float32Array(N * n); let o = 0; for (const q of l) { a.set(q.attributes[k].array, o); o += q.attributes[k].array.length; } g.setAttribute(k, new T.BufferAttribute(a, n)); } const m = new T.Mesh(g, mat); m.castShadow = !mat.userData.glow && !mat.transparent && !mat.userData.noCast; m.receiveShadow = !mat.userData.noShade; root.add(m); }); return root; } };
  }
  const mirrorZ = g => { g = (g.index ? g.toNonIndexed() : g.clone()); g.scale(1, 1, -1); for (const k in g.attributes) { const a = g.attributes[k], n = a.itemSize; for (let i = 0; i < a.count; i += 3) for (let c = 0; c < n; c++) { const t = a.array[(i + 1) * n + c]; a.array[(i + 1) * n + c] = a.array[(i + 2) * n + c]; a.array[(i + 2) * n + c] = t; } } return g; };
  // the body: [x, half width, top, bottom, squareness] from the cowling back to the tail
  const BODY = [[3.50, .36, .25, -.34, 2.4], [3.36, .46, .33, -.45, 2.6], [3.0, .52, .38, -.54, 2.9], [2.3, .56, .45, -.62, 3.2], [2.05, .57, .49, -.64, 3.3], [1.78, .58, .70, -.65, 3.3], [1.45, .585, .92, -.66, 3.5], [1.18, .585, .99, -.66, 3.7], [0.4, .58, 1.0, -.66, 3.8], [-.35, .56, .98, -.63, 3.6], [-.8, .50, .84, -.58, 3.1], [-1.3, .42, .62, -.50, 2.7], [-2.0, .31, .46, -.38, 2.4], [-3.0, .19, .36, -.20, 2.2], [-4.0, .08, .30, -.02, 2.0], [-4.35, .03, .26, .06, 2.0]];
  const bodyAt = x => { for (let i = 1; i < BODY.length; i++) if (x >= BODY[i][0]) { const a = BODY[i - 1], b = BODY[i], t = (a[0] - x) / (a[0] - b[0]), s = t * t * (3 - 2 * t) * 0.5 + t * 0.5; return a.map((v, k) => v + (b[k] - v) * s); } return BODY[BODY.length - 1]; };
  const ring = (b, a) => { const n = 2 / b[4], c = Math.cos(a), s = Math.sin(a), hy = (b[2] - b[3]) / 2, cy = (b[2] + b[3]) / 2; return [b[0], cy + Math.sign(s) * Math.pow(Math.abs(s), n) * hy, Math.sign(c) * Math.pow(Math.abs(c), n) * b[1]]; };
  const X0 = -4.4, X1 = 3.55, Y0 = -0.72, Y1 = 1.06;
  function bodyGeo() {
    const NX = 64, NA = 40, pos = [], uv = [], idx = [];
    for (let i = 0; i <= NX; i++) { const x = BODY[0][0] + (BODY[BODY.length - 1][0] - BODY[0][0]) * i / NX, b = bodyAt(x); b[0] = x; for (let j = 0; j <= NA; j++) { const a = -PI / 2 + j / NA * PI * 2, p = ring(b, a); pos.push(p[0], p[1], p[2]); const right = j <= NA / 2; uv.push(right ? (p[0] - X0) / (X1 - X0) : 1 - (p[0] - X0) / (X1 - X0), (right ? 0.5 : 0) + 0.5 * (p[1] - Y0) / (Y1 - Y0)); } }
    for (let i = 0; i < NX; i++) for (let j = 0; j < NA; j++) { const a = i * (NA + 1) + j, b = a + 1, c = a + NA + 1, d = c + 1; if (j === NA / 2) { /* the two halves of the picture meet on the roof: give this strip its own corners */ const k = pos.length / 3; for (const q of [a, b, c, d]) { pos.push(pos[q * 3], pos[q * 3 + 1], pos[q * 3 + 2]); uv.push(1 - (pos[q * 3] - X0) / (X1 - X0), 0.5 * (pos[q * 3 + 1] - Y0) / (Y1 - Y0)); } idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } else idx.push(a, b, c, b, d, c); }
    const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    const n = g.attributes.normal, p = g.attributes.position; let out = 0; for (let i = 0; i < p.count; i += 7) out += n.getY(i) * (p.getY(i) - 0.15) + n.getZ(i) * p.getZ(i); if (out < 0) { const ix = g.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = t; } g.computeVertexNormals(); }
    return g;
  }
  // the paint and, on a second sheet, how glossy it is: the windows are glass, the rest is enamel
  function bodyPaint(gloss) {
    const W = 2048, H = 1024, t = canvas(W, H, g => {
      const px = x => (x - X0) / (X1 - X0) * W, sy = y => (1 - (y - Y0) / (Y1 - Y0)) * H / 2;
      for (const right of [true, false]) {
        g.save(); g.beginPath(); g.rect(0, right ? 0 : H / 2, W, H / 2); g.clip(); if (!right) { g.translate(W, H / 2); g.scale(-1, 1); }
        const poly = (c, p) => { g.fillStyle = c; g.beginPath(); p.forEach((q, i) => i ? g.lineTo(px(q[0]), sy(q[1])) : g.moveTo(px(q[0]), sy(q[1]))); g.closePath(); g.fill(); };
        if (gloss) { g.fillStyle = "rgb(0,86,0)"; g.fillRect(0, 0, W, H / 2); } else {
          g.fillStyle = "#f3f0e8"; g.fillRect(0, 0, W, H / 2);
          poly("#123a63", [[-4.4, .02], [-1.6, -.14], [1.2, -.24], [3.55, -.20], [3.55, -.8], [-4.4, -.8]]); poly("#e0902a", [[-4.4, .09], [-1.6, -.07], [1.2, -.17], [3.55, -.13], [3.55, -.20], [1.2, -.24], [-1.6, -.14], [-4.4, .02]]);
          g.strokeStyle = "rgba(40,46,54,.35)"; g.lineWidth = 2; for (const x of [3.12, 2.12, -.95, -1.9, -2.9]) { g.beginPath(); g.moveTo(px(x), 0); g.lineTo(px(x), H / 2); g.stroke(); }
          g.fillStyle = "rgba(40,46,54,.28)"; for (const x of [3.07, 2.07, -1.0, -1.95, -2.95]) for (let y = -.6; y < .95; y += .045) g.fillRect(px(x), sy(y), 2.4, 2.4);
          g.strokeRect(px(-.02), sy(.9), px(1.15) - px(-.02), sy(-.45) - sy(.9)); g.fillStyle = "#3a3f46"; g.fillRect(px(.06), sy(.17), 34, 8);         // the door and its handle
          g.fillStyle = "#1b1e22"; g.beginPath(); g.ellipse(px(3.3), sy(-.02), 20, 34, 0, 0, 7); g.fill();
        }
        const glass = gloss ? "rgb(0,8,0)" : "#18242f";
        poly(glass, [[2.02, .50], [1.42, .93], [1.28, .93], [1.28, .32], [1.55, .32]]); poly(glass, [[1.14, .88], [.58, .88], [.58, .26], [1.14, .26]]); poly(glass, [[.48, .88], [-.02, .86], [-.10, .28], [.48, .26]]); poly(glass, [[-.22, .84], [-.62, .76], [-1.05, .50], [-1.05, .42], [-.28, .36]]);
        if (!gloss) { g.save(); g.restore(); }
        g.restore();
        if (!gloss) { // the lettering reads left to right on both sides
          const lx = x => right ? px(x) : W - px(x), oy = right ? 0 : H / 2; g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = "#123a63"; g.font = "900 76px " + ENF; g.fillText("JA 64 SK", lx(-2.15), oy + sy(.145)); g.fillStyle = "#f3f0e8"; g.font = "800 40px " + ENF; g.fillText("SORANO FLYING SCHOOL", lx(.35), oy + sy(-.36)); g.font = "700 24px " + JPF; g.fillText("そらの飛行学校", lx(.35), oy + sy(-.49));
        }
      }
    });
    if (gloss) t.encoding = T.LinearEncoding; return t;
  }
  // a wing, tailplane or fin: an aerofoil drawn out from the root to the tip, [out, leading edge, chord, height, thickness]
  function foil(secs) {
    const N = 14, pos = [], uv = [], idx = [], P = []; for (let i = 0; i <= N; i++) { const t = 1 - Math.cos(i / N * PI / 2); P.push([t, 1]); } const prof = P.slice().reverse().concat(P.slice(1).map(p => [p[0], -1]));
    const th = (x, s) => s * 5 * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x * x * x - 0.1036 * x * x * x * x) * (s > 0 ? 1.15 : 0.75);
    secs.forEach(s => prof.forEach((p, i) => { pos.push(s[1] - p[0] * s[2], s[3] + th(p[0], p[1]) * s[4] * s[2], s[0]); uv.push(s[0] * 0.5, i / prof.length * 1.6); })); const M = prof.length;
    for (let i = 0; i < secs.length - 1; i++) for (let j = 0; j < M - 1; j++) { const a = i * M + j, b = a + 1, c = a + M, d = c + 1; idx.push(a, b, c, b, d, c); }
    const k = pos.length / 3, e = secs[secs.length - 1], cap = (secs.length - 1) * M; pos.push(e[1] - e[2] * .4, e[3], e[0] + 0.05); uv.push(0, 0); for (let j = 0; j < M - 1; j++) idx.push(cap + j, cap + j + 1, k);
    const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    let s = 0; for (let j = 0; j < N; j++) s += g.attributes.normal.getY(M + j); if (s < 0) { for (let i = 0; i < idx.length; i += 3) { const t = idx[i]; idx[i] = idx[i + 1]; idx[i + 1] = t; } g.setIndex(idx); g.computeVertexNormals(); } return g;
  }
  const tube = (B, mat, a, b, r, r2) => { const A = new T.Vector3(...a), d = new T.Vector3(...b).sub(A), L = d.length(), g = new T.CylinderGeometry(r2 === undefined ? r : r2, r, L, 10); g.applyMatrix4(new T.Matrix4().makeRotationFromQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize()))); const m = A.add(new T.Vector3(...b)).multiplyScalar(.5); B.put(mat, g, m.x, m.y, m.z); };
  let proto = null;
  function trainerProto() {
    if (proto) return proto;
    const M = ShopAAA.mat, B = builder(), root = new T.Group(), skin = M("paint").clone(); skin.map = bodyPaint(false); skin.roughnessMap = bodyPaint(true); skin.roughness = 1; skin.color.set(0xffffff); skin.normalScale = new T.Vector2(.05, .05); if (gfx.env) { skin.envMap = gfx.env; skin.envMapIntensity = 0.6; }
    const white = M("paint", "#f3f0e8"), navy = M("paint", "#123a63"), amber = M("paint", "#e0902a"), steel = M("metal", "#b4bac0"), dark = M("plastic", "#15171a"), line = M("plastic", "#5b6168");
    B.put(skin, bodyGeo());
    // wing: straight to half span, then tapering; the flap and aileron gaps, struts, tips and lamps
    const wing = foil([[0, 1.30, 1.62, .99, .125], [.58, 1.30, 1.62, .99, .125], [2.9, 1.30, 1.62, 1.04, .12], [5.3, 1.18, 1.16, 1.09, .11], [5.5, 1.08, .92, 1.10, .09]]); B.put(white, wing); B.put(white, mirrorZ(wing));
    for (const s of [-1, 1]) {
      B.box(line, .014, .008, 2.25, .18, 1.10, s * 1.75); B.box(line, .014, .008, 2.1, .25, 1.135, s * 3.98, 0, s * -.07); B.box(line, .46, .008, .014, -.05, 1.085, s * 2.9);
      tube(B, white, [.55, -.42, s * .56], [.62, .97, s * 2.55], .035); tube(B, white, [.72, -.42, s * .56], [.78, .97, s * 2.55], .02);
      const tp = foil([[0, -3.2, .98, .24, .09], [1.5, -3.42, .70, .24, .08], [1.62, -3.5, .55, .24, .06]]); B.put(white, s > 0 ? tp : mirrorZ(tp)); B.box(line, .012, .006, 1.45, -3.72, .276, s * .82, 0, s * .05);
      // main legs of sprung steel, wheels in spats
      tube(B, steel, [.02, -.58, s * .42], [-.06, -1.08, s * 1.22], .045, .032); const sp = new T.SphereGeometry(.24, 20, 14); sp.scale(1.9, .82, .5); B.put(navy, sp, -.10, -1.05, s * 1.28); B.put(dark, new T.TorusGeometry(.155, .055, 10, 22), -.06, -1.15, s * 1.28); B.put(steel, new T.CylinderGeometry(.06, .06, .12, 12), -.06, -1.15, s * 1.28, PI / 2);
      B.put(steel, new T.CylinderGeometry(.035, .035, .34, 12), 2.75, -.66, s * .2, 0, 0, .5);                       // exhausts
      B.box(steel, .26, .03, .2, .55, -.74, s * .72);                                                                                                       // the step
    }
    const sp = new T.SphereGeometry(.22, 20, 14); sp.scale(1.9, .85, .5); tube(B, steel, [2.72, -.5, 0], [2.78, -1.05, 0], .04); B.put(navy, sp, 2.74, -1.07, 0); B.put(dark, new T.TorusGeometry(.14, .05, 10, 22), 2.78, -1.165, 0); B.put(steel, new T.CylinderGeometry(.05, .05, .1, 12), 2.78, -1.165, 0, PI / 2);
    // fin and its fillet, in the school's blue with an amber band
    const fin = foil([[0, -2.55, 1.75, 0, .05], [.22, -2.95, 1.35, 0, .075], [1.0, -3.42, .96, 0, .08], [1.42, -3.68, .72, 0, .07], [1.5, -3.78, .55, 0, .05]]); fin.rotateX(-PI / 2); B.put(navy, fin, 0, .30, 0); B.box(amber, .84, .10, .085, -3.92, 1.36, 0); B.box(line, .012, 1.25, .1, -3.97, .98, 0, 0, 0, .18);
    tube(B, steel, [.9, 1.1, .2], [.72, 1.46, .2], .006); tube(B, steel, [.1, 1.12, -.15], [-.12, 1.42, -.15], .006); tube(B, steel, [.9, 1.0, -3.2], [1.0, .84, -3.2], .012); tube(B, steel, [1.0, .84, -3.2], [1.32, .84, -3.2], .012);       // aerials, pitot
    const lamp = (hex, k) => { const m = M("plastic", hex).clone(); m.emissive = new T.Color(hex).convertSRGBToLinear(); m.emissiveIntensity = k; m.userData.glow = true; nightMats.push({ m: m, gain: k * 3, floor: k }); return m; };
    B.put(lamp("#ff2a20", .5), new T.SphereGeometry(.05, 10, 8), 1.0, 1.1, -5.53); B.put(lamp("#20e060", .5), new T.SphereGeometry(.05, 10, 8), 1.0, 1.1, 5.53); B.put(lamp("#ffffff", .5), new T.SphereGeometry(.045, 10, 8), -4.4, .24, 0); B.put(lamp("#fff2cf", .4), new T.SphereGeometry(.1, 14, 10), 3.42, -.3, 0);
    B.done(root);
    const pr = new T.Group(), PB = builder(), blade = new T.BoxGeometry(.03, .94, .16, 1, 8, 1), bp = blade.attributes.position; for (let i = 0; i < bp.count; i++) { const y = bp.getY(i) + .47, tw = .95 - y * .75, x = bp.getX(i), z = bp.getZ(i) * (1 - .35 * y); bp.setXYZ(i, x * Math.cos(tw) + z * Math.sin(tw), y + .06, -x * Math.sin(tw) + z * Math.cos(tw)); } blade.computeVertexNormals();
    PB.put(dark, blade); PB.put(dark, blade, 0, 0, 0, PI); for (const s of [0, PI]) PB.box(amber, .035, .08, .12, 0, s ? -.95 : .95, 0, s); const cone = new T.LatheGeometry([[0, .34], [.07, .29], [.13, .19], [.165, .05], [.17, -.04], [0, -.04]].map(p => new T.Vector2(p[0], p[1])), 20); cone.rotateZ(-PI / 2); PB.put(navy, cone); PB.done(pr); pr.position.set(3.58, -.03, 0); pr.name = "prop"; root.add(pr);
    const disc = new T.Mesh(new T.CircleGeometry(1.0, 36), new T.MeshStandardMaterial({ color: 0x1c1f23, roughness: .5, transparent: true, opacity: 0, depthWrite: false, side: T.DoubleSide })); disc.rotation.y = PI / 2; disc.position.copy(pr.position); disc.name = "disc"; disc.visible = false; root.add(disc);
    return (proto = root);
  }
  S.trainer = function () {
    const g = trainerProto().clone(); g.userData = { gearH: 1.43, gear: [], fixedGear: true, prop: g.getObjectByName("prop"), disc: g.getObjectByName("disc"), hi: true, jet: false, r: .6, len: 8, span: 11, trainer: true }; return g;
  };
  // the panel, seen from the left seat: the same instruments as the card at the bottom of the screen, on a screen of their own
  let cock = null, pfdT = null, navC = null, navT = null;
  function cockpit() {
    if (cock) return cock;
    const M = ShopAAA.mat, B = builder(), g = new T.Group(), black = M("plastic", "#1b1d20"), grey = M("plastic", "#3c4046"), trim = M("plastic", "#cfc8ba"), steel = M("metal", "#aab0b6"), red = M("plastic", "#b32a20");
    B.box(grey, .06, .48, 1.12, 1.47, .22, 0, 0, 0, -.12); B.box(black, .34, .035, 1.16, 1.50, .475, 0, 0, 0, -.06); B.box(black, .05, .05, 1.16, 1.345, .47, 0);
    for (const s of [-1, 1]) { tube(B, trim, [1.98, .47, s * .54], [1.42, .97, s * .53], .028); tube(B, trim, [1.16, .2, s * .565], [1.24, .97, s * .55], .03); B.box(trim, 1.9, .05, .05, .6, .22, s * .575); B.box(trim, 1.5, .05, .06, .45, .96, s * .55); tube(B, black, [1.44, .18, s * .27], [1.18, .2, s * .27], .016); B.box(black, .03, .035, .26, 1.17, .2, s * .27); for (const k of [-1, 1]) B.box(black, .035, .13, .03, 1.165, .24, s * .27 + k * .13, k * .25); }
    B.box(trim, .05, .06, 1.1, 1.42, .965, 0); B.box(black, .03, .05, .02, 1.42, .925, 0); B.box(black, .05, .055, .085, 1.42, .885, 0); B.box(M("plastic", "#d8d3c4"), .004, .022, .06, 1.392, .885, 0); B.put(steel, new T.CylinderGeometry(.014, .014, .1, 10), 1.40, .06, .02, 0, 0, PI / 2); B.put(black, new T.CylinderGeometry(.028, .028, .03, 14), 1.345, .06, .02, 0, 0, PI / 2); B.put(steel, new T.CylinderGeometry(.01, .01, .08, 10), 1.40, .06, .1, 0, 0, PI / 2); B.put(red, new T.CylinderGeometry(.022, .022, .025, 14), 1.35, .06, .1, 0, 0, PI / 2);
    for (let i = 0; i < 7; i++) B.box(i % 3 ? steel : red, .02, .04, .018, 1.425, .06, -.48 + i * .045, 0, 0, .3);
    B.done(g); g.traverse(o => { if (o.isMesh) o.castShadow = false; });
    navC = document.createElement("canvas"); navC.width = 420; navC.height = 300; navT = new T.CanvasTexture(navC); navT.encoding = T.sRGBEncoding; pfdT = new T.CanvasTexture(flight.pfd); pfdT.encoding = T.sRGBEncoding;
    const screen = (t, w, h, z) => { const bz = builder(), b = new T.Group(); bz.box(black, .03, h + .035, w + .035, 1.432, .285, z, 0, 0, -.12); bz.done(b); b.children.forEach(o => { o.castShadow = false; }); g.add(b); const m = new T.MeshStandardMaterial({ color: 0x050607, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: .95, roughness: .25, metalness: 0, normalMap: M("plastic").normalMap, normalScale: new T.Vector2(.02, .02) }); m.userData.glow = true; const q = new T.Mesh(new T.PlaneGeometry(w, h), m); q.rotation.set(0, -PI / 2, 0); const o = new T.Group(); o.add(q); o.position.set(1.413, .285, z); o.rotation.z = -.12; g.add(o); };
    screen(pfdT, .50, .274, -.27); screen(navT, .40, .286, .27); g.visible = false; return (cock = g);
  }
  function navDraw() {
    const g = navC.getContext("2d"), W = 420, H = 300, f = flight, cx = W / 2, cy = 215, L = S.L; g.fillStyle = "#0a1017"; g.fillRect(0, 0, W, H); const near = L && L.ring() ? Math.hypot(L.ring().p.x - f.pos.x, L.ring().p.z - f.pos.z) : 2000, k = 150 / clampN(near * 1.15, 400, 6000);
    const at = (x, z) => { const dx = x - f.pos.x, dz = z - f.pos.z, c = Math.cos(f.h), s = Math.sin(f.h); return [cx + (-dx * c + dz * s) * k, cy - (dx * s + dz * c) * k]; };
    g.strokeStyle = "rgba(255,255,255,.18)"; g.lineWidth = 1.5; for (const r of [70, 140]) { g.beginPath(); g.arc(cx, cy, r, 0, 7); g.stroke(); }
    (world.airports || []).forEach(a => { const u = fromRectLocal(-a.len / 2, 0, a.cx, a.cz, a.yaw), v = fromRectLocal(a.len / 2, 0, a.cx, a.cz, a.yaw), p = at(u[0], u[1]), q = at(v[0], v[1]); g.strokeStyle = "#cfd6dd"; g.lineWidth = Math.max(4, a.wid * k); g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(q[0], q[1]); g.stroke(); });
    if (L && L.rings) { g.strokeStyle = "#e05ad0"; g.lineWidth = 3; g.beginPath(); g.moveTo(cx, cy); L.rings.slice(L.ri).forEach(r => { const p = at(r.p.x, r.p.z); g.lineTo(p[0], p[1]); }); g.stroke(); L.rings.slice(L.ri).forEach((r, i) => { const p = at(r.p.x, r.p.z); g.fillStyle = i ? "#e05ad0" : "#ffc24a"; g.beginPath(); g.arc(p[0], p[1], i ? 5 : 8, 0, 7); g.fill(); }); }
    g.fillStyle = "#fff"; g.beginPath(); g.moveTo(cx, cy - 13); g.lineTo(cx + 9, cy + 10); g.lineTo(cx, cy + 5); g.lineTo(cx - 9, cy + 10); g.fill(); g.font = "700 17px " + ENF; g.textAlign = "left"; g.fillStyle = "#9fb2c4"; g.fillText("MAP", 14, 26); if (L && L.ring()) { g.textAlign = "right"; g.fillStyle = "#ffc24a"; g.fillText((near / 1000).toFixed(1) + " km", W - 14, 26); }
  }

  // ================================================================ the hangar =================================================================
  const matOf = {}, own = (k, f) => matOf[k] || (matOf[k] = f());
  function flatMat() { return own("apron", () => { const m = ShopAAA.mat("concrete", "#c9c8c0").clone(); m.polygonOffset = true; m.polygonOffsetFactor = -4; m.polygonOffsetUnits = -4; return m; }); }
  function paintMat(hex) { return own("line" + hex, () => { const m = ShopAAA.mat("paint", hex).clone(); m.polygonOffset = true; m.polygonOffsetFactor = -6; m.polygonOffsetUnits = -6; return m; }); }
  const quad = (w, d) => { const g = new T.PlaneGeometry(w, d); g.rotateX(-PI / 2); const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * w, u.getY(i) * d); return g; };
  // corrugated steel: w along x, h up, folded every 60 cm
  function sheet(w, h, bend) {
    const pos = [], uv = [], n = Math.round(w / .62), ps = [[0, 0], [.42, 0], [.5, 1], [.92, 1]], X = []; for (let i = 0; i < n; i++) ps.forEach(p => X.push([(i + p[0]) * w / n - w / 2, p[1] * .05])); X.push([w / 2, 0]); const V = bend ? 26 : 1;
    const at = (q, t) => bend ? [q[0], ...bend(t, q[1])] : [q[0], t * h, q[1]];
    for (let i = 0; i < X.length - 1; i++) for (let j = 0; j < V; j++) { const a = X[i], b = X[i + 1], t = j / V, s = (j + 1) / V; for (const [q, r] of [[a, t], [b, t], [b, s], [a, t], [b, s], [a, s]]) { pos.push(...at(q, r)); uv.push(q[0], r * h); } }
    const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); return g;
  }
  const made = {};
  function hangar(W, D) {
    const key = W + "x" + D; if (made[key]) return made[key];
    const M = ShopAAA.mat, B = builder(), root = new T.Group(), EV = 7.2, RISE = W * .13, x0 = -W / 2, z1 = D / 2, DX = x0 + 4.4;
    const clad = own("clad", () => { const m = M("paint", "#e9e5db").clone(); m.side = T.DoubleSide; m.userData = Object.assign({}, m.userData, { noCast: true }); return m; }), roof = own("roof", () => { const m = M("metal", "#8fa0ad").clone(); m.side = T.DoubleSide; m.metalness = .25; m.userData = Object.assign({}, m.userData, { noCast: true, noShade: true }); return m; }), liner = M("paint", "#eceae2"), rib = M("paint", "#8fa6b8");
    const steel = M("paint", "#123a63"), grey = M("metal", "#9aa2aa"), dark = M("metal", "#3a3f46"), wood = M("wood", "#e6d2b0"), walnut = M("wood", "#a58a6c"), cream = M("paint", "#f3f0e8"), amber = M("paint", "#e0902a"), cloth = M("cloth", "#37618c"), black = M("plastic", "#1b1d20"), slab = own("floor", () => { const m = M("concrete", "#b9bab6").clone(); m.roughness = .5; return m; });
    const glass = own("glass", () => { const m = M("paint", "#dff0f4").clone(); m.transparent = true; m.opacity = .22; m.roughness = .05; m.depthWrite = false; return m; });
    const glow = (k, hex, d, n) => own(k, () => { const m = M("plastic", hex).clone(); m.emissive = new T.Color(hex).convertSRGBToLinear(); m.emissiveIntensity = d; m.userData.glow = true; nightMats.push({ m: m, gain: n, floor: d }); return m; });
    const pic = (k, w, h, f, d) => own(k, () => { const t = canvas(w, h, f), m = M("paint").clone(); m.map = t; m.color.set(0xffffff); m.emissive = new T.Color(1, 1, 1); m.emissiveMap = t; m.emissiveIntensity = d; m.userData.glow = true; nightMats.push({ m: m, gain: d * 3.4, floor: d }); return m; });
    const R = (W * W / 4 + RISE * RISE) / (2 * RISE), half = Math.asin(W / 2 / R), arcY = x => EV + Math.sqrt(R * R - x * x) - (R - RISE);
    // floor, walls, roof
    B.box(slab, W, .12, D, 0, .04, 0); for (let x = x0 + 5; x < W / 2 - 1; x += 5) B.box(dark, .02, .004, D, x, .101, 0);
    for (const s of [-1, 1]) { const w = sheet(D, EV); B.put(clad, w, s * W / 2, .1, 0, 0, s * PI / 2); B.box(steel, .1, .5, D + .1, s * (W / 2 + .03), .32, 0); }
    const back = (x, w, y, h) => B.put(clad, sheet(w, h), x, y, z1); back((DX + 1.7 + W / 2) / 2, W / 2 - DX - 1.7, .1, EV); back((x0 + DX - 1.7) / 2, DX - 1.7 - x0, .1, EV); back(DX, 3.4, 3.1, EV - 3);
    for (const z of [z1, -D / 2]) { const sh = new T.Shape(); sh.moveTo(-W / 2, EV - .05); for (let i = 0; i <= 28; i++) { const x = -W / 2 + i * W / 28; sh.lineTo(x, arcY(clampN(x, -W / 2 + .01, W / 2 - .01)) + .02); } sh.lineTo(W / 2, EV - .05); const gb = new T.ExtrudeGeometry(sh, { depth: .12, bevelEnabled: false, curveSegments: 1 }); B.put(z > 0 ? cream : steel, gb, 0, 0, z - .06); }
    const rf = sheet(D + 2.4, W, (t, k) => { const a = -half + t * half * 2; return [EV + (R + k) * Math.cos(a) - (R - RISE), -(R + k) * Math.sin(a)]; }); B.put(roof, rf, 0, .12, 0, 0, PI / 2);
    // the lining, which is also what keeps the sun out
    for (const s of [-1, 1]) B.box(liner, .08, EV, D, s * (W / 2 - .1), EV / 2 + .1, 0); B.box(liner, W / 2 - DX - 1.7, EV, .08, (DX + 1.7 + W / 2) / 2, EV / 2 + .1, z1 - .09); B.box(liner, DX - 1.7 - x0, EV, .08, (x0 + DX - 1.7) / 2, EV / 2 + .1, z1 - .09); B.box(liner, 3.4, EV - 3, .08, DX, (EV + 3) / 2 + .1, z1 - .09);
    for (let k = 0; k < 20; k++) { const a = -W / 2 + k * W / 20, b = a + W / 20, ya = arcY(clampN(a, -W / 2 + .01, W / 2)), yb = arcY(clampN(b, -W / 2, W / 2 - .01)); B.box(liner, Math.hypot(b - a, yb - ya) + .06, .06, D + .1, (a + b) / 2, (ya + yb) / 2 + .02, 0, 0, 0, Math.atan2(yb - ya, b - a)); }
    const fold = own("fold", () => { const m = liner.clone(); m.userData = Object.assign({}, liner.userData, { noCast: true }); return m; });
    for (const s of [-1, 1]) B.put(fold, sheet(D - .1, EV), s * (W / 2 - .16), .1, 0, 0, -s * PI / 2); for (const [x, w, y] of [[(DX + 1.7 + W / 2) / 2, W / 2 - DX - 1.7, 0], [(x0 + DX - 1.7) / 2, DX - 1.7 - x0, 0], [DX, 3.4, 3]]) B.put(fold, sheet(w, EV - y), x, y + .1, z1 - .15, 0, PI);
    // a painted band round the foot of the walls
    for (const s of [-1, 1]) { B.box(steel, .03, 1.15, D - .1, s * (W / 2 - .24), .68, 0); B.box(amber, .034, .07, D - .1, s * (W / 2 - .24), 1.29, 0); } for (const [x, w] of [[(DX + 1.7 + W / 2) / 2, W / 2 - DX - 1.7], [(x0 + DX - 1.7) / 2, DX - 1.7 - x0]]) { B.box(steel, w - .1, 1.15, .03, x, .68, z1 - .23); B.box(amber, w - .1, .07, .034, x, 1.29, z1 - .23); }
    // the frame: columns, arches, purlins, a truss web
    for (let i = 0, n = Math.round(D / 5.6); i <= n; i++) { const z = -D / 2 + .25 + i * (D - .5) / n; for (const s of [-1, 1]) { B.box(rib, .28, EV, .18, s * (W / 2 - .2), EV / 2 + .1, z); tube(B, rib, [s * (W / 2 - .3), EV - 1.6, z], [s * (W / 2 - 2.6), arcY(W / 2 - 2.6) - .2, z], .05); } for (let k = 0; k < 16; k++) { const a = -W / 2 + .2 + k * (W - .4) / 16, b = a + (W - .4) / 16, ya = arcY(a) - .2, yb = arcY(b) - .2; B.box(rib, Math.hypot(b - a, yb - ya) + .05, .24, .14, (a + b) / 2, (ya + yb) / 2, z, 0, 0, Math.atan2(yb - ya, b - a)); } tube(B, grey, [-W / 2 + .3, EV, z], [W / 2 - .3, EV, z], .035); for (let k = 1; k < 8; k++) { const x = -W / 2 + k * W / 8; tube(B, grey, [x, EV, z], [x, arcY(x) - .2, z], .022); } }
    for (let k = 1; k < 8; k++) { const x = -W / 2 + k * W / 8; B.box(grey, .07, .12, D - .4, x, arcY(x) - .05, 0); }
    // sliding doors, run back to both sides, on their rail
    for (const s of [-1, 1]) for (let k = 0; k < 3; k++) { const pw = W * .105, x = s * (W / 2 - pw / 2 - k * .35), z = -D / 2 - .12 - k * .2; B.put(clad, sheet(pw, EV - .25), x, .14, z); B.box(steel, pw, .2, .1, x, .22, z); B.box(steel, pw, .16, .1, x, EV - .1, z); for (const q of [-1, 1]) B.box(steel, .1, EV - .2, .1, x + q * pw / 2, EV / 2 + .05, z); const win = glow("win", "#cfe2ea", .06, .5); B.box(win, pw * .62, .9, .05, x, 2.3, z - .05); }
    B.box(dark, W, .07, .8, 0, .075, -D / 2 - .3); B.box(steel, W + .3, .5, .9, 0, EV + .2, -D / 2 - .3);
    // the name over the doors, front and back
    const sign = pic("sign", 2048, 256, (g, w, h) => { g.fillStyle = "#123a63"; g.fillRect(0, 0, w, h); g.fillStyle = "#e0902a"; g.fillRect(0, h - 26, w, 26); g.fillStyle = "#f6f1e4"; g.textBaseline = "middle"; g.textAlign = "left"; g.font = "900 108px " + ENF; g.fillText("Sorano Flying School", 250, 116); const q = g.measureText("Sorano Flying School").width; SignShape.text(g, "そらの飛行学校", 290 + q, 120, w - q - 390, 74, "800 {}px " + JPF); g.save(); g.translate(135, 116); g.beginPath(); g.arc(0, 0, 76, 0, 7); g.fill(); g.fillStyle = "#123a63"; g.beginPath(); g.moveTo(-54, 20); g.quadraticCurveTo(-10, -34, 56, -38); g.quadraticCurveTo(14, -4, 2, 46); g.quadraticCurveTo(-10, 16, -54, 20); g.fill(); g.restore(); }, .22);
    const sw = Math.min(W * .56, 24), sh = sw / 8; B.put(steel, SignShape.geo(sw + .2, sh + .2, .12), 0, EV + 1.2 + sh / 2, -D / 2 - .12); B.put(sign, SignShape.geo(sw, sh), 0, EV + 1.2 + sh / 2, -D / 2 - .2, 0, PI); B.put(steel, SignShape.geo(8.3, 1.14, .1), DX + 2.2, 4.2, z1 + .12); B.put(sign, SignShape.geo(8.2, 1.025), DX + 2.2, 4.2, z1 + .19);
    // the public door: a glazed porch with both leaves open, a canopy and a planter each side
    for (const s of [-1, 1]) { B.box(steel, .12, 3.0, .24, DX + s * 1.64, 1.6, z1); const lx = DX + s * 1.56, lz = z1 + .72; B.box(glass, .03, 2.5, 1.3, lx, 1.45, lz); for (const q of [-1, 1]) B.box(grey, .06, 2.6, .06, lx, 1.42, lz + q * .66); B.box(grey, .06, .1, 1.3, lx, .2, lz); B.box(grey, .05, .05, .5, lx - s * .06, 1.15, lz); B.box(walnut, .9, .5, .5, DX + s * 2.6, .32, z1 + .6); for (let i = 0; i < 9; i++) { const l = new T.SphereGeometry(.16 + (i % 3) * .04, 9, 7); B.put(M("cloth", ["#3f6b38", "#4f7d3f", "#2f5a34"][i % 3]), l, DX + s * 2.6 - .34 + (i % 5) * .17, .68 + (i % 2) * .13, z1 + .5 + (i % 3) * .1); } }
    B.box(steel, 4.6, .14, 1.9, DX, 3.2, z1 + .9); B.box(grey, 3.2, .1, .22, DX, 3.02, z1); for (const s of [-1, 1]) tube(B, grey, [DX + s * 2.1, 3.25, z1 + 1.7], [DX + s * 2.1, 4.5, z1 + .05], .02); B.box(M("cloth", "#4a4f55"), 2.6, .02, 1.6, DX, .11, z1 - 1.1);
    // the desk: a timber counter, a lamp, a screen, a model aeroplane; headsets and charts behind
    const cx = x0 + 8.2, cz = z1 - 4.2; B.box(walnut, .7, 1.0, 4.4, cx, .6, cz); for (let i = 0; i < 15; i++) B.box(wood, .03, .9, .2, cx - .36, .6, cz - 2.05 + i * .292); B.box(cream, .9, .05, 4.6, cx, 1.12, cz); B.box(amber, .02, .06, 4.4, cx - .39, 1.06, cz); B.box(black, .03, .36, .56, cx + .12, 1.42, cz + 1.3, 0, .2); B.box(black, .16, .02, .2, cx + .1, 1.155, cz + 1.3); B.box(black, .03, .12, .04, cx + .13, 1.2, cz + 1.3); B.box(black, .14, .02, .4, cx + .32, 1.16, cz + 1.25);
    for (let i = 0; i < 4; i++) B.box(M("card", ["#f4efe2", "#dfe8ef", "#f4efe2", "#f2dcb8"][i]), .22, .012, .3, cx - .1 + i * .012, 1.15 + i * .012, cz - .5 + i * .01, 0, .1 * i); B.put(grey, new T.CylinderGeometry(.045, .04, .1, 14), cx + .1, 1.2, cz - .05); for (let i = 0; i < 4; i++) tube(B, i % 2 ? amber : steel, [cx + .1, 1.2, cz - .05], [cx + .08 + i * .015, 1.36, cz - .09 + i * .025], .005);
    const shelf = x0 + 11.4; B.box(wood, .06, 2.5, 5, shelf, 1.35, cz); B.put(sign, SignShape.geo(4.4, .55), shelf + .035, 1.95, cz, 0, PI / 2); B.box(steel, .03, .7, 5, shelf + .03, .45, cz); B.box(amber, .034, .05, 5, shelf + .03, .82, cz); for (let i = 0; i < 4; i++) B.box(walnut, .32, .04, 4.8, shelf - .18, .7 + i * .55, cz); const cols = ["#b3402e", "#123a63", "#e0902a", "#2f6b58", "#d9d2c2"];
    for (let r = 0; r < 4; r++) for (let i = 0; i < 26; i++) { const h = rnd(r, i, 9201), z = cz - 2.2 + i * .09; if (r === 2 || (r + i) % 9 === 0) continue; B.box(M("card", cols[(h * 5) | 0]), .2, .24 + h * .14, .05 + h * .03, shelf - .17, .72 + r * .55 + .12 + h * .07, z, h > .9 ? .2 : 0); } for (let i = 0; i < 6; i++) { const z = cz - 1.9 + i * .76, y = 2.0; const t = new T.TorusGeometry(.1, .014, 8, 18, PI); B.put(black, t, shelf - .2, y, z, 0, PI / 2); for (const s of [-1, 1]) B.put(i % 2 ? steel : black, new T.CylinderGeometry(.045, .045, .05, 14), shelf - .2, y - .01, z + s * .1, PI / 2); tube(B, grey, [shelf - .2, y - .03, z + .1], [shelf - .32, y - .07, z + .03], .005); }
    // the briefing corner: a sofa, a low table, the circuit on the board, a chart of the island
    const wx = x0 + .5; B.box(cloth, .9, .36, 3.0, wx + .5, .38, z1 - 8); B.box(cloth, .26, .6, 3.0, wx + .18, .78, z1 - 8); for (const s of [-1, 1]) B.box(cloth, .9, .5, .24, wx + .5, .5, z1 - 8 + s * 1.5); for (const s of [-1, 0, 1]) B.box(M("cloth", "#456f9a"), .7, .14, .92, wx + .58, .6, z1 - 8 + s * .96); for (const a of [-.35, .35]) for (const b of [-1.4, 1.4]) B.box(walnut, .06, .2, .06, wx + .5 + a, .18, z1 - 8 + b); B.box(walnut, .7, .05, 1.5, wx + 2, .48, z1 - 8); for (const a of [-.28, .28]) for (const b of [-.65, .65]) B.box(walnut, .05, .38, .05, wx + 2 + a, .28, z1 - 8 + b); for (let i = 0; i < 3; i++) B.box(M("card", cols[i]), .22, .014, .3, wx + 1.95 + i * .05, .515 + i * .014, z1 - 8.3 + i * .1, 0, i * .5);
    const board = pic("board", 1024, 640, (g, w, h) => { g.fillStyle = "#f7f8f6"; g.fillRect(0, 0, w, h); g.strokeStyle = "#2a4f8a"; g.fillStyle = "#2a4f8a"; g.lineWidth = 7; g.lineCap = g.lineJoin = "round"; g.font = "700 46px " + ENF; g.fillText("The circuit", 44, 70); g.fillStyle = "#4a4f55"; g.fillRect(330, 470, 400, 34); g.setLineDash([18, 12]); g.beginPath(); g.moveTo(350, 487); g.lineTo(850, 487); g.quadraticCurveTo(950, 487, 950, 390); g.lineTo(950, 290); g.quadraticCurveTo(950, 190, 850, 190); g.lineTo(190, 190); g.quadraticCurveTo(90, 190, 90, 290); g.lineTo(90, 390); g.quadraticCurveTo(90, 487, 190, 487); g.lineTo(330, 487); g.stroke(); g.setLineDash([]); g.font = "600 32px " + ENF; g.fillStyle = "#b3402e"; g.fillText("105 km/h: lift off", 520, 560); g.fillText("200 m", 470, 170); g.fillText("throttle back", 130, 245); g.fillText("nose down first!", 620, 320); g.fillStyle = "#2a4f8a"; g.fillText("look out, look out, look out", 300, 390); }, .1);
    const chart = pic("chart", 768, 768, (g, w, h) => { g.fillStyle = "#cfe0e8"; g.fillRect(0, 0, w, h); const im = g.getImageData(0, 0, w, h), k = Math.max(WORLD_X, WORLD_Z) / w; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const X = x * k, Z = y * k; if (X >= WORLD_X || Z >= WORLD_Z) continue; const e = world.sampleHeight(X, Z); if (e < .3) continue; const i = (y * w + x) * 4, c = e < 40 ? [226, 229, 200] : e < 160 ? [236, 224, 176] : e < 400 ? [226, 200, 142] : [206, 168, 118]; im.data[i] = c[0]; im.data[i + 1] = c[1]; im.data[i + 2] = c[2]; } g.putImageData(im, 0, 0); g.textAlign = "center"; world.airports.forEach(a => { const x = a.cx / k, y = a.cz / k; g.strokeStyle = "#8a2a78"; g.lineWidth = 3; g.beginPath(); g.arc(x, y, 34, 0, 7); g.stroke(); g.save(); g.translate(x, y); g.rotate(-a.yaw * PI / 180); g.fillStyle = "#8a2a78"; g.fillRect(-14, -3, 28, 6); g.restore(); g.font = "700 20px " + ENF; g.fillText(a.code, x, y - 42); }); }, .1);
    for (const [m, w, h, z, y] of [[board, 3.2, 2.0, z1 - 12.2, 1.9], [chart, 2.2, 2.2, z1 - 8, 2.35]]) { B.box(grey, .05, h + .12, w + .12, wx - .06, y, z); B.put(m, new T.PlaneGeometry(w, h), wx - .02, y, z, 0, PI / 2); }
    for (let i = 0; i < 4; i++) { const z = z1 - .25, x = cx - .2 + i * .95; B.box(walnut, .74, .56, .05, x, 2.2 + (i % 2) * .05, z); B.put(pic("cert" + i, 256, 192, (g, w, h) => { g.fillStyle = "#f4ecd8"; g.fillRect(0, 0, w, h); g.strokeStyle = "#b08a3c"; g.lineWidth = 6; g.strokeRect(12, 12, w - 24, h - 24); g.fillStyle = "#2b2620"; g.textAlign = "center"; g.font = "700 24px " + JPF; g.fillText(["操縦士免許証", "教育証明書", "整備士免許", "感謝状"][i], w / 2, 62); g.fillStyle = "rgba(43,38,32,.45)"; for (let k = 0; k < 4; k++) g.fillRect(50, 88 + k * 16, 156 - (k === 3 ? 60 : 0), 4); g.fillStyle = "#b3261e"; g.fillRect(180, 138, 28, 28); }, .06), new T.PlaneGeometry(.64, .46), x, 2.2 + (i % 2) * .05, z - .03, 0, PI); }
    // the workshop side: a bench, a red tool chest, an engine on a stand, drums, tyres, a ladder, extinguishers
    const ex = W / 2 - .9; B.box(wood, .8, .07, 5, ex, .98, z1 - 5); for (const b of [-2.3, 0, 2.3]) for (const a of [-.32, .32]) B.box(steel, .07, .9, .07, ex + a, .52, z1 - 5 + b); B.box(steel, .7, .04, 4.8, ex, .35, z1 - 5); B.box(grey, .04, 1.3, 5, ex + .36, 1.75, z1 - 5); for (let i = 0; i < 20; i++) { const h = rnd(i, 3, 9207); B.box(i % 4 ? M("metal", "#c3c8cd") : M("plastic", cols[i % 5]), .03, .16 + h * .28, .03 + (i % 3) * .015, ex + .32, 1.95 - h * .2 - (i % 2) * .35, z1 - 7.2 + i * .23); } B.put(grey, new T.CylinderGeometry(.07, .09, .2, 14), ex - .1, 1.12, z1 - 3.4); B.box(M("metal", "#4a6a50"), .22, .14, .12, ex - .1, 1.24, z1 - 3.4);
    const red = M("paint", "#b5271d"); B.box(red, .6, 1.0, 1.1, ex + .05, .68, z1 - 9); for (let i = 0; i < 5; i++) { B.box(M("paint", "#8f1d15"), .02, .16, 1.02, ex - .26, .3 + i * .19, z1 - 9); B.box(grey, .03, .02, .8, ex - .285, .34 + i * .19, z1 - 9); } for (const a of [-.2, .2]) for (const b of [-.45, .45]) B.put(black, new T.CylinderGeometry(.06, .06, .05, 12), ex + .05 + a, .15, z1 - 9 + b, PI / 2);
    const gx = ex - 2.6, gz = z1 - 3; for (const s of [-1, 1]) { tube(B, amber, [gx + s * .5, .15, gz - .6], [gx + s * .15, .95, gz], .03); tube(B, amber, [gx + s * .5, .15, gz + .6], [gx + s * .15, .95, gz], .03); for (let i = 0; i < 2; i++) { B.box(M("metal", "#8a9097"), .28, .24, .26, gx + s * .36, 1.1, gz - .2 + i * .42); for (let k = 0; k < 6; k++) B.box(grey, .02, .28, .3, gx + s * (.24 + k * .045), 1.1, gz - .2 + i * .42); tube(B, dark, [gx + s * .36, .98, gz - .2 + i * .42], [gx + s * .2, .8, gz + .5], .025); } } B.box(M("metal", "#5d646b"), .36, .34, .95, gx, 1.1, gz); B.put(grey, new T.CylinderGeometry(.15, .15, .08, 20), gx, 1.12, gz - .52, PI / 2); B.put(black, new T.CylinderGeometry(.13, .13, .14, 18), gx, 1.38, gz + .3);
    for (let i = 0; i < 4; i++) { const x = ex + .1 - (i % 2) * .7, z = z1 - 11 - ((i / 2) | 0) * .7, m = M("paint", ["#1f5d8c", "#b5271d", "#e0902a", "#1f5d8c"][i]); B.put(m, new T.CylinderGeometry(.29, .29, .88, 22), x, .54, z); for (const y of [.14, .4, .7, .97]) B.put(m, new T.TorusGeometry(.292, .014, 6, 24), x, y, z, PI / 2); } for (let i = 0; i < 4; i++) B.put(black, new T.TorusGeometry(.2, .085, 10, 24), ex - .1, .2 + i * .16, z1 - 13, PI / 2);
    for (const s of [-1, 1]) { const x = ex - 4.6 + s * .26; tube(B, grey, [x, .1, z1 - .9], [x, 3.4, z1 - .2], .03); } for (let i = 0; i < 10; i++) { const t = (i + .5) / 10; tube(B, grey, [ex - 4.86, .1 + t * 3.3, z1 - .9 + t * .7], [ex - 4.34, .1 + t * 3.3, z1 - .9 + t * .7], .016); } for (const s of [-1, 1]) { B.put(red, new T.CylinderGeometry(.09, .09, .5, 16), s * (W / 2 - .5), .9, -D / 2 + 3); B.put(black, new T.CylinderGeometry(.03, .05, .1, 12), s * (W / 2 - .5), 1.2, -D / 2 + 3); }
    // bay lights, and lines on the floor
    const bay = glow("bay", "#fff1d6", .8, 2.2); S.lamps = S.lamps || {}; const lamps = S.lamps[key] = []; for (let i = 0; i < Math.round(W / 11); i++) for (let j = 0; j < 3; j++) { const x = x0 + (i + .5) * W / Math.round(W / 11), z = -D / 2 + (j + .5) * D / 3; tube(B, dark, [x, EV, z], [x, arcY(x) - .1, z], .015); B.put(dark, new T.CylinderGeometry(.14, .42, .34, 20, 1, false), x, EV - .1, z); B.put(bay, new T.CylinderGeometry(.38, .38, .03, 20), x, EV - .28, z); lamps.push([x, EV - .5, z]); } lamps.push([DX, 2.9, z1 + 1.6]); B.put(bay, new T.CylinderGeometry(.14, .14, .03, 16), DX, 3.1, z1 + .9);
    const yl = paintMat("#e6b52e"); for (const s of [-1, 1]) B.put(yl, quad(.12, D - 3), x0 + 12.4 + (s < 0 ? 0 : W - 15.6), .108, -1.5); B.put(yl, quad(.18, D * .5), 3.5, .108, -D * .25);
    B.done(root); return (made[key] = root);
  }
  // what stands at the school that is not steel: the aircraft on show, and the people
  const LOOKS = { big: { W: 56, D: 40, dz: 4 }, small: { W: 34, D: 28, dz: 0 } };
  function build(ap, G) {
    const big = !!ap.big, K = LOOKS[big ? "big" : "small"], at = ap.schoolSite || (big ? { x: 900, z: 215 } : { x: 190, z: 205 }), cx = at.x, cz = at.z + K.dz, W = K.W, D = K.D, g = new T.Group(), B = builder();
    const wp = (x, z) => fromRectLocal(cx + x, cz + z, ap.cx, ap.cz, ap.yaw), solid = (x, z, w, d, h) => { const p = wp(x, z); solids.push({ c: [p[0], p[1]], size: [w, d], yaw: ap.yaw, y: ap.y, h: h || 7, school: true }); };
    g.position.set(cx, 0, cz); g.name = "flightschool"; g.add(hangar(W, D).clone());
    // the apron out to the taxiway, with a lead-in line, and the way in from the road
    const tz = (big ? 120 + 12 : 110 + 7) - cz, az = (tz - D / 2) / 2; B.put(flatMat(), quad(W + 4, -D / 2 - tz), 0, .088, az); B.put(paintMat("#e6b52e"), quad(.25, -D / 2 - tz + 14), 3.5, .1, az - 7);
    const lay = (w, d, x, z) => B.put(flatMat(), quad(w, d), x - cx, .074, z - cz);
    if (!big) { const lz = 285; lay(cx + 17, 10, (cx + 17) / 2 - 5 + 5, lz - 7); lay(12, 30, 0, 288); lay(W, lz - 3 - (cz + D / 2), cx, (lz - 3 + cz + D / 2) / 2); for (let i = 0; i < 9; i++) B.put(paintMat("#eeeae0"), quad(.12, 5), cx - 15 + i * 2.8 + 5 - cx, .09, 262 - cz); }
    else if (!ap.cargo) { lay(12, 420 - (cz + D / 2), cx, (420 + cz + D / 2) / 2); lay(cx + 6 - 740, 12, (cx + 6 + 740) / 2, 416); }
    if (big) for (const s of [-1, 1]) { const w = 6.4; for (let i = 0; i < 4; i++) B.box(ShopAAA.mat("metal", "#8d949b"), .07, 2.5, .07, s * (W / 2 + .2 + i * w / 3), 1.3, D / 2); for (let i = 0; i < 22; i++) B.box(ShopAAA.mat("metal", "#a4abb2"), .02, 2.2, .02, s * (W / 2 + .2 + i * w / 21), 1.25, D / 2); for (const y of [.3, 2.3]) B.box(ShopAAA.mat("metal", "#8d949b"), w, .05, .05, s * (W / 2 + w / 2), y, D / 2); solid(s * (W / 2 + w / 2), D / 2, w, .3, 2.5); }
    B.done(g); G.add(g);
    // walls, doors, desk, bench: what you cannot walk through
    const DX = -W / 2 + 4.4; for (const s of [-1, 1]) { solid(s * W / 2, 0, .4, D); solid(s * (W / 2 - W * .07), -D / 2 - .3, W * .14, .8); } solid((-W / 2 + DX - 1.7) / 2, D / 2, DX - 1.7 + W / 2, .4); solid((DX + 1.7 + W / 2) / 2, D / 2, W / 2 - DX - 1.7, .4);
    solid(-W / 2 + 8.2, D / 2 - 4.2, .8, 4.5, 1.1); solid(-W / 2 + 11.4, D / 2 - 4.2, .5, 5, 2.5); solid(-W / 2 + .9, D / 2 - 8, 1.0, 3.2, 1); solid(W / 2 - .9, D / 2 - 7.5, .9, 10.5, 1.4); solid(W / 2 - 3.5, D / 2 - 3, 1.1, 1.3, 1.4);
    // where his feet go: the hangar floor and the slabs round it
    try { const pave = (x, z, w, d, y, k) => { const c = [[-1, -1], [-1, 1], [1, 1], [1, -1]].map(q => { const p = wp(x + q[0] * w / 2, z + q[1] * d / 2); return [p[0], ap.y + y, p[1]]; }); world.paveAdd(new Float32Array([].concat(c[0], c[1], c[2], c[0], c[2], c[3])), k); }; pave(0, 0, W, D, .1, "walk"); pave(0, az, W + 4, -D / 2 - tz, .088, "road"); if (!big) pave(0, (282 + cz + D / 2) / 2 - cz, W, 282 - (cz + D / 2), .074, "road"); } catch (e) { fail("pave", e); }
    const site = { ap: ap, g: g, W: W, D: D, desk: wp(-W / 2 + 7.1, D / 2 - 4.2), deskYaw: ap.yaw * PI / 180 + PI / 2, door: wp(DX, D / 2 + 3.4), yaw: ap.yaw * PI / 180, centre: wp(0, 0), craft: [], folk: null, jets: ap.len >= 1900, key: W + "x" + D };
    const park = (m, x, z, turn) => { m.position.set(x, (m.userData.gearH || 1.4) + .02, z); m.rotation.y = PI / 2 + (turn || 0); g.add(m); const p = wp(x, z); site.craft.push({ x: p[0], z: p[1], r: m.userData.len / 2 + 1.5, jet: m.userData.jet }); solid(x, z, 1.3, m.userData.len * .8, 2); };
    park(S.trainer(), W / 2 - 10.5, -2, .12); if (big) park(S.trainer(), W / 2 - 24, 4, -.1);
    park(S.trainer(), -W / 2 + 9, -D / 2 - 11, 0); park(S.trainer(), W / 2 - 7, -D / 2 - 11, 0);
    if (site.jets) { const j = airplaneMesh(30, 27, 0x14284c, gfx.high); park(j, W / 2 - 6, -D / 2 - 38, 0); }
    S.lamps[site.key].forEach(l => { const p = wp(l[0], l[2]); (site.lamps || (site.lamps = [])).push([p[0], ap.y + l[1], p[1]]); });
    site.out = wp(3.5, -D / 2 - 24);                                                       // where a hired aircraft waits
    S.sites.push(site); return site;
  }
  const extras = window.airportExtras;
  // (the big airport puts up its own buildings, airport-grounds.js, and then calls this)
  S.raise = function (ap, G) { if (S.world !== world) { S.world = world; S.sites = []; } try { build(ap, G); } catch (e) { fail("building " + ap.name, e); } };
  window.airportExtras = function (ap, G) { const r = extras.apply(this, arguments); S.raise(ap, G); return r; };
  // the bays light the floor at night, through the same lamps as the shop windows (game/nextgen.js)
  if (window.ShopLife && ShopLife.lights) { const was = ShopLife.lights; ShopLife.lights = function (x, z, R, add) { was.apply(this, arguments); for (const s of S.sites) if (Math.hypot(s.centre[0] - x, s.centre[1] - z) < R + 50) for (const l of s.lamps || []) add(l[0], l[1], l[2], .9); }; }

  // ================================================================ the lessons ================================================================
  // One airfield's runway as the lesson sees it: s along it from the threshold in use, r to the right, h above the field.
  function frame(ap, dir) {
    const o = fromRectLocal(-dir * ap.len / 2, 0, ap.cx, ap.cz, ap.yaw), e = fromRectLocal(-dir * ap.len / 2 + dir, 0, ap.cx, ap.cz, ap.yaw), dx = e[0] - o[0], dz = e[1] - o[1];
    return { ap: ap, dir: dir, h: Math.atan2(dx, dz), at: (s, r, h) => new T.Vector3(o[0] + dx * s - dz * r, ap.y + h, o[1] + dz * s + dx * r), local: p => { const x = p.x - o[0], z = p.z - o[1]; return [x * dx + z * dz, -x * dz + z * dx, p.y - ap.y]; } };
  }
  const top = (x, z) => Math.max(world.surfaceY(x, z), chuteTop(x, z, 9000));
  // Which end, and which side of the field, leaves the most room over the hills. Rings that are still too low are lifted, except on the approach.
  function lay(ap, pts, o) {
    if (Array.isArray(pts[0][0])) return pts.map(p => lay(ap, p, o)).reduce((a, b) => b.low > a.low + 25 && a.low < 0 ? b : a);      // the first way that has room
    let best = null; const k = o.k || 1;
    for (const dir of [1, -1]) for (const side of pts.some(p => p[1]) ? [-1, 1] : [1]) {
      const F = frame(ap, dir), P = pts.map(p => F.at(p[0], p[1] * side, p[2])); let low = 1e9; const need = P.map(() => 0);
      for (let i = 0; i < P.length; i++) { const a = i ? P[i - 1] : F.at(o.from[0], (o.from[1] || 0) * side, o.from[2]), b = P[i], n = Math.max(2, Math.ceil(a.distanceTo(b) / 120)); for (let j = 1; j <= n; j++) { const t = j / n, x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t; if (x < 400 || z < 400 || x > WORLD_X - 400 || z > WORLD_Z - 400) low = Math.min(low, -400); const q = F.local({ x, z, y: 0 }); if (q[0] > -60 && q[0] < ap.len + 60 && Math.abs(q[1]) < 60) continue; const c = a.y + (b.y - a.y) * t - top(x, z); low = Math.min(low, c - (pts[i][3] ? 15 : 60)); if (!pts[i][3]) need[i] = Math.max(need[i], 60 - c); } }
      if (!best || low > best.low) best = { low, F, P, side, need };
    }
    best.P.forEach((p, i) => { p.y += Math.max(best.need[i], pts[i][3] ? 0 : best.need[i + 1] || 0, 0); });
    const R = 30 * (k > 1 ? 1.8 : 1), L = best.P;
    best.rings = L.map((p, i) => { const a = i ? L[i - 1] : best.F.at(o.from[0], (o.from[1] || 0) * best.side, o.from[2]), b = L[i + 1] || p, n = b.clone().sub(a); n.normalize(); return { p: p, n: n, R: R }; });
    return best;
  }
  const arc = (cs, cr, R, a0, a1, n, h0, h1) => { const o = []; for (let i = 1; i <= n; i++) { const t = i / n, a = (a0 + (a1 - a0) * t) * PI / 180; o.push([cs + Math.sin(a) * R, cr - Math.cos(a) * R, h0 + (h1 - h0) * t]); } return o; };
  const glide = (s, td) => (td - s) * .055;
  const circuit = (k, q) => { const td = 200, R = 560 * q, H = 200, e = 1900 * k; return [[1250 * k, 0, 70 * k], [e, 0, 125 * k]].concat(arc(e, R, R, 0, 180, 2, 125 * k, H), [[900 * k, 2 * R, H], [-250 * k, 2 * R, H]], arc(-1700 * k, R, R, 180, 360, 2, H, glide(-1700 * k, td)).map((p, i) => i ? [p[0], p[1], p[2], 1] : p), [[-950 * k, 0, glide(-950 * k, td), 1], [-420 * k, 0, glide(-420 * k, td), 1]]); };
  const kmh = v => Math.round(v * 3.6), V = () => flight.v, vs = () => flight.air ? Math.sin(flight.gamma) * flight.v : 0;
  const roll = jet => ({ t: "Open the throttle all the way", h: () => KEY.full() + ". Steer with " + (padOn() ? "LB and RB." : "Q and E."), say: jet ? "Arai: “Two engines, so give them time to spool up. Full power when you're ready.”" : "Arai: “Brakes off, full throttle, and keep us on the white line.”", ok: () => flight.thr > .92 });
  const lift = jet => ({ t: "Lift off at " + (jet ? 200 : 105) + " km/h", h: () => KEY.up() + ".", ok: L => { L.line(); return flight.air; } });
  const rings = (t, h, say) => ({ t, h, say, rings: true, ok: L => L.ri >= L.rings.length });
  const landing = jet => ({ t: "Land, and stop on the runway", h: () => "Throttle back, hold the nose just above level. " + KEY.brake() + ".", say: jet ? "Arai: “Hold the speed. Close the throttles over the threshold and let it settle.”" : "Arai: “Ease the power off. Fly it level just above the runway and let it sink on by itself.”", land: true, ok: L => L.down && !flight.air && flight.v < 3 });
  const LESSONS = [
    { id: "first", name: "First flight", yen: 0, about: "Take off, climb, and hold a height. The first one is free.", pts: () => [[1200, 0, 65], [1850, 0, 115], [2500, 0, 160], [3150, 0, 200]], from: [60, 0, 0],
      steps: [roll(), lift(), rings("Climb through the rings", () => "Keep the speed above 120 km/h. " + KEY.roll() + ".", "Arai: “Lovely. Now follow the rings, and don't rush the climb.”"), { t: "Level off and hold your height", h: () => KEY.down() + ", then leave it alone. Five seconds.", say: "Arai: “Nose down a touch. Trim it, and it will fly itself.”", ok: (L, dt) => { L.hold = Math.abs(vs()) < 1.3 && Math.abs(flight.roll) < .2 ? (L.hold || 0) + dt : 0; L.late(40, "Slow to settle at one height", 8); return L.hold > 5; } }], bye: "Arai: “You flew that. I only kept my hands warm.”" },
    { id: "turns", name: "Turns", yen: 15000, about: "A full circle to the left, then one to the right.", // (across the runway; or, where one side of it is the edge of the world, both circles on the other: round once, half round again, and the second beyond it)
      pts: () => { const a = [[750, 0, 300]].concat(arc(750, -620, 620, 180, -180, 6, 300, 300)); return [a.concat(arc(750, 620, 620, 0, 360, 6, 300, 330)), a.concat(arc(750, -620, 620, 180, 0, 3, 300, 315), arc(750, -1860, 620, 180, 540, 6, 315, 330))]; }, from: [0, 0, 300], air: 44, oneSide: 1,
      steps: [rings("Fly the figure of eight", () => KEY.roll() + ".", "Arai: “Look where you want to go, bank, then pull gently. The turn comes from the wing, not the rudder.”")], bye: "Arai: “Good. You looked before you turned. Most people don't.”" },
    { id: "stall", name: "Stall and recovery", yen: 15000, about: "Slow down until the wing gives up, then get it back.", pts: () => [[3000, 0, 800]], from: [0, 0, 800], air: 42, noRings: true,
      steps: [{ t: "Close the throttle", h: () => KEY.idle() + ".", say: "Arai: “Plenty of height. Take all the power off and we'll see what the wing thinks.”", ok: () => flight.thr < .08 },
        { t: "Hold the nose up until it stalls", h: () => "As it slows, " + KEY.hold().toLowerCase() + " and wait for the horn.", ok: (L, dt) => { L.stallT = flight.stall && V() < 29 ? (L.stallT || 0) + dt : 0; if (L.stallT > .7) { L.top = flight.pos.y; return true; } return false; } },
        { t: "Recover", h: () => (padOn() ? "Stick forward" : "Hold ↑") + " to lower the nose, then full throttle. Level out.", say: "Arai: “There it goes. Nose down first, then the power.”", ok: (L, dt) => { L.good = !flight.stall && V() > 33 && vs() > -1.5 && Math.abs(flight.roll) < .35 ? (L.good || 0) + dt : 0; if (L.good > 1.5) { const lost = L.top - flight.pos.y; L.cut(clampN((lost - 90) / 4, 0, 45), "Lost " + Math.round(lost) + " m getting it back"); return true; } return false; } }], bye: "Arai: “Now you know what it feels like, it can't surprise you.”" },
    { id: "land", name: "Landing", yen: 20000, about: "Down the glide path, flare, and stop on the runway.", pts: () => [-2300, -1600, -950, -420].map(s => [s, 0, glide(s, 200), 1]), from: [-3000, 0, glide(-3000, 200)], air: 36, thr: .42, path: -.055,
      steps: [rings("Follow the glide path", () => "Aim for 125 km/h. Nose for speed, throttle for height.", "Arai: “Runway ahead. Nose sets the speed, throttle sets the height.”"), landing()], bye: "Arai: “Any landing you can walk away from. That one we could do again.”" },
    { id: "solo", name: "Solo circuit and licence test", yen: 30000, about: "Up, round and down again with the right-hand seat empty. Pass and the licence is yours.", pts: () => [circuit(1, 1), circuit(.82, .82), circuit(.75, 1.25), circuit(.8, 1.6)], from: [60, 0, 0], solo: true,
      steps: [Object.assign(roll(), { say: "Arai: “I'm getting out. One circuit, one landing. You don't need me.”" }), lift(), rings("Fly the circuit", () => "Keep the speed above 120 km/h in the turns."), Object.assign(landing(), { say: "" })], bye: "Arai: “Congratulations, pilot. Your licence. Keep it dry.”", grant: "lic" },
    { id: "jet1", name: "Jet: take-off and climb", yen: 120000, jet: true, about: "Twice the speed, and everything happens further ahead.", pts: () => [[2700, 0, 120], [4300, 0, 260]].concat(arc(4300, 1500, 1500, 0, 90, 2, 260, 420)), from: [60, 0, 0],
      steps: [roll(true), lift(true), rings("Climb out and turn through the rings", () => KEY.roll() + ".", "Arai: “Gear's up. Think two rings ahead, not one.”")], bye: "Arai: “Smooth. Passengers would have kept their coffee.”" },
    { id: "jet2", name: "Jet: landing and rating", yen: 120000, jet: true, about: "A long approach at 230 km/h. Pass and you are rated on the jet.", pts: () => [-3000, -2300, -1600, -850].map(s => [s, 0, glide(s, 300), 1]), from: [-3900, 0, glide(-3900, 300)], air: 66, thr: .4, path: -.055,
      steps: [rings("Follow the glide path", () => "Aim for 230 km/h. Small corrections.", "Arai: “Long and steady. If it looks wrong at the last ring, it is wrong.”"), landing(true)], bye: "Arai: “You're rated. Mind the fuel bill.”", grant: "jet" }
  ];
  S.lessons = LESSONS;
  const by = id => LESSONS.find(l => l.id === id), open = (i) => { const l = LESSONS[i]; if (l.jet && !st.lic) return false; return !i || (st.done[LESSONS[i - 1].id] || 0) >= 50 || l.id === "jet1" && st.lic; };
  const grade = p => p >= 90 ? "Distinction" : p >= 72 ? "Merit" : p >= 50 ? "Pass" : "Not yet";

  // ---- the card, the marker ------------------------------------------------------------------------------------------------------------------
  const card = document.createElement("div"); card.id = "flessons"; UIKIT.slot(card);
  const mark = document.createElement("div"); mark.id = "flmark"; mark.innerHTML = "<svg viewBox='0 0 24 24' width='26' height='26'><path d='M12 3 20 19 12 15.200 4 19z' fill='#ffc24a' stroke='rgba(20,22,26,.55)' stroke-width='1.200' stroke-linejoin='round'/></svg><b></b>"; document.body.appendChild(mark);
  document.head.appendChild(Object.assign(document.createElement("style"), { textContent: "html:root body #tray .slot > #flessons { display: none; background: var(--k-card); border-radius: var(--k-r); padding: 12px 16px 13px; color: var(--k-text); font: 400 14px/1.4 var(--ui); box-shadow: var(--k-form); } html:root body #tray .slot > #flessons.on { display: block; } #flessons .l1 { color: var(--k-job); font-size: 13px; } #flessons .l2 { font: 700 15px/1.35 var(--ui); margin: 3px 0 2px; } #flessons .l3 { color: var(--k-dim); font-size: 13px; } #flessons .l4 { display: flex; gap: 5px; margin-top: 9px; } #flessons .l4 i { height: 5px; flex: 1; border-radius: 3px; background: var(--k-raise2); } #flessons .l4 i.y { background: var(--k-ok); } #flessons .l4 i.n { background: var(--k-red); } #flessons .l4 i.c { background: var(--k-job); } #flmark { position: fixed; left: 0; top: 0; z-index: 20; display: none; pointer-events: none; text-align: center; font: 700 14px/1 var(--ui); color: #fff; text-shadow: 0 1px 4px rgba(0,0,0,.7); } #flmark b { display: block; margin-top: 4px; font-variant-numeric: tabular-nums; } html:root body.flying #notice, html:root body.flying #cutsub { bottom: min(268px, 46vh); } body.paused #flmark, body.titleup #flmark { display: none !important; }" }));
  let cardWas = "";
  function drawCard(L) {
    let h = ""; if (L) { const s = L.def.steps[L.si]; h = "<div class='l1'>Lesson: " + L.def.name + "</div><div class='l2'>" + s.t + "</div><div class='l3'>" + s.h() + "</div><div class='l4'>" + (s.rings ? L.rings.map((r, i) => "<i class='" + (r.hit ? "y" : r.miss ? "n" : i === L.ri ? "c" : "") + "'></i>").join("") : L.def.steps.map((q, i) => "<i class='" + (i < L.si ? "y" : i === L.si ? "c" : "") + "'></i>").join("")) + "</div>"; }
    if (h !== cardWas) { cardWas = h; card.innerHTML = h; card.classList.toggle("on", !!h); }
  }
  const pv = new T.Vector3();
  function drawMark(L) {
    const r = L && !L.over && L.ring(), to = r ? r.p : L && !L.over && (L.def.steps[L.si] || {}).land && flight.air ? L.F.at(200, 0, 0) : null; if (!to) { mark.style.display = "none"; return; }
    pv.copy(to).applyMatrix4(camera.matrixWorldInverse); const behind = pv.z > 0; pv.copy(to).project(camera); let x = pv.x, y = pv.y; if (behind) { x = -x; y = -y; } const off = behind || Math.abs(x) > .86 || Math.abs(y) > .8, w = innerWidth, h = innerHeight; let a = 0; if (off) { a = Math.atan2(x * w, y * h); const k = Math.min(.86 / Math.max(1e-3, Math.abs(Math.sin(a))), .74 / Math.max(1e-3, Math.abs(Math.cos(a)))); x = Math.sin(a) * k; y = Math.cos(a) * k; } else { a = PI; y += Math.min(.5, (r ? r.R : 20) / Math.max(40, flight.pos.distanceTo(to)) * 1.9) + .07; }
    const d = flight.pos.distanceTo(to); mark.style.display = "block"; mark.style.transform = "translate(" + ((x * .5 + .5) * w - 22).toFixed(0) + "px," + ((.5 - y * .5) * h - 22).toFixed(0) + "px)"; mark.style.width = "44px"; mark.firstChild.style.transform = "rotate(" + (a * 180 / PI).toFixed(0) + "deg)"; mark.lastChild.textContent = d > 995 ? (d / 1000).toFixed(1) + " km" : Math.round(d / 10) * 10 + " m";
  }

  // ---- rings in the sky --------------------------------------------------------------------------------------------------------------------------
  const ringG = new T.TorusGeometry(1, .035, 12, 72);
  const ringM = (k, hex, e) => own(k, () => { const m = ShopAAA.mat("plastic", hex).clone(); m.emissive = new T.Color(hex).convertSRGBToLinear(); m.emissiveIntensity = e; m.fog = false; m.userData.glow = true; return m; });
  function hoops(L) { L.g = new T.Group(); L.rings.forEach(r => { const m = new T.Mesh(ringG, ringM("rn", "#f2ead8", .35)); m.position.copy(r.p); m.scale.setScalar(r.R); m.lookAt(r.p.clone().add(r.n)); m.castShadow = false; r.m = m; L.g.add(m); }); scene.add(L.g); paintHoops(L); }
  function paintHoops(L) { L.rings.forEach((r, i) => { r.m.visible = i >= L.ri && i < L.ri + 4; r.m.material = i === L.ri ? ringM("rc", "#ffae2e", .9) : ringM("rn", "#f2ead8", .35); }); }

  // ---- starting, flying, finishing ------------------------------------------------------------------------------------------------------------------
  const veil = f => { const e = document.getElementById("fade"); if (e) e.style.opacity = "1"; S.busy = true; setTimeout(() => { try { f(); } catch (x) { fail("scene change", x); } setTimeout(() => { if (e) e.style.opacity = "0"; S.busy = false; }, 260); }, 220); };
  function put(en, pos, h, air, o) {
    const f = flight; en.mesh.position.copy(pos); en.h = h; scene.add(en.mesh); flightEnter(en); f.pos.copy(pos); f.h = h; f.air = !!air; f.v = air || 0; f.thr = f.eng = o && o.thr !== undefined ? o.thr : air ? .62 : 0; f.gamma = f.pitch = o && o.path || 0; if (air) f.pitch += .04; f.roll = 0; f.slip = 0; f.stall = false; f.dropDir = 0; f.bounced = false; f.strikeT = 0; f.hurt = 0;
    camPos.set(pos.x - Math.sin(h) * 30, pos.y + 8, pos.z - Math.cos(h) * 30); camera.position.copy(camPos); f.look0 = { yaw, pitch }; if (typeof DETAIL === "object") DETAIL.rush = 40;
  }
  const entry = (jet, ap) => jet ? { mesh: airplaneMesh(30, 27, 0x14284c, gfx.high), len: 30, span: 27, tail: 0x14284c, ap: ap, school: true } : { mesh: S.trainer(), len: 8, span: 11, tail: 0x123a63, ap: ap, P: TRAINER, school: true };
  S.start = function (id, ap, now) {
    const def = by(id), site = S.sites.find(s => s.ap === (ap || (here() || {}).ap)) || nearest(); if (!def || !site || S.L) return false; ap = site.ap;
    const go = () => {
      const k = def.jet ? 2 : 1, plan = lay(ap, def.pts(), { from: def.from, k: k }), F = plan.F, L = S.L = { def, site, ap, F, rings: def.noRings ? [] : plan.rings, ri: 0, si: 0, pts: 100, notes: [], t: 0, over: false, clear: plan.low, ring: () => { const s = def.steps[L.si]; return s && s.rings ? L.rings[L.ri] : null; },
        cut(n, why) { n = Math.round(n); if (n <= 0) return; L.pts = Math.max(0, L.pts - n); L.notes.push([why, n]); }, late(s, why, n) { if (L.stepT > s && !L["late" + L.si]) { L["late" + L.si] = 1; L.cut(n, why); } }, line() { L.off = Math.max(L.off || 0, Math.abs(F.local(flight.pos)[1])); } };
      if (ap.flight && ap.flight.mesh) { ap.flight.state = "idle"; ap.flight.mesh.visible = false; }
      hoops(L); const en = entry(def.jet, ap), s = def.from, p = F.at(s[0], (s[1] || 0) * plan.side, s[2]); if (def.air) { const lift = L.rings.length && !def.path ? L.rings[0].p.y - p.y : Math.max(0, 350 - (p.y - top(p.x, p.z))); if (!def.path) p.y += Math.max(0, lift); } else p.y = world.surfaceY(p.x, p.z) + en.mesh.userData.gearH;
      put(en, p, F.h, def.air, { thr: def.thr, path: def.path }); enterStep(L); drawCard(L);
    };
    if (now) go(); else veil(go); return true;
  };
  function enterStep(L) { L.stepT = 0; const s = L.def.steps[L.si]; if (s && s.say) say(s.say, clampN(s.say.length * .065, 3, 7)); paintHoops(L); }
  function clearFlight() { const f = flight, m = f.mesh; f.active = false; if (f.hud) { f.hud.style.display = "none"; } flightQuality(false); if (m) { m.scale.setScalar(1); scene.remove(m); } cockpitOff(); engineOff(); }
  function backToDesk(site) { player.obj.visible = true; player.mode = "walk"; placeSeiko(new T.Vector3(site.desk[0], 0, site.desk[1])); player.yaw = player.targetYaw = site.deskYaw; yaw = player.yaw + PI; pitch = -.12; camPos.set(site.desk[0] - Math.sin(player.yaw) * 4, player.pos.y + 2, site.desk[1] - Math.cos(player.yaw) * 4); camera.position.copy(camPos); }
  function drop(L) { if (L.g) scene.remove(L.g); S.L = null; drawCard(null); drawMark(null); clearFlight(); }
  S.finish = function (why) {                                                                // why: it went wrong and Arai took over
    const L = S.L; if (!L || L.over) return; L.over = true; L.why = why || "";
    if (!why && L.off > 9) L.cut(Math.min(15, (L.off - 7) * 1.2), "Wandered " + Math.round(L.off) + " m off the centre line");
    const missed = L.rings.filter(r => r.miss).length; if (missed) L.cut(missed * Math.max(6, 60 / L.rings.length), missed + (missed > 1 ? " rings missed" : " ring missed"));
    const p = why ? 0 : L.pts, pass = p >= 50; L.score = p; S.last = { id: L.def.id, ap: L.ap.code, score: p, why: L.why, notes: L.notes.slice(), t: Math.round(L.t) };
    veil(() => { const d = L.def, first = !(st.done[d.id] >= 50), got = pass && d.grant && !st[d.grant]; drop(L); backToDesk(L.site); st.mins += L.t / 60; if (pass) { st.done[d.id] = Math.max(st.done[d.id] || 0, p); if (d.land || d.steps.some(s => s.land)) st.landings++; if (got) st[d.grant] = true; } try { saveGame("", true); } catch (e) { /* later */ }
      sheet2(L, p, pass, got, first); });
  };
  function sheet2(L, p, pass, got) {
    const d = L.def, i = LESSONS.indexOf(d), nx = LESSONS[i + 1], opts = [];
    if (pass && nx && open(i + 1) && (!nx.jet || L.site.jets)) opts.push({ label: "Next lesson: " + nx.name, note: nx.yen ? yenText(nx.yen) : "Free", dim: purse.yen < nx.yen, fn: () => book(nx, L.site) });
    opts.push({ label: pass ? "Fly it again" : "Try again", note: pass ? (d.yen ? yenText(d.yen) : "Free") : "No charge", dim: pass && purse.yen < d.yen, fn: () => pass ? book(d, L.site) : S.start(d.id, L.ap) }, { label: "Done for today", fn: () => {} });
    const notes = L.notes.map(n => n[0] + " <span style='opacity:.6'>−" + n[1] + "</span>").join("<br>");
    career.menu({ head: d.name + ": " + (pass ? grade(p).toLowerCase() : "not yet"), tag: pass ? p + " of 100" : "", body: (pass ? d.bye.replace(/^Arai: /, "<b>Arai:</b> ") + (got ? "<br><br>" + (d.grant === "lic" ? "You hold a <b>private pilot's licence</b>. Any Sorano school will hire you an aircraft." : "You are <b>rated on the jet</b>. Schools with a long runway will hire you one.") : "") : L.why ? L.why : "Fifty points are needed to pass.") + (notes ? "<br><br>" + notes : pass ? "<br><br>Nothing to correct." : ""), cancel() {}, opts: opts });
    if (got) { UIKIT.toast({ app: "Flight", title: d.grant === "lic" ? "Private pilot's licence" : "Jet rating", body: "Issued by Sorano Flying School", secs: 8 }); try { standing.honor.apply(2, { id: "story_good", label: "Earned a pilot's licence" }); } catch (e) { /* no honour here */ } } else if (pass) say(d.bye, 4);
  }
  function lessonTick(L, dt, was) {
    const f = flight; L.t += dt; L.stepT += dt; const r = L.ring();
    if (r) { // through the hoop, or past it
      const a = (was.x - r.p.x) * r.n.x + (was.y - r.p.y) * r.n.y + (was.z - r.p.z) * r.n.z, b = (f.pos.x - r.p.x) * r.n.x + (f.pos.y - r.p.y) * r.n.y + (f.pos.z - r.p.z) * r.n.z;
      if (a < 0 && b >= 0) { const d = f.pos.distanceTo(r.p); if (d < r.R * 1.06) { r.hit = true; L.ri++; chime(1); paintHoops(L); } else if (d < r.R * 14) { r.miss = true; L.ri++; chime(0); paintHoops(L); if (L.rings.filter(q => q.miss).length === 1) say("Arai: “Missed it. Never mind, go for the next one.”", 3); } }
      else if (b > 0 && f.pos.distanceTo(r.p) > 1500 * (L.def.jet ? 2 : 1) && !r.warned) { r.warned = true; say("Arai: “The ring is behind us. Turn round and follow the arrow.”", 4); }
    }
    // the wheels: where they first touched, how hard, and whether that was the runway
    if (L.wasAir && !f.air) { const q = L.F.local(f.pos), s = L.def.steps[L.si], on = Math.abs(q[1]) < L.ap.wid / 2 + 3 && q[0] > -30 && q[0] < L.ap.len;
      if (s.land && !L.down) { L.down = true; if (!on) return S.finish("That was the grass, not the runway. Line up earlier and keep it straight all the way down."); L.cut((L.sink - 1.1) * 10, "Touched down hard, " + L.sink.toFixed(1) + " m/s"); L.cut(Math.abs(q[1]) * .9 - 2, Math.round(Math.abs(q[1])) + " m off the centre line"); if (q[0] > L.ap.len * .55) L.cut(12, "Landed long"); }
      else if (!s.land && L.t > 4 && !L.touch) { L.touch = 1; L.cut(15, "Touched the ground again"); } }
    if (f.bounced && !L.bounce) { L.bounce = 1; L.cut(8, "Bounced"); }
    if (L.down && !f.air) { const q = L.F.local(f.pos); if (q[0] > L.ap.len + 40 || q[0] < -60 || Math.abs(q[1]) > L.ap.wid / 2 + 14) return S.finish("Off the end of the landing. Brake sooner, and steer gently while it is fast."); }
    if (L.t > 900) return S.finish("The fuel is low and the next student is waiting. We'll pick it up another day.");
    L.wasAir = f.air; L.sink = -vs();
    const s = L.def.steps[L.si]; if (s.ok(L, dt)) { L.si++; if (L.si >= L.def.steps.length) return S.finish(); chime(1); enterStep(L); }
  }

  // ---- around the game's own flying ------------------------------------------------------------------------------------------------------------------
  const fly = window.updateFlight, p0 = new T.Vector3();
  window.updateFlight = function (dt) {
    const f = flight, L = S.L; if (S.busy && (L && L.over)) return; if (L && L.over) return;
    if (f.mesh && f.mesh.scale.x !== 1) f.mesh.scale.setScalar(1);
    p0.copy(f.pos); const wasAir = f.air; fly.apply(this, arguments); if (!f.active) { cockpitOff(); engineOff(); return; }
    try { const d = Math.min(dt, .05); if (f.mesh.userData.disc) { const k = f.eng || 0, D = f.mesh.userData.disc; D.visible = true; D.material.opacity = .05 + k * .09; f.mesh.userData.prop.visible = k < .45 || f.cam !== 1 && k < .97; }
      if (S.L) lessonTick(S.L, d, p0); else if (S.hire) { S.hire.t += d; S.hire.km += p0.distanceTo(f.pos) / 1000; if (wasAir && !f.air) { S.hire.landings++; st.landings++; } } view(f, d); engine(f); } catch (e) { fail("in flight", e); }
    drawCard(S.L && !S.L.over ? S.L : null);
  };
  let cockOn = false, navN = 0;
  function view(f) {
    const on = f.cam === 1 && f.mesh.userData.trainer;
    if (!on) { cockpitOff(); return; }
    const m = f.mesh, c = cockpit(); if (c.parent !== m) m.add(c); if (!cockOn) { cockOn = true; c.visible = true; f.hud.style.visibility = "hidden"; m.traverse(o => { if (o.isMesh && o.castShadow) { o.castShadow = false; o.userData.cs = 1; } }); }
    // The camera cannot see nearer than two metres. Drawn five times as large about the pilot's eye, the cockpit looks the same and is all in view.
    m.visible = true; m.updateMatrixWorld(true); pv.set(EYE[0], EYE[1], EYE[2]).applyMatrix4(m.matrixWorld); const ly = Math.atan2(Math.sin(yaw - f.look0.yaw), Math.cos(yaw - f.look0.yaw)), lp = clampN(pitch - f.look0.pitch, -1.2, 1); camPos.copy(pv); camera.position.copy(pv); camera.quaternion.copy(m.quaternion); camera.rotateY(-PI / 2); camera.rotateY(ly); camera.rotateX(lp - .07);
    m.position.sub(pv).multiplyScalar(NEAR).add(pv); m.scale.setScalar(NEAR); pfdT.needsUpdate = true; if (++navN % 4 === 1) { navDraw(); navT.needsUpdate = true; }
  }
  function cockpitOff() { if (!cockOn) return; cockOn = false; const m = cock.parent; cock.visible = false; if (flight.hud) flight.hud.style.visibility = ""; if (m) { m.scale.setScalar(1); if (flight.active && flight.mesh === m) m.position.copy(flight.pos); m.remove(cock); m.traverse(o => { if (o.userData.cs) { o.castShadow = true; delete o.userData.cs; } }); } }
  const crash = window.flightCrash;
  window.flightCrash = function (why) {
    if (S.L) return S.finish(/sea/.test(why) ? "Arai took the controls just above the water. Watch your height, always." : /building/.test(why) ? "Arai took the controls and pulled up over the roof. Look outside, not at the dials." : "Arai took the controls. Too low, too fast or too steep: pick one and fix it.");
    cockpitOff(); engineOff(); if (flight.mesh) flight.mesh.scale.setScalar(1); const r = crash.apply(this, arguments); if (S.hire) bill("The school's aircraft is a write-off. The insurance excess is " + yenText(PRICE.excess) + ".", PRICE.excess); return r;
  };
  function bill(text, yen) { const p = Math.min(purse.yen, yen); purse.yen -= p; notify("Flight", "Sorano Flying School", text, 8); S.hire = null; }
  const bail = window.bailOut;
  window.bailOut = function () { if (S.L) return; cockpitOff(); engineOff(); const h = S.hire && flight.active && flight.air, r = bail.apply(this, arguments); if (h && !flight.active) bill("You left our aircraft in mid-air. The insurance excess is " + yenText(PRICE.excess) + ".", PRICE.excess); return r; };
  const onField = (x, z) => (world.airports || []).find(a => { const l = toRectLocal(x, z, a.cx, a.cz, a.yaw); return Math.abs(l[0]) < a.sx / 2 && l[1] > -90 && l[1] < a.sz; });
  const leave = window.flightLeave;
  window.flightLeave = function () {
    cockpitOff(); engineOff(); const r = leave.apply(this, arguments), H = S.hire, en = flight.parked[flight.parked.length - 1];
    if (H && en && en.school) { H.en = en; const a = onField(en.mesh.position.x, en.mesh.position.z); if (a && H.t > 20) { flight.parked.splice(flight.parked.indexOf(en), 1); S.hire = null; st.mins += H.t / 60; (S.left || (S.left = [])).push(en.mesh); notify("Flight", "Aircraft returned", a.name + ". " + Math.max(1, Math.round(H.t / 60)) + " min, " + H.km.toFixed(0) + " km, " + H.landings + (H.landings === 1 ? " landing." : " landings."), 7); } } return r;
  };
  const abort = window.flightAbort;
  window.flightAbort = function () { cockpitOff(); engineOff(); if (S.L) { const L = S.L; drop(L); if (player.obj) player.obj.visible = true; return; } return abort.apply(this, arguments); };

  // ---- sound: a flat-four, or a pair of fans; the stall horn; the chime of a ring --------------------------------------------------------------------
  let snd = null;
  function engine(f) {
    const c = typeof sound === "object" && sound.ctx; if (!c || !sound.master) return; const jet = !!f.mesh.userData.jet, t = c.currentTime;
    if (!snd) { const o1 = c.createOscillator(), o2 = c.createOscillator(), horn = c.createOscillator(), lp = c.createBiquadFilter(), out = c.createGain(), og = c.createGain(), hg = c.createGain(), ng = c.createGain(), nf = c.createBiquadFilter(), ns = c.createBufferSource(), b = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), a = b.getChannelData(0); for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1; ns.buffer = b; ns.loop = true; o1.type = "sawtooth"; o2.type = "square"; horn.type = "square"; horn.frequency.value = 410; lp.type = "lowpass"; nf.type = "bandpass"; nf.Q.value = .6; og.gain.value = .5; hg.gain.value = 0; out.gain.value = 0; o1.connect(og); o2.connect(og); og.connect(lp); lp.connect(out); ns.connect(nf); nf.connect(ng); ng.connect(out); horn.connect(hg); hg.connect(sound.master); out.connect(sound.master); [o1, o2, horn, ns].forEach(q => q.start()); snd = { o1, o2, lp, out, og, ng, nf, hg }; }
    const k = f.eng || 0, hz = jet ? 90 + k * 60 : 24 + k * 54, set = (p, v) => p.setTargetAtTime(v, t, .09); set(snd.o1.frequency, hz); set(snd.o2.frequency, hz * .5); set(snd.og.gain, jet ? .12 : .5); set(snd.lp.frequency, (jet ? 300 : 260) + k * 620); set(snd.nf.frequency, jet ? 500 + k * 1500 : 300 + f.v * 9); set(snd.ng.gain, jet ? .25 + k * .5 : .05 + f.v * .003); set(snd.out.gain, (f.cam === 1 ? .15 : .11) * (.45 + k * .55)); set(snd.hg.gain, f.stall && !jet ? .03 : 0);
  }
  function engineOff() { if (snd && typeof sound === "object" && sound.ctx) { const t = sound.ctx.currentTime; snd.out.gain.setTargetAtTime(0, t, .15); snd.hg.gain.setTargetAtTime(0, t, .05); } }
  function chime(up) { const c = typeof sound === "object" && sound.ctx; if (!c || !sound.master) return; try { [up ? 660 : 300, up ? 990 : 240].forEach((h, i) => { const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + i * .08; o.type = "sine"; o.frequency.value = h; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.09, t + .01); g.gain.exponentialRampToValueAtTime(.0005, t + .4); o.connect(g); g.connect(sound.master); o.start(t); o.stop(t + .42); }); } catch (e) { /* quiet */ } }

  // ================================================================ at the desk =================================================================
  const nearest = S.nearest = (x, z) => { if (x === undefined) { x = player.pos.x; z = player.pos.z; } let b = null, d = 1e12; for (const s of S.sites) { const q = Math.hypot(s.desk[0] - x, s.desk[1] - z); if (q < d) { d = q; b = s; } } return b; };
  function here() { if (!S.sites.length || S.busy || S.L || flight.active || chute.active || !player.placed || interior.active || drive.car || drive.train || player.mode !== "walk" || cut.active) return null; const p = player.pos; for (const s of S.sites) { if (Math.hypot(s.centre[0] - p.x, s.centre[1] - p.z) > 120 || Math.abs(p.y - s.ap.y) > 5) continue; if (Math.hypot(s.desk[0] - p.x, s.desk[1] - p.z) < 2.1) return s; const c = s.craft.find(c => Math.hypot(c.x - p.x, c.z - p.z) < Math.min(c.r, 6)); if (c) return Object.assign(Object.create(s), { at: c }); } return null; }
  S.here = here;
  const pay = y => { if (purse.yen < y) return false; if (y) { purse.yen -= y; notify("Wallet", "Paid", "−" + yenText(y) + " · Sorano Flying School", 5); } return true; };
  function book(d, site) { if (!pay(d.yen)) return; S.start(d.id, site.ap); }
  const busyWhy = () => wanted.stars > 0 ? "Arai: “Sort that out with the police first. Then we'll fly.”" : S.hire ? "You still have our aircraft out. Bring it back to any airfield first." : "";
  S.open = function (site) {
    const no = busyWhy(), jets = site.jets, left = LESSONS.findIndex((l, i) => open(i) && !(st.done[l.id] >= 50) && (!l.jet || jets)), opts = [];
    if (no) { career.menu({ head: "Sorano Flying School", tag: site.ap.name, body: no, cancel() {}, opts: [{ label: "Leave", fn: () => {} }] }); return; }
    if (left >= 0) { const l = LESSONS[left]; opts.push({ label: l.name, note: l.yen ? yenText(l.yen) : "Free", dim: purse.yen < l.yen, fn: () => brief(l, site) }); }
    if (st.lic) { opts.push({ label: "Hire the trainer", note: yenText(PRICE.hire), dim: purse.yen < PRICE.hire, fn: () => hireMenu(site, false) }); if (jets) opts.push({ label: "Hire the jet", note: st.jet ? yenText(PRICE.hireJet) : "Jet rating needed", dim: !st.jet || purse.yen < PRICE.hireJet, fn: () => hireMenu(site, true) }); }
    opts.push({ label: "All lessons", fn: () => syllabus(site) }, { label: "Leave", fn: () => {} });
    const body = st.lic ? "<b>Arai:</b> “Good to see you, pilot. The sky's open.”" : Object.keys(st.done).length ? "<b>Arai:</b> “Back for more? Good. The aircraft is fuelled.”" : "<b>Arai:</b> “Nobody steals a ride here. You learn, you pass, you fly. The first lesson is on us.”";
    career.menu({ head: "Sorano Flying School", tag: site.ap.name, body: body + "<br><br>" + (st.lic ? "Private licence" + (st.jet ? ", jet rating" : "") + " · " + (st.mins / 60).toFixed(1) + " hours · " + st.landings + " landings" : LESSONS.filter(l => !l.jet && st.done[l.id] >= 50).length + " of 5 lessons passed towards the licence"), cancel() {}, opts: opts });
  };
  function brief(l, site) { career.menu({ head: l.name, tag: l.yen ? yenText(l.yen) : "Free", body: l.about + "<br><br>" + (padOn() ? "Left stick flies, RT and LT are the throttle, LB and RB the rudder, X changes the view." : "↓ raises the nose, ↑ lowers it, ← → bank. W and S are the throttle, Q and E the rudder, C changes the view."), cancel: () => S.open(site), opts: [{ label: "Start the lesson", fn: () => book(l, site) }, { label: "Back", fn: () => S.open(site) }] }); }
  function syllabus(site) { career.menu({ head: "Lessons", tag: "50 to pass", body: "", cancel: () => S.open(site), opts: LESSONS.map((l, i) => { const d = st.done[l.id], ok = open(i) && (!l.jet || site.jets); return { label: l.name, note: d >= 50 ? grade(d) + ", " + d : !ok ? (l.jet && !site.jets ? "Needs a longer runway" : "Locked") : l.yen ? yenText(l.yen) : "Free", dim: !ok || purse.yen < l.yen, fn: () => brief(l, site) }; }).concat([{ label: "Back", fn: () => S.open(site) }]) }); }
  function hireMenu(site, jet) { const go = rw => { if (pay(jet ? PRICE.hireJet : PRICE.hire)) S.hireOut(site, jet, rw); }; career.menu({ head: jet ? "Hire the jet" : "Hire the trainer", tag: yenText(jet ? PRICE.hireJet : PRICE.hire), body: "Land at any airfield and step out to hand it back. Leave it anywhere else and recovery costs " + yenText(PRICE.recover) + ". Break it and the excess is " + yenText(PRICE.excess) + ".", cancel: () => S.open(site), opts: [{ label: "Line up on the runway", fn: () => go(true) }, { label: "Start at the hangar and taxi out", fn: () => go(false) }, { label: "Back", fn: () => S.open(site) }] }); }
  S.hireOut = function (site, jet, runway, now) {
    const go = () => { const en = entry(jet, site.ap); S.hire = { t: 0, km: 0, landings: 0, jet: !!jet, site: site, en: en }; let p, h; if (runway) { const k = jet ? 2 : 1, F = lay(site.ap, [[1300 * k, 0, 85 * k], [2850 * k, 0, 200 * k]], { from: [60, 0, 0] }).F; p = F.at(60, 0, 0); h = F.h; } else { const q = jet ? fromRectLocal(site.ap.schoolSite ? site.ap.schoolSite.x : site.ap.big ? 900 : 190, site.ap.big ? 142 : 127, site.ap.cx, site.ap.cz, site.ap.yaw) : site.out; p = new T.Vector3(q[0], 0, q[1]); h = site.yaw + PI; } p.y = world.surfaceY(p.x, p.z) + en.mesh.userData.gearH; put(en, p, h, 0); say(padOn() ? "RT for power, left stick to fly, X for the cockpit." : "W for power, ↓ to lift off, C for the cockpit.", 7); };
    if (now) go(); else veil(go);
  };
  const use = window.useRide, pr = window.updatePrompt;
  window.useRide = function () {
    if (S.busy) return;
    if (S.L && flight.active) { const L = S.L; if (!L.over) career.menu({ head: L.def.name, tag: "Lesson", body: "Arai waits for you to decide.", cancel() {}, opts: [{ label: "Keep flying", fn: () => {} }, { label: "Start again", note: "No charge", fn: () => { const a = L.ap, id = L.def.id; L.over = true; veil(() => { drop(L); S.start(id, a, true); }); } }, { label: "End the lesson", fn: () => { L.over = true; veil(() => { drop(L); backToDesk(L.site); }); } }] }); return; }
    const s = here(); if (s) { S.open(s); return; } return use.apply(this, arguments);
  };
  window.updatePrompt = function () { if (S.L && flight.active) { setPromptText(null); return; } const s = here(); if (s) { setPromptText(s.at ? (st.lic ? "Hire an aircraft" : "Ask about flying lessons") : "Talk to Arai about flying"); return; } return pr.apply(this, arguments); };

  // ---- each frame: the people, the barriers, a forgotten aircraft ---------------------------------------------------------------------------------------
  function folk(s) {
    if (s.folk || typeof pplLib !== "object" || !pplLib.ready.length) return; s.folk = []; const all = pplLib.ready, fem = all.filter(e => e.female), pick = (l, n) => l[Math.abs(Math.round(s.ap.cx + n * 37)) % l.length];
    const add = (e, x, z, a, tint) => { const f = pplFigure(e, .98, tint ? { look: false } : undefined); if (tint && tint !== true) try { ShopRooms.uniform(f, tint); } catch (er) { /* own clothes */ } f.holder.position.set(x, .1, z); f.holder.rotation.y = a; s.g.add(f.holder); pedPlay(f, "idle", 0); f.t = 2 + Math.random() * 4; s.folk.push(f); return f; };
    const W = s.W, D = s.D; add(all.find(e => e.name === "woman_04") || fem[0] || all[0], -W / 2 + 9.3, D / 2 - 4.2, -PI / 2, true); add(pick(all, 1), W / 2 - 2.3, D / 2 - 5, PI / 2, "#e0902a"); add(pick(all, 2), -W / 2 + 3.4, D / 2 - 12, -PI / 2);
  }
  function unfolk(s) { s.folk.forEach(f => { s.g.remove(f.holder); f.mixer.stopAllAction(); }); s.folk = null; }
  // the grid may have been rebuilt while the arm was up and its solid out of the way: put it back in its cells
  function regrid(b) { if (!solidGrid) return; const i = solids.indexOf(b), n = solidGrid.cell, r = Math.max(b.size[0], b.size[1]) / 2 + 2, c = v => Math.floor(v / n); if (i < 0) return; for (let z = c(b.c[1] - r); z <= c(b.c[1] + r); z++) for (let x = c(b.c[0] - r); x <= c(b.c[0] + r); x++) { const k = x + "," + z, l = solidGrid.map.get(k); if (!l) solidGrid.map.set(k, [i]); else if (l.indexOf(i) < 0) l.push(i); } }
  function gates(dt, at) {
    for (const a of world.airports || []) { const g = a.gate; if (!g || !g.arm || !g.solid || g.broken && !g.schoolOpen) continue; const d = Math.hypot(at.x - g.x, at.z - g.z), calm = !drive.car || Math.abs(drive.car.speed || 0) < 12, want = d < (drive.car ? 26 : 9) && (calm || g.schoolOpen) && !wanted.stars;
      if (!want && !(g.up > 0)) continue; if (g.up === undefined) { g.up = 0; g.w = g.solid.size[0]; g.y = g.arm.position.y; g.ax = g.arm.position.x; }
      g.up = clampN(g.up + (want ? dt * 1.3 : d > 12 ? -dt * .8 : 0), 0, 1); const t = g.up * g.up * (3 - 2 * g.up) * 1.35; g.arm.rotation.z = t; g.arm.position.x = g.ax - g.w / 2 * (1 - Math.cos(t)); g.arm.position.y = g.y + Math.sin(t) * g.w / 2;
      const openNow = g.up > .25; if (openNow !== !!g.schoolOpen) { g.schoolOpen = openNow; g.broken = openNow; g.solid.y = openNow ? a.y - 500 : a.y; g.solid.size[0] = openNow ? .01 : g.w; g.solid.size[1] = openNow ? .01 : .9; if (openNow) { g.solid.c0 = g.solid.c; g.solid.c = [g.x, g.z - 1e5]; } else { g.solid.c = g.solid.c0 || g.solid.c; regrid(g.solid); } } }
  }
  let slow = 0;
  function frameTick(dt) {
    if (!world || !player.placed) return; const at = flight.active ? flight.pos : drive.car ? drive.car.pos : player.pos; gates(dt, at); document.body.classList.toggle("flying", !!flight.active);
    drawMark(S.L && flight.active ? S.L : null);
    for (const s of S.sites) if (s.folk) for (const f of s.folk) { f.mixer.update(dt); f.t -= dt; if (f.t < 0) { f.t = 4 + Math.random() * 6; const k = ["idle", "browse", "idle", "reach"][(Math.random() * 4) | 0]; pedPlay(f, f.acts[k] ? k : "idle", .5); } }
    slow -= dt; if (slow > 0) return; slow = .6;
    for (const s of S.sites) { const d = Math.hypot(s.centre[0] - at.x, s.centre[1] - at.z); s.g.visible = d < 1600; if (d < 75 && !interior.active) folk(s); else if (s.folk && d > 110) unfolk(s); }
    if (S.left) S.left = S.left.filter(m => { if (Math.hypot(m.position.x - at.x, m.position.z - at.z) < 220) return true; scene.remove(m); return false; });
    const H = S.hire; if (H && !flight.active && !chute.active && H.en && flight.parked.indexOf(H.en) >= 0) { const m = H.en.mesh; if (Math.hypot(m.position.x - at.x, m.position.z - at.z) > 1500) { flight.parked.splice(flight.parked.indexOf(H.en), 1); scene.remove(m); bill("We found our aircraft and flew it home. Recovery is " + yenText(PRICE.recover) + ".", PRICE.recover); } }
  }
  const was = window.tick;
  window.tick = function (dt) { const r = was.apply(this, arguments); if (!paused && !(typeof title === "object" && title.on)) try { frameTick(Math.min(.1, dt || 0)); } catch (e) { fail("frame", e); } return r; };

  // ---- saving, the console, the cheat --------------------------------------------------------------------------------------------------------------------
  const snap = window.snapshotSave, app = window.applySave, sig = window.saveSig, ng = window.newGameBackup;
  window.snapshotSave = function () { const s = snap.apply(this, arguments); s.flying = JSON.parse(JSON.stringify(st)); const q = S.L ? S.L.site : S.hire && flight.active ? S.hire.site : null; if (q && s.pos) { s.pos.x = q.desk[0]; s.pos.z = q.desk[1]; } return s; };
  window.applySave = function (s) { const r = app.apply(this, arguments); if (S.L) drop(S.L); S.hire = null; st = S.st = Object.assign(fresh(), s && s.flying || {}); return r; };
  if (typeof sig === "function") window.saveSig = function () { return sig.apply(this, arguments) + "|" + JSON.stringify([st.done, st.lic, st.jet]); };
  if (typeof ng === "function") window.newGameBackup = function () { st = S.st = fresh(); return ng.apply(this, arguments); };
  S.licence = jet => { LESSONS.forEach(l => { if (!l.jet || jet) st.done[l.id] = Math.max(st.done[l.id] || 0, 75); }); st.lic = true; if (jet) st.jet = true; };
  S.plan = (id, ap) => { const d = by(id), q = lay(ap, d.pts(), { from: d.from, k: d.jet ? 2 : 1 }); return { dir: q.F.dir, side: q.side, clear: Math.round(q.low), lifted: Math.round(Math.max(0, ...q.need)) }; };
  S.go = s => { s = s || nearest(); if (!s) { say("There is none.", 2); return; } cheatGo(s.desk, s.deskYaw); };
  S.state = () => ({ schools: S.sites.map(s => s.ap.name), lesson: S.L && { id: S.L.def.id, step: S.L.si, ring: S.L.ri + "/" + S.L.rings.length, points: S.L.pts }, hire: S.hire && { min: +(S.hire.t / 60).toFixed(1), km: +S.hire.km.toFixed(1) }, licence: st.lic, jet: st.jet, done: st.done, errors: S.errors });
  if (typeof CHEAT_ACTIONS === "object") CHEAT_ACTIONS.FLIGHTSCHOOL = { dial: "5550176", note: "The nearest flying school", fn: () => S.go() };
  window.shigoto = window.shigoto || {}; window.shigoto.flying = S.state;
  console.log("[FlightSchool] " + S.version + " ready");
})();
