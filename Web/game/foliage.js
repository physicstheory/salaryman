// Foliage: every tree as a real thing. A trunk that forks into boughs, boughs into twigs, and on the twigs leaves that are each a piece of
// geometry of their own, folded down the midrib, moving in the wind, lit one by one and throwing their own shadows. Nothing here is a picture
// of a tree.
//
//   HOW A TREE GROWS  space colonisation: points are scattered through the crown the species has (a keyaki's vase, a cherry's low dome, a
//                     maple's tiers, a pine's pads), and the wood grows towards the points nearest it, forking where they pull two ways. The
//                     thickness of each branch is the sum of what it carries. A cedar is a pole with whorls; a palm is a ring of fronds.
//   THREE SIZES       full (near you), lighter (the same wood without its twigs, fewer and larger leaves) and light (boughs and leaf masses).
//                     They are the same tree: the leaves of a lighter one are some of the leaves of the full one.
//   THE RING          the game keeps its planting as instanced cards (konto.html, IMPOSTOR). FOLIAGE.update takes the trees round the camera out
//                     of those lists and draws them as models; a card inside the ring folds itself away (uNear). Past the ring, where a tree
//                     is a few dozen pixels high, the cards carry on, and they are renders of these same models (Game/tools/bake-foliage.mjs).
//
// Off: ?foliage=0 (cards everywhere). Console: FOLIAGE.report().
(function () {
  "use strict";
  if (typeof THREE === "undefined") return;
  const F = window.FOLIAGE = { version: "1.0.0", on: true, cache: {}, singles: new Set(), rings: {}, near: { value: new THREE.Vector4(0, 0, 0, 0) }, stats: {} };
  try { if (/[?&]foliage=0\b/.test(location.search)) F.on = false; } catch (e) { /* none */ }

  const TAU = Math.PI * 2, lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const rng = seed => { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const V = (x, y, z) => [x, y, z], add = (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = a => Math.hypot(a[0], a[1], a[2]), norm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const hex = h => { const c = new THREE.Color(h).convertSRGBToLinear(); return [c.r, c.g, c.b]; };

  // ---- the species --------------------------------------------------------------------------------------------------------------------------
  // All to a height of 1. bole: how high the trunk is clear; trunk: its radius at the foot; leaf: [length, width] of one; n: how many at each size;
  // droop: how far a leaf hangs; tones: the colours the leaves are mixed from, shade to sun.
  const SPECIES = F.species = {
    keyaki: { bole: 0.24, trunk: 0.030, bark: 0, wood: 0x80746a, leaf: [0.034, 0.0195], shape: "leaf", n: [8200, 3600, 860], droop: 0.35, tones: [0x3e5c3a, 0x577449, 0x7d945c], points: 560 },
    sakura: { bole: 0.20, trunk: 0.040, bark: 1, wood: 0x5d4a45, leaf: [0.0225, 0.0225], shape: "blossom", n: [6200, 2300, 820], droop: 0.1, tones: [0xd88ea6, 0xe6a9bb, 0xefc4d0], points: 520 },
    momiji: { bole: 0.18, trunk: 0.034, bark: 0, wood: 0x6f655c, leaf: [0.036, 0.036], shape: "star", n: [5200, 1500, 620], droop: 0.45, tones: [0x7e2a1e, 0xb04426, 0xcf7636], points: 480 },
    matsu: { bole: 0.34, trunk: 0.036, bark: 2, wood: 0x7c5543, leaf: [0.050, 0.0085], shape: "needles", n: [1500, 760, 420], droop: -0.6, tones: [0x28482c, 0x3a6236, 0x5c8244], points: 460 },
    sugi: { bole: 0.12, trunk: 0.022, bark: 3, wood: 0x74503c, leaf: [0.044, 0.014], shape: "spray", n: [3400, 1300, 460], droop: 0.60, tones: [0x243f2a, 0x365834, 0x557542], points: 0 },
    palm: { bole: 0.8, trunk: 0.022, bark: 1, wood: 0x9a8468, leaf: [0.15, 0.016], shape: "blade", n: [1100, 620, 300], droop: 0.5, tones: [0x3c6a30, 0x56843c, 0x8aa650], points: 0 }
  };
  const VARIANTS = F.variants = 3;

  // the crown as points for the wood to reach for
  function crownPoints(sp, S, r) {
    const P = [];
    if (sp === "matsu") {
      const pads = []; const n = 7;
      for (let i = 0; i < n; i++) { const t = i / (n - 1), a = i * 2.4 + r() * 0.9, d = (1 - t) * 0.30 + (i === n - 1 ? 0 : 0.05); pads.push([Math.cos(a) * d + 0.05, lerp(0.45, 0.93, t), Math.sin(a) * d, lerp(0.25, 0.15, t) * (0.9 + r() * 0.25)]); }
      const tot = pads.reduce((s, p) => s + p[3] * p[3], 0);
      pads.forEach(p => { const k = Math.round(S.points * p[3] * p[3] / tot); for (let i = 0; i < k; i++) { const a = r() * TAU, d = Math.sqrt(r()) * p[3]; P.push([p[0] + Math.cos(a) * d, p[1] + (r() * 0.07) * (1.1 - d / p[3]) , p[2] + Math.sin(a) * d]); } });
      return P;
    }
    const wob = [r() * TAU, r() * TAU, r() * TAU];
    const prof = sp === "keyaki" ? t => 0.42 * Math.pow(t, 0.42) * Math.pow(Math.max(0, 1 - Math.pow(t, 3.2)), 0.5) + 0.02
      : sp === "sakura" ? t => 0.60 * Math.pow(t, 0.30) * Math.pow(Math.max(0, 1 - Math.pow(t, 1.9)), 0.55) + 0.02
      : t => 0.52 * Math.pow(t, 0.30) * Math.pow(Math.max(0, 1 - Math.pow(t, 1.7)), 0.6) + 0.02;
    while (P.length < S.points) {
      let t = r(); const a = r() * TAU;
      if (sp === "momiji") t = (Math.floor(t * 5) + 0.30 * r()) / 4.6;                       // tiers, with air between them
      if (t > 1) continue;
      const lob = 1 + 0.16 * Math.sin(a * 2 + wob[0]) + 0.11 * Math.sin(a * 3 + t * 5 + wob[1]) + 0.08 * Math.sin(a * 5 - t * 7 + wob[2]);
      const R = prof(t) * lob, d = R * Math.pow(r(), 0.38);                                      // most of them out near the skin, where the light is
      P.push([Math.cos(a) * d, S.bole + 0.07 + t * (0.97 - S.bole - 0.07), Math.sin(a) * d]);
    }
    return P;
  }

  // wood: a list of nodes { p, parent, kids, r }
  function grow(sp, S, r) {
    const N = [], node = (p, parent) => { const n = { p: p, parent: parent, kids: [], r: 0, i: N.length }; N.push(n); if (parent) parent.kids.push(n); return n; };
    if (sp === "palm") {
      let n = node([0, 0, 0], null); const a = r() * TAU, b = 0.06 + r() * 0.07;
      for (let i = 1; i <= 12; i++) { const t = i / 12; n = node([Math.cos(a) * b * t * t, t * S.bole, Math.sin(a) * b * t * t], n); }
      return N;
    }
    if (sp === "sugi") {
      const pole = []; let n = null;
      for (let i = 0; i <= 22; i++) { n = node([Math.sin(i * 0.7) * 0.002, i / 22 * 0.985, Math.cos(i * 0.9) * 0.002], n); pole.push(n); }
      let a = r() * TAU;
      for (let k = 0; k < 84; k++) {
        const t = k / 83, y = lerp(S.bole + 0.02, 0.975, Math.pow(t, 0.92)), L = (0.205 * Math.pow(1 - y, 0.82) + 0.006) * (0.8 + r() * 0.4) * (y < 0.22 ? 0.75 : 1);
        a += 2.39996 + (r() - 0.5) * 0.5;
        let b = pole[Math.min(21, Math.floor(y * 22 / 0.985))], o = [Math.cos(a), 0, Math.sin(a)];
        for (let j = 1; j <= 3; j++) { const u = j / 3, sag = -0.30 * L * Math.sin(u * 2.2) + 0.14 * L * u * u * u; b = node([o[0] * L * u, y + sag, o[2] * L * u], b); b.limb = 1; }
      }
      return N;
    }
    const pts = crownPoints(sp, S, r).map(p => ({ p: p, n: null, d: 1e9 }));
    const step = 0.030, kill = 0.046;
    // the bole, with a lean and a bend to it
    let n = node([0, 0, 0], null); const la = r() * TAU, lk = sp === "matsu" ? 0.085 : sp === "sakura" ? 0.05 : 0.025;
    const up = Math.round((S.bole + (sp === "matsu" ? 0.42 : 0.04)) / step);
    for (let i = 1; i <= up; i++) { const y = i * step, b = Math.sin(y * 6.0) * lk * 0.6 + y * lk * 0.5; n = node([Math.cos(la) * b, y, Math.sin(la) * b], n); }
    let fresh = N.slice(-(sp === "matsu" ? 15 : 3)), live = pts;
    for (let it = 0; it < 70 && live.length && fresh.length; it++) {
      live.forEach(q => { for (const f of fresh) { const d = len(sub(q.p, f.p)); if (d < q.d) { q.d = d; q.n = f; } } });
      live = live.filter(q => q.d > kill);
      const pull = new Map();
      live.forEach(q => { const d = norm(sub(q.p, q.n.p)), s = pull.get(q.n); if (s) { s[0] += d[0]; s[1] += d[1]; s[2] += d[2]; } else pull.set(q.n, d); });
      fresh = [];
      pull.forEach((d, b) => {
        let v = norm(d);
        if (b.parent) v = norm(add(v, norm(sub(b.p, b.parent.p)), 0.45));                     // wood does not turn on the spot
        v = norm([v[0] + (r() - 0.5) * 0.35, v[1] + (r() - 0.5) * 0.35 + (sp === "keyaki" ? 0.12 : 0), v[2] + (r() - 0.5) * 0.35]);
        const p = add(b.p, v, step);
        for (const k of b.kids) if (len(sub(k.p, p)) < step * 0.35) return;
        fresh.push(node(p, b));
      });
      if (N.length > 2600) break;
    }
    return N;
  }

  // the pipe model: a branch is as thick as what it carries
  function thicken(sp, S, N) {
    const e = 2.35, tip = 0.0016;
    if (sp === "palm") { N.forEach((n, i) => { n.r = S.trunk * lerp(1, 0.72, i / 12); }); N[0].r *= 1.7; return; }
    for (let i = N.length - 1; i >= 0; i--) { const n = N[i]; n.r = n.kids.length ? Math.pow(n.kids.reduce((s, k) => s + Math.pow(k.r, e), 0), 1 / e) : tip; }
    if (sp === "sugi") { N.forEach(n => { n.r = n.limb ? Math.max(0.0015, n.r * 0.9) : S.trunk * (1 - n.p[1] * 0.93); }); N[0].r *= 1.35; return; }
    const k = S.trunk / N[0].r;
    N.forEach(n => { n.r = Math.max(tip * 0.9, n.r > tip * 2 ? n.r * lerp(1, k, clamp((n.r / N[0].r) * 1.6, 0, 1)) : n.r); });
    // the flare at the foot
    for (const n of N) if (n.p[1] < 0.07 && n.r > S.trunk * 0.4) n.r *= 1 + 0.75 * Math.pow(1 - n.p[1] / 0.07, 2);
  }

  // ---- geometry ------------------------------------------------------------------------------------------------------------------------------
  function Mesh() { return { p: [], n: [], t: [], c: [], f: [], i: [], count: 0 }; }
  function vert(M, p, n, u, v, c, flex, leaf) { M.p.push(p[0], p[1], p[2]); M.n.push(n[0], n[1], n[2]); M.t.push(u, v); M.c.push(c[0], c[1], c[2]); M.f.push(flex, leaf); return M.count++; }
  // the sheet: four barks side by side in the left half (each wraps round), one leaf in the right half
  const barkU = (k, u) => (k + 0.06 + 0.88 * u) / 8, leafU = u => 0.515 + 0.22 * u, sprigU = u => 0.765 + 0.22 * u;      // (a leaf on its own, and a twig with a dozen on it)

  function wood(M, S, N, minR, every) {
    const col = hex(S.wood), flexOf = n => clamp(Math.pow(Math.max(0, n.p[1]), 1.6) * 0.35 + clamp(0.006 - n.r, 0, 0.006) * 60, 0, 0.8);
    const chain = (start, from) => {
      const L = from ? [from] : []; let n = start;
      while (n) { L.push(n); let best = null; n.kids.forEach(k => { if (!best || k.r > best.r) best = k; }); n.kids.forEach(k => { if (k !== best && k.r >= minR) chain(k, n); }); n = best && best.r >= minR ? best : null; }
      if (L.length < 2) return;
      let K = L; if (every > 1 && L.length > 3) K = L.filter((q, i) => i === 0 || i === L.length - 1 || i % every === 0);
      else if (every === 1 && start.r > 0.016 && L.length > 2) {
        // the thick wood near you is rounded off: three rings for one along a smooth curve, and a foot that spreads into the ground
        K = []; for (let i = 0; i < L.length - 1; i++) { const a = L[Math.max(0, i - 1)], b = L[i], c = L[i + 1], d = L[Math.min(L.length - 1, i + 2)];
          for (let k = 0; k < 3; k++) { const t = k / 3, t2 = t * t, t3 = t2 * t; K.push({ p: [0, 1, 2].map(j => 0.5 * (2 * b.p[j] + (c.p[j] - a.p[j]) * t + (2 * a.p[j] - 5 * b.p[j] + 4 * c.p[j] - d.p[j]) * t2 + (3 * b.p[j] - a.p[j] - 3 * c.p[j] + d.p[j]) * t3)), r: lerp(b.r, c.r, t), kids: b.kids }); } }
        K.push(L[L.length - 1]);
      }
      const R0 = start.r, sides = every > 1 ? (R0 > 0.012 ? 7 : 3) : R0 > 0.016 ? 18 : R0 > 0.007 ? 8 : R0 > 0.003 ? 4 : 3;
      let side = null, prev = null, vlen = 0;
      K.forEach((q, i) => {
        const d = norm(sub(K[Math.min(K.length - 1, i + 1)].p, K[Math.max(0, i - 1)].p));
        if (!side) side = norm(cross(d, Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])); else side = norm(sub(side, [d[0] * dot(side, d), d[1] * dot(side, d), d[2] * dot(side, d)]));
        const bi = cross(d, side), r = i === 0 && from ? Math.min(from.r, R0 * 1.25) : q.r, end = i === K.length - 1 && !(q.kids.length && q.r > minR * 1.5) ? 0.35 : 1, row = [];
        if (i) vlen += len(sub(q.p, K[i - 1].p));
        const shade = lerp(0.62, 1, clamp(1.15 - q.p[1] * 0.7, 0, 1)), fx = flexOf(q);
        for (let s = 0; s <= sides; s++) {
          const a = s / sides * TAU, o = [side[0] * Math.cos(a) + bi[0] * Math.sin(a), side[1] * Math.cos(a) + bi[1] * Math.sin(a), side[2] * Math.cos(a) + bi[2] * Math.sin(a)];
          // the foot of a trunk is buttressed, not turned on a lathe
          const low = clamp(1 - q.p[1] / 0.08, 0, 1), but = !from && low > 0 ? 1 + low * low * (0.10 + 0.11 * Math.sin(a * 4 + 1) + 0.06 * Math.sin(a * 7)) : 1;
          row.push(vert(M, add(q.p, o, r * end * but), o, barkU(S.bark, s / sides), vlen * (R0 > 0.012 ? 7 : 14), [col[0] * shade, col[1] * shade, col[2] * shade], fx, 0));
        }
        if (prev) for (let s = 0; s < sides; s++) M.i.push(prev[s], row[s + 1], row[s], prev[s], prev[s + 1], row[s + 1]);
        prev = row;
      });
    };
    chain(N[0], null);
  }

  // one leaf: at p, along d (to its tip), its face turned to n, s long. lod 0 is the whole shape, 2 the fewest faces that say it
  function leafAt(M, S, L, lod, grow) {
    const s = S.leaf[0] * L.s * grow, w = S.leaf[1] * L.s * grow, d = L.d, p = L.p, col = L.c;
    let n = norm(sub(L.n, [d[0] * dot(L.n, d), d[1] * dot(L.n, d), d[2] * dot(L.n, d)])); const x = cross(d, n);
    const at = (along, across, lift) => [p[0] + d[0] * along + x[0] * across + n[0] * lift, p[1] + d[1] * along + x[1] * across + n[1] * lift, p[2] + d[2] * along + x[2] * across + n[2] * lift];
    // its own face, leant towards the way the crown swells there: single leaves that still add up to a round tree
    const nn = k => norm([n[0] * 0.45 + L.o[0] * 0.75 + x[0] * k, n[1] * 0.45 + L.o[1] * 0.75 + x[1] * k, n[2] * 0.45 + L.o[2] * 0.75 + x[2] * k]);
    const tipc = [col[0] * 1.14, col[1] * 1.14, col[2] * 1.14], base = [col[0] * 0.80, col[1] * 0.80, col[2] * 0.80], f0 = L.f, f1 = Math.min(1, L.f + 0.2);
    const face = S.shape === "leaf" ? sprigU : leafU;
    const v = (along, across, lift, k, c, f) => vert(M, at(along, across, lift), nn(k), face(clamp(across / (w || 1) + 0.5, 0, 1)), clamp(along / (s || 1), 0.02, 0.98), c, f, 1);
    if (S.shape === "leaf") {
      if (lod === 0) {
        // two halves folded up from the midrib, the tip bending down
        const a = v(0, 0, 0, 0, base, f0), m = v(s * 0.5, 0, -w * 0.10, 0, col, f0), t = v(s, 0, -s * 0.16, 0, tipc, f1), l1 = v(s * 0.42, -w * 0.5, w * 0.16, -0.35, col, f0), r1 = v(s * 0.42, w * 0.5, w * 0.16, 0.35, col, f0);
        M.i.push(a, m, l1, l1, m, t, a, r1, m, m, r1, t);
      } else { const a = v(0, 0, 0, 0, base, f0), t = v(s, 0, -s * 0.12, 0, tipc, f1), l1 = v(s * 0.45, -w * 0.55, w * 0.14, -0.3, col, f0), r1 = v(s * 0.45, w * 0.55, w * 0.14, 0.3, col, f0); M.i.push(a, t, l1, a, r1, t); }
    } else if (S.shape === "blossom") {
      // five cupped petals round a deeper heart (a far one is a rounded pinch of petals)
      const heart = [col[0] * 0.86, col[1] * 0.52, col[2] * 0.62], K = lod === 2 ? 0 : 5;
      if (!K) { const a = v(-s * 0.5, 0, 0, 0, col, f0), b = v(0, -w * 0.5, w * 0.12, -0.3, col, f0), c = v(0, w * 0.5, w * 0.12, 0.3, tipc, f0), t = v(s * 0.5, 0, 0, 0, tipc, f0); M.i.push(a, t, b, a, c, t); return; }
      const c0 = v(0, 0, -s * 0.10, 0, heart, f0), ring = [];
      for (let k = 0; k < K; k++) { const a = k / K * TAU, da = TAU / K * 0.44, R = s * 0.55;
        const q = (b, rr, lift, c) => v(Math.cos(b) * rr, Math.sin(b) * rr, lift, 0, c, f0);
        ring.push([q(a - da, R * 0.82, s * 0.06, col), q(a, R, s * 0.13, tipc), q(a + da, R * 0.82, s * 0.06, col)]); }
      ring.forEach(q => { if (lod === 0) M.i.push(c0, q[1], q[0], c0, q[2], q[1]); else M.i.push(c0, q[2], q[0]); });
    } else if (S.shape === "star") {
      // a maple's hand: five pointed lobes
      const A = lod === 2 ? [-0.9, 0.9] : [-1.9, -0.95, 0, 0.95, 1.9], Ls = lod === 2 ? [0.75, 0.75] : [0.46, 0.80, 1, 0.80, 0.46], c0 = v(0, 0, 0, 0, base, f0);
      A.forEach((a, k) => { const R = s * Ls[k], h = lod === 2 ? 0.62 : 0.30, q = (b, rr, l, c) => v(Math.cos(b) * rr, Math.sin(b) * rr, l, 0, c, f0);
        const t = q(a, R, -s * 0.10, tipc), l = q(a - h, R * 0.48, s * 0.02, col), r = q(a + h, R * 0.48, s * 0.02, col); M.i.push(c0, t, l, c0, r, t); });
    } else if (S.shape === "needles") {
      // a tuft: needles standing out of one bud
      const K = lod === 0 ? 11 : lod === 1 ? 7 : 5;
      for (let k = 0; k < K; k++) { const a = k * 2.4 + L.s * 9, o = lod === 2 ? 0.95 : 0.35 + 0.75 * (k / K), e = norm([d[0] + (x[0] * Math.cos(a) + n[0] * Math.sin(a)) * o, d[1] + (x[1] * Math.cos(a) + n[1] * Math.sin(a)) * o, d[2] + (x[2] * Math.cos(a) + n[2] * Math.sin(a)) * o]);
        const sd = norm(cross(e, Math.abs(e[1]) > 0.8 ? [1, 0, 0] : [0, 1, 0])), W = w * (lod === 2 ? 2.6 : lod === 1 ? 1.6 : 1), nr = norm([L.o[0] * 0.8 + e[0] * 0.5, L.o[1] * 0.8 + e[1] * 0.5, L.o[2] * 0.8 + e[2] * 0.5]);
        const a0 = vert(M, add(add(p, e, s * 0.05), sd, -W * 0.5), nr, leafU(0.3), 0.3, base, f0, 1), b0 = vert(M, add(add(p, e, s * 0.05), sd, W * 0.5), nr, leafU(0.7), 0.3, base, f0, 1), t0 = vert(M, add(p, e, s), nr, leafU(0.5), 0.9, tipc, f1, 1);
        M.i.push(a0, b0, t0); }
    } else if (S.shape === "spray") {
      // a cedar's spray: a hanging hand of scale-leafed fingers
      const K = lod === 0 ? 4 : lod === 1 ? 3 : 2;
      for (let k = 0; k < K; k++) { const u = K === 1 ? 0 : k / (K - 1) * 2 - 1, a = u * 0.85, R = s * (1 - Math.abs(u) * 0.34), W = w * (lod === 2 ? 1.9 : lod === 1 ? 1.25 : 1) * 0.5, ca = Math.cos(a), sa = Math.sin(a), sg = -R * 0.28;
        const q = (al, ac, l, c, f) => vert(M, at(ca * al - sa * ac, sa * al + ca * ac, l), nn(u * 0.5), sprigU(clamp(ac / (W * 2) + 0.5, 0, 1)), clamp(al / R, 0.02, 0.98), c, f, 1);
        const a0 = q(0, 0, 0, base, f0), l = q(R * 0.5, -W, sg * 0.3, col, f0), r = q(R * 0.5, W, sg * 0.3, col, f0), t = q(R, 0, sg, tipc, f1); M.i.push(a0, t, l, a0, r, t); }
    } else {
      // a palm's leaflet: a long blade that bends at its middle and hangs
      const a0 = v(0, -w * 0.5, 0, -0.2, base, f0), b0 = v(0, w * 0.5, 0, 0.2, base, f0), t = v(s, 0, -s * 0.34, 0, tipc, f1);
      if (lod < 2) { const m0 = v(s * 0.5, -w * 0.5, -s * 0.08, -0.2, col, f0), m1 = v(s * 0.5, w * 0.5, -s * 0.08, 0.2, col, f0); M.i.push(a0, b0, m1, a0, m1, m0, m0, m1, t); } else M.i.push(a0, b0, t);
    }
  }

  // where the leaves go, for the full tree; the lighter trees take the first so many of them
  function leaves(sp, S, N, r, M, lod) {
    const L = [], tones = S.tones.map(hex), want = S.n[0];
    const tone = (k) => { const a = k < 0.5 ? tones[0] : tones[1], b = k < 0.5 ? tones[1] : tones[2], u = (k % 0.5) * 2; return [lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(a[2], b[2], u)]; };
    if (sp === "palm") {
      const top = N[N.length - 1].p, fr = 17, stem = hex(0x7d9a48);
      for (let k = 0; k < fr; k++) {
        const ring = k / fr, a = k * 2.39996 + r() * 0.3, rise = lerp(1.05, -0.30, ring), long = lerp(0.34, 0.44, Math.sin(ring * Math.PI)) * (0.92 + r() * 0.16), dir = [Math.cos(a), 0, Math.sin(a)], q = [];
        for (let j = 0; j <= 9; j++) { const u = j / 9; q.push([top[0] + dir[0] * long * (u * Math.cos(rise * 0.7) + 0), top[1] + long * (Math.sin(rise) * u - 0.62 * u * u), top[2] + dir[2] * long * (u * Math.cos(rise * 0.7))]); }
        // the rib
        const side = [-dir[2], 0, dir[0]]; let pr = null;
        for (let j = 0; j <= 9; j += lod === 0 ? 1 : 3) { const w = 0.0062 * (1.1 - j / 9), fx = 0.35 + j / 9 * 0.5, a0 = vert(M, add(q[j], side, -w), [0, 1, 0], leafU(0.5), 0.5, stem, fx, 1), b0 = vert(M, add(q[j], side, w), [0, 1, 0], leafU(0.5), 0.5, stem, fx, 1); if (pr) M.i.push(pr[0], pr[1], b0, pr[0], b0, a0); pr = [a0, b0]; }
        const per = Math.round(want / fr / 2);
        for (let j = 0; j < per; j++) for (const sd of [-1, 1]) {
          const u = 0.10 + 0.90 * (j + 0.5 + sd * 0.15) / per, i0 = Math.min(8, Math.floor(u * 9)), f = u * 9 - i0, p = [0, 1, 2].map(c => lerp(q[i0][c], q[i0 + 1][c], f)), t = norm(sub(q[i0 + 1], q[i0]));
          const d = norm([side[0] * sd + t[0] * 0.75, -0.22 - r() * 0.2 + t[1] * 0.6, side[2] * sd + t[2] * 0.75]), k2 = clamp(0.35 + r() * 0.5 - ring * 0.25, 0, 0.99), ao = lerp(0.62, 1, u);
          L.push({ p: p, d: d, n: [0, 1, 0], o: norm([dir[0] * 0.5, 1, dir[2] * 0.5]), s: (0.55 + 0.75 * Math.sin(Math.PI * Math.min(1, u * 0.85 + 0.16))), c: tone(k2).map(x => x * ao), f: 0.4 + u * 0.5 });
        }
      }
    } else {
      // the twigs that carry leaves, each as many as its share
      const thin = sp === "sugi" ? 0.0035 : 0.0042, T = N.filter(n => n.parent && n.r < thin && n.p[1] > S.bole * 0.9 && (sp !== "sugi" || n.limb));
      const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; T.forEach(n => { for (let c = 0; c < 3; c++) { lo[c] = Math.min(lo[c], n.p[c]); hi[c] = Math.max(hi[c], n.p[c]); } });
      const mid = [(lo[0] + hi[0]) / 2, lerp(lo[1], hi[1], sp === "keyaki" ? 0.42 : 0.35), (lo[2] + hi[2]) / 2], ext = [(hi[0] - lo[0]) / 2, (hi[1] - lo[1]) / 2, (hi[2] - lo[2]) / 2];
      const weight = T.map(n => n.kids.length ? 1 : 2.2), sum = weight.reduce((a, b) => a + b, 0) || 1; let carry = 0;
      T.forEach((n, ti) => {
        carry += weight[ti] / sum * want;
        const along = norm(sub(n.p, n.parent.p)), q = sub(n.p, mid), out = sp === "sugi" ? norm([n.p[0], 0.05, n.p[2]]) : norm([q[0] / ext[0], q[1] / ext[1], q[2] / ext[2]]);
        // how near the skin of the crown: the inside is in shade
        const e = sp === "sugi" ? clamp(Math.hypot(n.p[0], n.p[2]) / (0.19 * Math.pow(1.02 - n.p[1], 0.82) + 0.008), 0, 1) : clamp(Math.hypot(q[0] / ext[0], q[1] / ext[1], q[2] / ext[2]), 0, 1);
        while (carry >= 1) {
          carry -= 1;
          const spread = sp === "matsu" ? 0.016 : sp === "sugi" ? 0.014 : 0.024, j = [(r() - 0.5) * 2, (r() - 0.5) * 2, (r() - 0.5) * 2], u = r();
          const p = [lerp(n.parent.p[0], n.p[0], u) + j[0] * spread, lerp(n.parent.p[1], n.p[1], u) + j[1] * spread * 0.8, lerp(n.parent.p[2], n.p[2], u) + j[2] * spread];
          const a = r() * TAU, d = sp === "matsu" ? norm([j[0] * 0.55 + out[0] * 0.35, 1, j[2] * 0.55 + out[2] * 0.35]) : norm([along[0] * 0.5 + out[0] * 0.55 + Math.cos(a) * 0.75, along[1] * 0.3 - S.droop + (r() - 0.5) * 0.7, along[2] * 0.5 + out[2] * 0.55 + Math.sin(a) * 0.75]);
          const nr = S.shape === "blossom" ? out : norm([out[0] * 0.8 + j[0] * 0.5, out[1] * 0.5 + 0.75 + j[1] * 0.3, out[2] * 0.8 + j[2] * 0.5]);
          const high = clamp((p[1] - lo[1]) / (hi[1] - lo[1] + 1e-6), 0, 1), ao = S.shape === "blossom" ? lerp(0.66, 1, e) * lerp(0.86, 1, high) : lerp(0.34, 1, Math.pow(e, 1.5)) * lerp(0.72, 1, high), k = clamp(0.20 + 0.45 * high * e + (r() - 0.35) * 0.55, 0, 0.99);
          const o = sp === "matsu" ? norm([out[0] * 0.5, 1, out[2] * 0.5]) : norm([out[0], out[1] + 0.25, out[2]]);
          L.push({ p: p, d: d, n: nr, o: o, s: (0.78 + r() * 0.5) * (sp === "sugi" ? lerp(1.15, 0.5, Math.pow(high, 2)) : 1), c: tone(k).map(x => x * ao), f: clamp(0.35 + e * 0.3 + p[1] * 0.25, 0, 0.8) });
        }
      });
    }
    // shuffled, so any first part of them is spread over the whole tree
    const r2 = rng(77); for (let k = L.length - 1; k > 0; k--) { const j = Math.floor(r2() * (k + 1)), t = L[k]; L[k] = L[j]; L[j] = t; }
    const n = Math.min(L.length, S.n[lod]), g = lod ? Math.pow(L.length / n, S.shape === "blossom" ? 0.54 : lod === 1 ? 0.40 : 0.42) : 1;
    for (let k = 0; k < n; k++) leafAt(M, S, L[k], lod, g);
  }

  function pack(M, bark, sp) {
    const g = new THREE.BufferGeometry(), u8 = a => { const o = new Uint8Array(a.length); for (let i = 0; i < a.length; i++) o[i] = clamp(Math.round(a[i] * 255), 0, 255); return o; }, n8 = new Int8Array(M.count * 4);
    for (let i = 0; i < M.count; i++) for (let c = 0; c < 3; c++) n8[i * 4 + c] = clamp(Math.round(M.n[i * 3 + c] * 127), -127, 127);
    g.setAttribute("position", new THREE.Float32BufferAttribute(M.p, 3));
    g.setAttribute("normal", new THREE.BufferAttribute(n8, 4, true));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(M.t, 2));
    g.setAttribute("color", new THREE.BufferAttribute(u8(M.c.map(x => Math.sqrt(x))), 3, true));     // (square-rooted: eight bits are too few for the darks; the shader squares it)
    g.setAttribute("aLeaf", new THREE.BufferAttribute(u8(M.f), 2, true));
    g.setIndex(M.count > 65535 ? new THREE.Uint32BufferAttribute(M.i, 1) : new THREE.Uint16BufferAttribute(M.i, 1));
    g.computeBoundingSphere(); g.userData.tris = M.i.length / 3; g.userData.woodTris = bark / 3; g.userData.foliage = sp;
    return g;
  }

  // the tree: to a height of 1, standing on the origin. v is which of the species' trees it is
  F.geometry = function (sp, v, lod) {
    if (!SPECIES[sp]) sp = "keyaki"; v = (v || 0) % VARIANTS; lod = clamp(lod || 0, 0, 2);
    const key = sp + v + "." + lod; if (F.cache[key]) return F.cache[key];
    const S = SPECIES[sp], seed = 1009 * (Object.keys(SPECIES).indexOf(sp) + 1) + v * 7919, r = rng(seed), wk = sp + v;
    let N = F.cache["wood:" + wk]; if (!N) { N = grow(sp, S, r); thicken(sp, S, N); F.cache["wood:" + wk] = N; }
    const M = Mesh();
    wood(M, S, N, lod === 0 ? 0 : lod === 1 ? 0.0034 : 0.008, lod === 0 ? 1 : lod === 1 ? 2 : 4);
    const bark = M.i.length;
    leaves(sp, S, N, rng(seed + 5), M, lod);
    return (F.cache[key] = pack(M, bark, sp));
  };

  // a clipped shrub (azalea, box, a pot plant): a dark heart and a skin of leaves, r across and h high, standing on (x, y, z)
  F.shrubGeometry = function (v) {
    v = (v || 0) % 2; const key = "shrub" + v; if (F.cache[key]) return F.cache[key];
    const r = rng(501 + v), M = Mesh(), S = { leaf: [0.20, 0.12], shape: "leaf" }, white = [1, 1, 1];
    const rows = 5, seg = 9, grid = [];
    for (let j = 0; j <= rows; j++) { const b = j / rows * Math.PI / 2, row = []; for (let i = 0; i <= seg; i++) { const a = i / seg * TAU, o = [Math.cos(a) * Math.cos(b), Math.sin(b), Math.sin(a) * Math.cos(b)], k = 0.84; row.push(vert(M, [o[0] * k, o[1] * k, o[2] * k], o, leafU(0.5), 0.5, [0.24, 0.27, 0.22], 0, 1)); } grid.push(row); }
    for (let j = 0; j < rows; j++) for (let i = 0; i < seg; i++) M.i.push(grid[j][i], grid[j + 1][i], grid[j][i + 1], grid[j][i + 1], grid[j + 1][i], grid[j + 1][i + 1]);
    for (let k = 0; k < 330; k++) { const a = k * 2.39996, y = Math.pow((k + 0.5) / 330, 0.9), q = Math.sqrt(Math.max(0, 1 - y * y)), o = [Math.cos(a) * q, y, Math.sin(a) * q], t = r() * TAU, c = 0.62 + 0.45 * y * r() + 0.1;
      const side = norm(cross(o, [0.01, 1, 0.02])), up = cross(side, o), d = norm([side[0] * Math.cos(t) + up[0] * Math.sin(t) + o[0] * 0.55, side[1] * Math.cos(t) + up[1] * Math.sin(t) + o[1] * 0.55, side[2] * Math.cos(t) + up[2] * Math.sin(t) + o[2] * 0.55]);
      leafAt(M, S, { p: [o[0] * 0.86, o[1] * 0.86, o[2] * 0.86], d: d, n: o, o: o, s: 0.8 + r() * 0.5, c: white.map((w, i) => w * c * (i === 2 ? 0.9 : 1)), f: 0.3 }, 1, 1); }
    return (F.cache[key] = pack(M, M.i.length, "shrub"));
  };
  F.shrub = function (x, y, z, r, h, colour, v) {
    const m = new THREE.InstancedMesh(F.shrubGeometry(v), F.material(), 1);
    m.setMatrixAt(0, new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), (v || 0) * 2.1), new THREE.Vector3(r, h, r)));
    m.setColorAt(0, new THREE.Color(colour).convertSRGBToLinear()); m.customDepthMaterial = F.depth(); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; return m;
  };

  // ---- the surface: bark and leaf on one sheet, each with its colour, its relief and its roughness ------------------------------------------------
  function sheet() {
    if (F.maps) return F.maps;
    const W = 1024, H = 512, h = new Float32Array(W * H), tone = new Float32Array(W * H), rough = new Float32Array(W * H), solid = new Uint8Array(W * H).fill(255);
    const sn = Math.sin, hash = (x, y) => { const s = sn(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
    const noise = (x, y, px, py) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, a = f * f * (3 - 2 * f), b = g * g * (3 - 2 * g), m = (q, p) => ((q % p) + p) % p; return lerp(lerp(hash(m(i, px), m(j, py)), hash(m(i + 1, px), m(j, py)), a), lerp(hash(m(i, px), m(j + 1, py)), hash(m(i + 1, px), m(j + 1, py)), a), b); };
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x, v = y / H; let hh, t, ro;
      if (x < W / 2) {
        const k = Math.floor(x / 128), u = ((x % 128) / 128 - 0.06) / 0.88;
        if (k === 0) { const a = noise(u * 5, v * 14, 5, 14), b = noise(u * 16, v * 40, 16, 40); hh = a * 0.6 + b * 0.3; t = 0.80 + 0.26 * (a > 0.62 ? 1 : a) + 0.1 * b; ro = 0.9; }                       // zelkova: smooth, flaking in scales
        else if (k === 1) { const band = Math.pow(0.5 + 0.5 * sn(v * TAU * 22 + 2.4 * noise(u * 3, v * 9, 3, 9)), 6), b = noise(u * 9, v * 60, 9, 60); hh = 0.4 + band * 0.45 * (b > 0.35 ? 1 : 0.2) + b * 0.15; t = 0.84 + band * 0.22 + b * 0.08; ro = 0.72; }   // cherry: rings of lenticels
        else if (k === 2) { const a = Math.abs(noise(u * 4, v * 9, 4, 9) - 0.5) * 2, b = noise(u * 14, v * 30, 14, 30); hh = Math.min(1, a * 2.6) * 0.8 + b * 0.2; t = 0.52 + 0.5 * Math.min(1, a * 3) + b * 0.12; ro = 0.95; }   // pine: plates with dark cracks between
        else { const a = noise(u * 18, v * 4, 18, 4), b = noise(u * 34, v * 10, 34, 10); hh = a * 0.7 + b * 0.3; t = 0.66 + 0.42 * a + 0.12 * b; ro = 0.93; }                                                     // cedar: long strips
      } else if (x >= W * 0.75) {
        // a twig and its leaves: each face in a crown carries a dozen small leaves with daylight between them, so a tree is made of leaves the
        // size leaves are and not of a few thousand as long as an arm. The gaps are cut by the red of the roughness sheet, which nothing else reads
        const u = ((x - W * 0.75) / (W / 4) - 0.06) / 0.88 - 0.5, au = Math.abs(u), sd = u < 0 ? 0 : 1; let in0 = 0, q = 0, rib = 0;
        for (let k = 0; k < 8; k++) { const y0 = (k + sd * 0.5) / 8.4, a = 1.08 - 0.07 * k, dx = au, dy = (v - y0) * 1.9, t = (dx * sn(a) + dy * Math.cos(a)) / (0.52 - k * 0.018), n = Math.abs(dx * Math.cos(a) - dy * sn(a)), e = t > 0 && t < 1 ? 0.084 * Math.pow(sn(Math.PI * Math.pow(t, 0.72)), 0.8) : 0; if (e > 0 && n < e && 1 - n / e > in0) { in0 = 1 - n / e; q = hash(k * 3.1 + sd * 17, 4.7); rib = Math.exp(-n * n * 26000); } }
        const twig = au < 0.022 ? 1 : 0; solid[i] = in0 > 0 || twig ? 255 : 0;
        hh = twig ? 0.5 : 0.35 + 0.4 * Math.min(1, in0 * 1.6) - rib * 0.25; t = twig ? 0.72 : 0.80 + q * 0.26 + rib * 0.14; ro = 0.86;
      } else {
        // a leaf: the midrib, the side veins leaving it at an angle, a slight quilting between
        const u = ((x - W / 2) / (W / 4) - 0.06) / 0.88 - 0.5, au = Math.abs(u), rib = Math.exp(-au * au * 1800), vein = Math.pow(0.5 + 0.5 * Math.cos((v - au * 0.75) * TAU * 9), 14) * (1 - rib) * clamp(1 - au * 1.7, 0, 1);
        hh = 0.55 - rib * 0.35 - vein * 0.16 + 0.1 * noise(x / 22, y / 22, 999, 999); t = 0.93 + rib * 0.16 + vein * 0.09 + 0.07 * noise(x / 40, y / 40, 999, 999); ro = 0.86 + vein * 0.08;
      }
      h[i] = hh; tone[i] = t; rough[i] = ro;
    }
    const mk = (fill, srgb) => { const c = document.createElement("canvas"); c.width = W; c.height = H; const g = c.getContext("2d"), im = g.createImageData(W, H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y * W + x), q = fill(x, y, i), o = ((H - 1 - y) * W + x) * 4; im.data[o] = q[0]; im.data[o + 1] = q[1]; im.data[o + 2] = q[2]; im.data[o + 3] = 255; } g.putImageData(im, 0, 0);
      const t = new THREE.CanvasTexture(c); t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; if (srgb) t.encoding = THREE.sRGBEncoding; return t; };
    const at = (x, y) => h[((y + H) % H) * W + clamp(x, 0, W - 1)];
    return (F.maps = {
      map: mk((x, y, i) => { const q = clamp(Math.pow(tone[i] * 0.86, 1 / 2.2) * 255, 0, 255); return [q, q, q]; }, true),
      normal: mk((x, y) => { const k = x < W / 2 ? 5 : 3.2, n = norm([(at(x - 1, y) - at(x + 1, y)) * k, (at(x, y - 1) - at(x, y + 1)) * k, 1]); return [n[0] * 127 + 128, n[1] * 127 + 128, n[2] * 127 + 128]; }),
      rough: mk((x, y, i) => [solid[i], clamp(rough[i] * 255, 0, 255), 0])
    });
  }

  // ---- the wind and the light through a leaf ------------------------------------------------------------------------------------------------------
  const wind = () => (F.wind || (F.wind = { uWindTime: { value: 0 }, uWindDir: { value: new THREE.Vector2(0.8, 0.6) }, uWindStrength: { value: 1 } }));
  const SWAY_PARS = "attribute vec2 aLeaf;\nvarying float vLeaf;\nuniform float uWindTime, uWindStrength; uniform vec2 uWindDir;\n";
  const SWAY = `
#ifdef USE_INSTANCING
  {
    // the whole tree leans with the gust, the boughs follow late, each leaf shivers to itself; worked out in metres, then taken back into the tree
    vec3 fRoot = ( modelMatrix * instanceMatrix * vec4( 0.0, 0.0, 0.0, 1.0 ) ).xyz;
    vec3 fS = vec3( dot( instanceMatrix[ 0 ].xyz, instanceMatrix[ 0 ].xyz ), dot( instanceMatrix[ 1 ].xyz, instanceMatrix[ 1 ].xyz ), dot( instanceMatrix[ 2 ].xyz, instanceMatrix[ 2 ].xyz ) );
    float fH = sqrt( fS.y ), fx = aLeaf.x;
    float ph = dot( fRoot.xz, uWindDir ) * 0.075 - uWindTime * 1.7;
    float gust = 0.35 + 0.65 * ( 0.5 + 0.5 * sin( ph ) ) * ( 0.6 + 0.4 * sin( ph * 0.31 + 1.3 ) );
    vec3 q = position * fH;
    float sway = position.y * position.y * 0.012 * fH * gust * ( 1.0 + 0.35 * sin( uWindTime * 1.1 + fRoot.x ) );
    float bough = fx * fx * 0.10 * sin( uWindTime * 1.9 + q.x * 0.9 + q.z * 0.7 + fRoot.z ) * ( 0.4 + gust );
    vec3 fw = vec3( uWindDir.x, 0.0, uWindDir.y ) * ( sway + bough ) + vec3( 0.0, bough * 0.35, 0.0 );
    fw += vLeaf * ( 0.25 + gust ) * 0.020 * fx * vec3( sin( uWindTime * 7.1 + q.y * 9.0 + q.x * 5.0 ), sin( uWindTime * 8.3 + q.x * 11.0 ), sin( uWindTime * 6.7 + q.z * 9.0 ) );
    fw *= uWindStrength;
    mat3 fm = mat3( instanceMatrix );
    transformed += vec3( dot( fm[ 0 ], fw ), dot( fm[ 1 ], fw ), dot( fm[ 2 ], fw ) ) / fS;
  }
#endif
`;
  F.material = function () {
    const high = typeof gfx === "undefined" || gfx.high, k = high ? "std" : "lam"; if (!F.mats) F.mats = {}; if (F.mats[k]) return F.mats[k];
    const T = sheet(), o = { map: T.map, vertexColors: true, side: THREE.DoubleSide };
    const m = high ? new THREE.MeshStandardMaterial(Object.assign(o, { normalMap: T.normal, normalScale: new THREE.Vector2(0.7, 0.7), roughnessMap: T.rough, roughness: 1, metalness: 0, envMapIntensity: 0.45 })) : new THREE.MeshLambertMaterial(o);
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, wind(), { uSunV: F.sunV || (F.sunV = { value: new THREE.Vector3(0, 1, 0) }), uSunC: F.sunC || (F.sunC = { value: new THREE.Color(0, 0, 0) }) });
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\n" + SWAY_PARS)
        .replace("#include <color_vertex>", "vLeaf = aLeaf.y;\nvColor.xyz = color * color;\n#ifdef USE_INSTANCING_COLOR\nvColor.xyz *= mix( vec3( 1.0 ), instanceColor, vLeaf );\n#endif")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\n" + SWAY);
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vLeaf; uniform vec3 uSunV, uSunC;");
      if (!high) sh.fragmentShader = sh.fragmentShader.replace(/\( gl_FrontFacing \)/g, "( gl_FrontFacing || vLeaf > 0.5 )");      // (the same for the cheap light: the underside of a leaf is not black)
      if (high) sh.fragmentShader = sh.fragmentShader
        .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nif ( texelRoughness.r < 0.33 ) discard;")
        // (a leaf's normal leans the way the crown swells, whichever face of it you see: turning it over for the back would speckle the tree black. One that leans right away from you is brought
        // round to just short of edge on, or it would mirror the whole sky like a pane of glass and the shaded side of every tree would turn white)
        .replace("#include <normal_fragment_begin>", "#include <normal_fragment_begin>\nif ( vLeaf > 0.5 ) { normal = normalize( vNormal ); vec3 fV = normalize( vViewPosition ); normal = normalize( normal + fV * max( 0.0, 0.35 - dot( normal, fV ) ) ); geometryNormal = normal; }")
        // the sun behind a leaf comes through it, warmer than it went in
        .replace("#include <lights_fragment_end>", "#include <lights_fragment_end>\n{ float thru = pow( max( dot( - normalize( vViewPosition ), uSunV ), 0.0 ), 2.0 ) * 0.34 + 0.10 * max( - dot( normal, uSunV ), 0.0 ); reflectedLight.directDiffuse += vLeaf * thru * uSunC * diffuseColor.rgb * vec3( 1.10, 1.06, 0.60 ) * ( 1.0 - 0.6 * diffuseColor.r ); }");
    };
    m.customProgramCacheKey = () => "konto-foliage-" + k;
    m.userData.shared = true; m.userData.pbrDone = true;
    return (F.mats[k] = m);
  };
  F.depth = function () {
    if (F.depthMat) return F.depthMat;
    const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
    m.onBeforeCompile = sh => { Object.assign(sh.uniforms, wind()); sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\n" + SWAY_PARS).replace("#include <begin_vertex>", "#include <begin_vertex>\nvLeaf = aLeaf.y;\n" + SWAY); };
    m.customProgramCacheKey = () => "konto-foliage-depth"; m.userData.shared = true;
    return (F.depthMat = m);
  };

  // ---- the ring of models round the camera ----------------------------------------------------------------------------------------------------------
  // lod: metres to which a tree is drawn full, then lighter; reach: where the cards take over; most: how many of each size at once (the nearest win)
  const RING = F.ring = {
    low: { lod: [0, 30], reach: 85, most: [0, 26, 110], shadow: 0 },
    medium: { lod: [14, 55], reach: 150, most: [6, 60, 320], shadow: 50 },
    high: { lod: [28, 95], reach: 270, most: [16, 120, 900], shadow: 100 },
    ultra: { lod: [50, 150], reach: 420, most: [46, 260, 1900], shadow: 150 }
  };
  function ringFor() {
    try { if (window.GPU_GUARD && GPU_GUARD.legacy) return RING.low; if (window.GPU_GUARD && GPU_GUARD.on && gfx.tier !== "low") return RING.medium; } catch (e) { /* none */ }
    return RING[gfx.tier] || RING.high;
  }
  let root = null, lastAt = [1e9, 0, 1e9], lastDir = [0, 1], lastN = -1, clock = 0;
  const cand = [], m4 = new THREE.Matrix4(), dir = new THREE.Vector3();
  function slot(sp, v, lod, cap) {
    const k = sp + v + "." + lod; let s = F.rings[k];
    if (s && s.cap >= cap && s.mesh.material === F.material()) return s;
    const c = Math.max(8, s ? s.cap : 0, Math.ceil(cap * 1.5)), mesh = new THREE.InstancedMesh(F.geometry(sp, v, lod), F.material(), c);
    if (s) { root.remove(s.mesh); s.mesh.dispose(); }
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.instanceColor = new THREE.BufferAttribute(new Float32Array(c * 3).fill(1), 3); mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    mesh.count = 0; mesh.frustumCulled = false; mesh.receiveShadow = lod < 2; mesh.castShadow = false; mesh.customDepthMaterial = F.depth(); mesh.userData.noSizeCull = true; mesh.userData.foliageRing = k; mesh.raycast = () => {};
    root.add(mesh);
    return (F.rings[k] = { mesh: mesh, cap: c, n: 0 });
  }
  // the trees of one instanced card that stand within R of (x, z)
  function gather(card, sp, x, z, R, fx, fz) {
    const g = card.geometry, bs = g && g.boundingSphere, moved = card.parent && !card.parent.matrixWorld.equals(ID);
    if (bs && !moved && Math.hypot(bs.center.x - x, bs.center.z - z) > bs.radius + R) return;
    const a = card.instanceMatrix.array, n = card.count, W = card.matrixWorld.elements, R2 = R * R;
    for (let i = 0; i < n; i++) {
      const o = i * 16; let px = a[o + 12], pz = a[o + 14];
      if (moved) { const py = a[o + 13], qx = W[0] * px + W[4] * py + W[8] * pz + W[12]; pz = W[2] * px + W[6] * py + W[10] * pz + W[14]; px = qx; }
      const dx = px - x, dz = pz - z, d2 = dx * dx + dz * dz; if (d2 > R2) continue;
      cand.push({ d: Math.sqrt(d2), dx: dx, dz: dz, card: card, i: i, sp: sp, v: Math.abs(Math.floor(px * 7.3) * 31 + Math.floor(pz * 5.1)) % VARIANTS, moved: moved, behind: dx * fx + dz * fz < -0.25 * Math.sqrt(d2) });
    }
  }
  const ID = new THREE.Matrix4();
  const attached = (o, top) => { while (o) { if (!o.visible) return false; if (o === top) return true; o = o.parent; } return false; };
  F.cardOf = (mesh, sp) => { mesh.userData.foliageCard = sp; return mesh; };
  F.single = mesh => { F.singles.add(mesh); return mesh; };
  // cards: every instanced card mesh there is at the moment (the game's own lists of them)
  F.update = function (dt, scene, camera, cards, force) {
    if (!F.on || !scene || !camera) { F.near.value.w = 0; return; }
    clock += dt;
    if (F.windFrom) { const U = F.windFrom, w = wind(); w.uWindTime.value = U.uWindTime.value; w.uWindDir.value.copy(U.uWindDir.value); w.uWindStrength.value = U.uWindStrength.value; }
    if (F.lightFrom && F.sunV) { const L = F.lightFrom; F.sunV.value.copy(L.sunDir.value).transformDirection(camera.matrixWorldInverse); F.sunC.value.copy(L.sunCol.value); }
    const T = ringFor(), x = camera.position.x, y = camera.position.y, z = camera.position.z; camera.getWorldDirection(dir);
    const fl = Math.hypot(dir.x, dir.z), fx = fl > 0.2 ? dir.x / fl : 0, fz = fl > 0.2 ? dir.z / fl : 0;
    const moved = Math.hypot(x - lastAt[0], z - lastAt[2]) > Math.max(2.5, T.reach * 0.015) || Math.abs(y - lastAt[1]) > 12, turned = fx * lastDir[0] + fz * lastDir[1] < 0.94;
    if (!force && !moved && !(turned && clock > 0.1) && clock < 1.0) return;
    clock = 0; lastAt = [x, y, z]; lastDir = [fx, fz];
    if (!root || root.parent !== scene) { if (root && root.parent) root.parent.remove(root); if (!root) { root = new THREE.Group(); root.name = "foliage"; } scene.add(root); }
    cand.length = 0; const t0 = performance.now();
    // high over the ground no tree is near: the ring draws in, and is gone by the time a tree is a speck
    const up = typeof F.groundAt === "function" ? Math.max(0, y - F.groundAt(x, z)) : 0, reach = Math.sqrt(Math.max(0, T.reach * T.reach - up * up));
    if (reach > 20) cards(c => { const sp = c.userData.foliageCard; if (sp && c.parent && attached(c, scene)) gather(c, sp, x, z, reach, fx, fz); });
    F.singles.forEach(c => { if (attached(c, scene)) { c.userData.was = 1; if (reach > 20) gather(c, c.userData.foliageCard, x, z, reach, fx, fz); } else if (c.userData.was && !c.parent) F.singles.delete(c); });
    cand.sort((a, b) => a.d - b.d);
    let R = reach; const most = T.most[0] + T.most[1] + T.most[2];
    if (cand.length > most) { R = (cand[most - 1].d + cand[most].d) / 2; cand.length = most; }
    Object.keys(F.rings).forEach(k => { F.rings[k].n = 0; });
    const plan = {}, left = T.most.slice(); let tris = 0;
    cand.forEach(q => {
      const d = Math.hypot(q.d, up); let lod = d < T.lod[0] && left[0] > 0 ? 0 : d < T.lod[1] && left[1] > 0 ? 1 : 2; left[lod]--;
      if (q.behind && d > Math.max(40, T.shadow)) return;                     // behind you and throwing no shadow you can see
      const k = q.sp + q.v + "." + lod; (plan[k] || (plan[k] = { sp: q.sp, v: q.v, lod: lod, list: [] })).list.push(q);
    });
    Object.keys(plan).forEach(k => {
      const P = plan[k], s = slot(P.sp, P.v, P.lod, P.list.length), M = s.mesh.instanceMatrix.array, C = s.mesh.instanceColor.array; let cast = false;
      P.list.forEach((q, j) => {
        const a = q.card.instanceMatrix.array, o = q.i * 16, ic = q.card.instanceColor;
        if (q.moved) { m4.fromArray(a, o).premultiply(q.card.matrixWorld).toArray(M, j * 16); } else for (let e = 0; e < 16; e++) M[j * 16 + e] = a[o + e];
        if (ic) { C[j * 3] = ic.array[q.i * 3]; C[j * 3 + 1] = ic.array[q.i * 3 + 1]; C[j * 3 + 2] = ic.array[q.i * 3 + 2]; } else C[j * 3] = C[j * 3 + 1] = C[j * 3 + 2] = 1;
        if (q.d < T.shadow) cast = true;
      });
      s.n = P.list.length; s.mesh.castShadow = cast; s.mesh.instanceMatrix.needsUpdate = true; s.mesh.instanceColor.needsUpdate = true;
      tris += s.n * s.mesh.geometry.userData.tris;
    });
    Object.keys(F.rings).forEach(k => { const s = F.rings[k]; s.mesh.count = s.n; s.mesh.visible = s.n > 0; });
    F.near.value.set(x, 0, z, R);
    F.stats = { trees: cand.length, reach: Math.round(R), full: T.most[0] - left[0], lighter: T.most[1] - left[1], triangles: Math.round(tris), ms: +(performance.now() - t0).toFixed(2) };
  };
  // built behind the loading screen, so the first wood you walk into does not stop the game
  F.warm = function (species) { if (!F.on) return; const t0 = performance.now(); (species || ["keyaki", "sakura", "matsu", "sugi", "momiji"]).forEach(sp => { for (let v = 0; v < VARIANTS; v++) for (let l = ringFor().most[0] ? 0 : 1; l < 3; l++) F.geometry(sp, v, l); }); sheet(); console.log("[Foliage] trees grown in " + Math.round(performance.now() - t0) + " ms"); };
  F.report = () => Object.assign({ version: F.version, on: F.on, models: Object.keys(F.cache).filter(k => F.cache[k].userData).map(k => k + ":" + F.cache[k].userData.tris).join(" ") }, F.stats);
})();
