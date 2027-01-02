// How people move (window.MOTION; off ?motion=0, which brings back the three old clips).
//
// Every person in the game used to share one walk, one run and one idle, borrowed from another skeleton: no head, no fingers, and feet that
// slid. Now they move on motion capture made for their own skeletons (people/real/motion.json + motion.bin, Microsoft Rocketbox, MIT; built by
// Tools/characters/build_motion.cjs). What this file does with it:
//   - each person has their own walk, way of standing, of talking and of sitting, from their seed;
//   - steps are timed to the ground really covered, measured from where the figure is from one frame to the next, so feet stay where they are
//     put down, and somebody held up stands still instead of marching on the spot;
//   - poses that only exist in code (arms folded, a bow, a broom) are laid over a breathing, shifting body (living());
//   - Seiko's pace goes smoothly from a stroll to a sprint, foot for foot, through six gaits;
//   - passers-by close to Seiko glance at him.
// A figure is what pplFigure returns. Clips that travel carry naturalSpeed: metres a second at the height people are drawn.
(function () {
  const M = window.MOTION = { version: "1", ready: null, clips: null, on: !/[?&]motion=0\b/.test(location.search), stats: { figures: 0, halts: 0 } };
  if (!M.on || typeof THREE === "undefined") { M.on = false; return; }
  const Q4 = THREE.Quaternion, V3 = THREE.Vector3, clamp1 = (v, a, b) => v < a ? a : v > b ? b : v, LEG = /Thigh|Calf|Foot|Toe/, ARM = /Clavicle|Arm|arm|Hand/;
  const SIT = { sit: 1, sitphone: 1, doze: 1, dine: 1 }, LOOPS = { idle: 1, walk: 1, run: 1, chatting: 1, listen: 1, phone: 1, text: 1, sit: 1 };
  const BIP = new Q4(-0.5, -0.5, -0.5, 0.5), DRAWN = 0.96;       // the cast's rest turn at the root; the size people are drawn at, against life

  // ---------------------------------------------------------------- reading the clips
  function decode(c, bin) {
    const tracks = c.tracks.map(([bone, n, ta, qa]) => {
      const T = new Uint16Array(bin, ta, n), times = new Float32Array(n); for (let i = 0; i < n; i++) times[i] = T[i] / 65535 * c.dur;
      if (bone === "Bip01.p") return new THREE.VectorKeyframeTrack("Bip01.position", times, new Float32Array(bin.slice(qa, qa + n * 12)));
      const S = new Int16Array(bin, qa, n * 4), v = new Float32Array(n * 4); for (let i = 0; i < n * 4; i++) v[i] = S[i] / 32767;
      for (let i = 0; i < n * 4; i += 4) { const l = Math.hypot(v[i], v[i + 1], v[i + 2], v[i + 3]); for (let j = 0; j < 4; j++) v[i + j] /= l; }
      return new THREE.QuaternionKeyframeTrack(bone + ".quaternion", times, v);
    });
    const a = new THREE.AnimationClip(c.name, c.dur, tracks); a.naturalSpeed = c.speed * DRAWN; a.kind = c.kind; a.female = c.female; return a;
  }
  M.load = function (dir) {
    return M.ready || (M.ready = Promise.all([fetch(dir + "motion.json").then(r => { if (!r.ok) throw new Error("motion.json " + r.status); return r.json(); }), fetch(dir + "motion.bin").then(r => { if (!r.ok) throw new Error("motion.bin " + r.status); return r.arrayBuffer(); })])
      .then(([ix, bin]) => { const S = { true: {}, false: {} }; ix.clips.forEach(c => { const k = S[c.female]; (k[c.kind] = k[c.kind] || []).push(decode(c, bin)); }); for (const g in S) for (const k of ["walk", "run"]) S[g][k].sort((a, b) => a.naturalSpeed - b.naturalSpeed); M.clips = S; return true; })
      .catch(e => { console.warn("[Motion] people keep the old clips:", e); M.on = false; return false; }));
  };

  // ---------------------------------------------------------------- poses made in code, on a living body
  const sampler = clip => { const m = new Map(); clip.tracks.forEach(t => { const it = t.createInterpolant(); m.set(t.name, x => it.evaluate(x)); }); return m; };
  // clip: a pose or move already turned onto this skeleton; rest: the same for no pose at all. What the pose changes is kept (small turns are
  // added to what the body is doing, big ones replace it) and everything else comes from the capture: weight, breath, head, fingers.
  M.living = function (name, clip, rest, female, atRest) {
    const set = M.clips[!!female], sits = !!SIT[name], base = sits ? set.sit[0] : set.breathe[0], B = sampler(base), C = sampler(clip), R0 = sampler(rest);
    const still = clip.tracks.every(t => { const n = t.getValueSize(), v = t.values; for (let i = n; i < v.length; i++) if (Math.abs(v[i] - v[i % n]) > 1e-4) return false; return true; });
    const dur = still ? Math.min(base.duration, 6) : clip.duration, N = Math.max(2, Math.round(dur * (still ? 8 : 15))), times = []; for (let i = 0; i <= N; i++) times.push(dur * i / N);
    const q = new Q4(), r = new Q4(), r0 = new Q4(), d = new Q4(), out = [], get = (S, n, t, to) => { const f = S.get(n + ".quaternion"); return f ? to.fromArray(f(t)) : null; };
    let legs = false; for (const t of clip.tracks) if (LEG.test(t.name) && /quaternion/.test(t.name)) { const b = t.name.slice(0, -11); for (let i = 0; i < t.times.length && !legs; i += 4) if (get(C, b, t.times[i], r).angleTo(get(R0, b, 0, r0)) > 0.06) legs = true; }
    // a capture longer than the pose is used for its first seconds, there and back, so that the loop closes
    const bt = t => still ? (dur < base.duration - 0.01 ? dur * 0.5 * (1 - Math.cos(t / dur * Math.PI * 2)) : t) : t % base.duration;
    const bones = new Set(base.tracks.map(t => t.name).filter(n => /quaternion/.test(n)).map(n => n.slice(0, -11)));
    for (const b of bones) {
      if (b === "Bip01" && legs) continue;
      const has = C.has(b + ".quaternion"), leg = LEG.test(b), soft = /Spine|Neck|Head/.test(b), v = [];
      for (const t of times) {
        get(B, b, bt(t), q);
        if (b === "Bip01_Pelvis" && legs) { if (has) get(C, b, Math.min(t, clip.duration * 0.9999), q); }
        else if (has && !(leg && !legs) && !(name === "sit" && !leg && b !== "Bip01_Pelvis") && b !== "Bip01_Pelvis") {
          get(C, b, Math.min(t, clip.duration * 0.9999), r); get(R0, b, 0, r0); d.copy(r0).invert().multiply(r);
          const a = 2 * Math.acos(Math.min(1, Math.abs(d.w))); q.multiply(d); if (!soft) q.slerp(r, leg ? 1 : clamp1((a - 0.06) / 0.5, 0, 1));
        }
        // seated or crouched, the hips are the pose's: the back keeps the lean it had in the capture
        if (b === "Bip01_Spine" && legs) { const p = get(C, "Bip01_Pelvis", Math.min(t, clip.duration * 0.9999), r) ? r.clone() : atRest.pelvis.clone(); get(B, "Bip01", bt(t), r0); q.premultiply(atRest.pelvis).premultiply(r0).premultiply(d.copy(BIP).invert()).premultiply(p.invert()); }
        const n = v.length; if (n && v[n - 4] * q.x + v[n - 3] * q.y + v[n - 2] * q.z + v[n - 1] * q.w < 0) q.set(-q.x, -q.y, -q.z, -q.w); v.push(q.x, q.y, q.z, q.w);
      }
      let same = true; for (let i = 4; i < v.length && same; i++) if (Math.abs(v[i] - v[i % 4]) > 0.002) same = false;
      out.push(new THREE.QuaternionKeyframeTrack(b + ".quaternion", same ? [0] : times, same ? v.slice(0, 4) : v));
    }
    clip.tracks.forEach(t => { if (/position$/.test(t.name) && legs) out.push(t); });
    if (!legs) { const f = B.get("Bip01.position"), v = []; times.forEach(t => v.push(...f(bt(t)))); out.push(new THREE.VectorKeyframeTrack("Bip01.position", times, v)); }
    return new THREE.AnimationClip(name, dur, out);
  };

  // Arms that have a place to be, worked out by reach: each wrist is put where it goes (metres across, up and forward of the middle of the
  // shoulders), elbows down, and the arm follows. Arms crossed; and eating: one hand at the bowl, the other going from it to the mouth.
  const REACH = {
    folded: [{ t: 0, L: [[-0.10, -0.245, 0.185], [-0.1, 0.01, -0.035]], R: [[0.07, -0.215, 0.235], [0.1, 0.03, -0.03]] }],
    dine: [0, 0.5, 0.64, 0.76, 0.92, 1].map((t, i) => i === 2 || i === 3 ? { t, L: [[0.13, -0.33, 0.30], [-0.07, 0, 0.07]], R: [[-0.12, -0.05, 0.25], [0.09, 0.03, 0.0]] } : { t, L: [[0.13, -0.34, 0.31], [-0.07, 0, 0.07]], R: [[-0.13, -0.28, 0.32], [0.06, -0.03, 0.08]] })
  };
  const _w = b => b.getWorldPosition(new V3());
  function reach(clip, root, B, poses) {
    const names = ["L_UpperArm", "L_Forearm", "L_Hand", "R_UpperArm", "R_Forearm", "R_Hand"], keep = new Map(), par = root.parent; if (par) par.remove(root);
    clip.tracks.forEach(t => { const n = t.name.split("."), b = B[n[0]]; if (!b) return; if (!keep.has(b)) keep.set(b, [b.quaternion.clone(), b.position.clone()]); if (n[1] === "quaternion") b.quaternion.fromArray(t.values, 0); else b.position.fromArray(t.values, 0); });
    root.updateMatrixWorld(true);
    const aim = (b, c, to) => { const p = _w(b), q = new Q4().setFromUnitVectors(_w(c).sub(p).normalize(), to.clone().sub(p).normalize()), P = b.parent.getWorldQuaternion(new Q4()); b.quaternion.copy(P.clone().invert().multiply(q).multiply(P).multiply(b.quaternion)); b.updateMatrixWorld(true); };
    const mid = _w(B.Bip01_L_UpperArm).add(_w(B.Bip01_R_UpperArm)).multiplyScalar(0.5);
    const arm = (s, wrist, hand) => { const U = B["Bip01_" + s + "_UpperArm"], F = B["Bip01_" + s + "_Forearm"], H = B["Bip01_" + s + "_Hand"], S0 = _w(U), a = S0.distanceTo(_w(F)), b = _w(F).distanceTo(_w(H)), T = mid.clone().add(wrist), d = T.clone().sub(S0), D = Math.min(d.length(), (a + b) * 0.97); d.normalize();
      const c = (a * a + D * D - b * b) / (2 * D), pole = new V3(Math.sign(S0.x - mid.x) * 0.45, -1, -0.1); pole.addScaledVector(d, -pole.dot(d)).normalize(); aim(U, F, S0.clone().addScaledVector(d, c).addScaledVector(pole, Math.sqrt(Math.max(0, a * a - c * c)))); aim(F, H, T);
      const fin = B["Bip01_" + s + "_Finger2"]; if (fin) aim(H, fin, _w(H).add(hand)); };
    const side = Math.sign(_w(B.Bip01_L_UpperArm).x - mid.x) || 1;
    const at = poses.map(q => { for (const k of ["L", "R"]) { const [w, h] = q[k]; arm(k, new V3(side * w[0], w[1], w[2]), new V3(side * h[0], h[1], h[2])); } return names.map(n => B["Bip01_" + n].quaternion.clone()); });
    at.forEach((l, i) => { if (i) l.forEach((q, n) => { const o = at[i - 1][n]; if (o.dot(q) < 0) q.set(-q.x, -q.y, -q.z, -q.w); }); });
    const got = new Map(names.map((n, i) => ["Bip01_" + n + ".quaternion", at.flatMap(l => l[i].toArray())])), times = poses.map(q => q.t * clip.duration); keep.forEach((v, b) => { b.quaternion.copy(v[0]); b.position.copy(v[1]); }); if (par) par.add(root); root.updateMatrixWorld(true);
    clip.tracks = clip.tracks.map(t => got.has(t.name) ? new THREE.QuaternionKeyframeTrack(t.name, times, got.get(t.name)) : t); return clip;
  }

  // The clips of one body: retarget(clip) turns an old pose onto it. Bodies of a sex share a skeleton, so this is worked out once for each.
  const sets = new Map();
  M.clipsFor = function (e, old, retarget, bones, key) {
    if (!M.clips) return null;
    const k = (key || "") + !!e.female; if (sets.has(k)) return Object.assign({}, sets.get(k));
    const S = M.clips[!!e.female], out = {}, rest = retarget(new THREE.AnimationClip("rest", 0.1, [])), atRest = { pelvis: bones.Bip01_Pelvis.quaternion.clone() };
    Object.keys(old).forEach(n => { if (n === "walk" || n === "run" || n === "idle") return; out[n] = M.living(n, retarget(old[n]), rest, e.female, atRest); });
    if (e.root) for (const n in REACH) if (out[n]) { reach(out[n], e.root, bones, REACH[n]); if (n === "dine") out[n].kind = "sit"; }          // (not all in step)
    Object.keys(S).forEach(n => { if (n !== "sit" && !(key && n === "wave" && out.wave)) out[n] = S[n][0]; });
    out.walk = S.walk.find(c => /walk_neutral$/.test(c.name)) || S.walk[0]; out.run = S.run.find(c => /run_neutral$/.test(c.name)) || S.run[0];
    sets.set(k, out); return Object.assign({}, out);
  };

  // ---------------------------------------------------------------- one person's own way of moving
  const pick = (l, n) => l[(n >>> 0) % l.length];
  M.person = function (f, seed, age) {
    if (!M.clips || !f || !f.acts || !f.acts.walk) return f;
    const S = M.clips[!!f.female], act = (k, c) => { f.acts[k] = f.mixer.clipAction(c); }, h = Math.imul((seed >>> 0) ^ 0x5bd1e995, 2654435761) >>> 0;
    // a few walks each, so that whatever pace the street sets there is one that suits it
    const easy = S.walk.filter(c => c.naturalSpeed < 1.02), brisk = S.walk.filter(c => c.naturalSpeed >= 1.02);
    f.gaits = age > 62 ? easy.concat(brisk[0]) : [pick(easy, h >>> 3), pick(brisk, h >>> 5), pick(brisk, h >>> 9)];
    act("walk", f.gaits[1]); act("idle", pick(S.idle, h >>> 7)); act("chatting", pick(S.chatting, h >>> 11));
    f.stride = f.holder.children[0].scale.y * (f.frame ? f.frame.leg : 1) / DRAWN;                // a step is as long as the legs that take it
    f.mixer.figure = f; f.phase = (h % 997) / 997; M.stats.figures++; follow(f); return f;
  };
  const was = { x: 0, z: 0 };
  // steps follow the ground: how far has this figure really gone since its last frame?
  function follow(f) {
    const mx = f.mixer, up = mx.update, S = { x: 0, z: 0, v: -1, slow: 0, moved: false }, head = { b: null, base: new Q4(), w: 0 };
    f.body.traverse(o => { if (o.isBone && o.name === "Bip01_Head") head.b = o; });
    mx.update = function (dt) {
      const p = mx.figure, h = f.holder.position, c = p && p.cur && p.cur.getClip();
      if (p && dt > 0 && dt < 0.3) {
        was.x = S.x; was.z = S.z; const v = Math.hypot(h.x - was.x, h.z - was.z) / dt, go = p.clip === "walk" || p.clip === "run";
        if (go && v < 9 && S.v !== -1) {
          S.v += (v - S.v) * Math.min(1, dt * 9); if (v > 0.2) S.moved = true;
          if (p.halt) { if (S.v > 0.3) { p.halt = false; fade(p, p.acts[p.clip], 0.25); S.slow = 0; } }
          else if (S.moved && c && c.naturalSpeed) {
            p.cur.setEffectiveTimeScale(clamp1(S.v / (c.naturalSpeed * (f.stride || 1)), 0.35, 1.7));
            S.slow = S.v < 0.14 ? S.slow + dt : 0; if (S.slow > 0.15 && p.acts.idle) { p.halt = true; M.stats.halts++; fade(p, p.acts.idle, 0.3); }
          }
        } else if (!go) { S.v = 0; S.slow = 0; S.moved = false; } else if (S.v === -1) S.v = 0;
      }
      S.x = h.x; S.z = h.z;
      if (head.b && head.w > 0) head.b.quaternion.copy(head.base);
      const r = up.call(mx, dt); glance(f, head, dt); return r;
    };
  }
  // someone who passes close to Seiko turns their head to him for a moment (not if they are busy, and never past what a neck can do)
  const _a = new V3(), _b = new V3(), _q = new Q4(), _p = new Q4(), UP = new V3(0, 1, 0);
  function glance(f, H, dt) {
    if (!H.b || typeof player === "undefined" || !player.obj || !player.obj.visible || !dt) return;
    const p = f.mixer.figure, h = f.holder, dx = player.pos.x - h.position.x, dz = player.pos.z - h.position.z, d = dx * dx + dz * dz; let want = 0, a = 0;
    if (d < 30 && d > 0.3 && h.parent === scene && /^(walk|idle|chatting|listen|nod)$/.test(p.clip) && Math.abs(player.pos.y - h.position.y) < 2) {
      a = Math.atan2(dx, dz) - h.rotation.y; a = Math.atan2(Math.sin(a), Math.cos(a)); const s = Math.sin(clock * 0.7 + f.phase * 40);
      if (Math.abs(a) < 1.45 && (s > 0.1 || p.clip === "chatting")) want = 1;
    }
    if (!want && H.w < 0.01) { H.w = 0; return; }
    H.w += (want - H.w) * Math.min(1, dt * 3.5); if (want) H.a = clamp1(a, -0.95, 0.95); H.base.copy(H.b.quaternion);
    H.b.parent.getWorldQuaternion(_p); _q.setFromAxisAngle(UP, (H.a || 0) * H.w * 0.75); H.b.quaternion.premultiply(_p).premultiply(_q).premultiply(_p.invert());
  }
  function fade(f, a, secs) {
    if (!a || f.cur === a) return;
    a.enabled = true; a.stopFading(); a.setEffectiveWeight(1); a.setEffectiveTimeScale(1); if (!a.isRunning()) { a.reset(); a.play(); } if (LOOPS[a.getClip().kind] && a.time === 0) a.time = (f.phase || 0) * a.getClip().duration;
    if (f.cur) { f.cur.stopWarping(); if (secs > 0) { a.fadeIn(secs); f.cur.fadeOut(secs); } else f.cur.stop(); } f.cur = a;
  }
  M.play = function (f, name, secs, scale) {
    f.mixer.figure = f;
    if (f.clip === name) { if (scale !== undefined && !f.gaits && f.cur) f.cur.setEffectiveTimeScale(scale); return; }
    // the walk that suits the pace asked for (not while an umbrella holds the arm: npc-look.js keeps that walk)
    if (name === "walk" && f.gaits && scale && !(f.look && f.look.up)) { const v = scale * WALK_SPEED; let best = f.gaits[0], bd = 9; f.gaits.forEach(c => { const d = Math.abs(Math.log(v / c.naturalSpeed)); if (d < bd - 0.04) { bd = d; best = c; } }); f.acts.walk = f.mixer.clipAction(best); }
    const a = f.acts[name] || f.acts.idle; if (!a) return; const c = a.getClip(), first = !f.cur; f.clip = name; f.halt = false;
    if (a !== f.cur) { a.stopFading(); a.reset(); a.play(); a.time = (c.kind === "walk" || c.kind === "run") && !first ? 0 : LOOPS[c.kind] ? ((f.phase || 0) * 7.3 + Math.random() * 0.2) % 1 * c.duration : 0; fade(f, a, first ? 0 : secs || 0.25); }
    a.setEffectiveTimeScale(c.naturalSpeed ? clamp1((scale || 1) * (name === "run" && (scale || 1) < 1.2 ? c.naturalSpeed : WALK_SPEED) / c.naturalSpeed, 0.35, 1.7) : scale || 1);
  };

  // ---------------------------------------------------------------- Seiko: a stroll to a sprint without a seam
  const K = { G: null, mixer: null, W: new Map(), ph: 0, still: 0 };
  M.seiko = function (mixer) {
    const S = M.clips.false, by = n => S.walk.concat(S.run).find(c => c.name === "m_" + n), own = ["walk_slow_01", "walk_neutral", "run_slow_01", "run_neutral", "run_fast_01"].map(by).filter(Boolean).map(c => ({ c, v: c.naturalSpeed, T: c.duration, a: mixer.clipAction(c) }));
    own.forEach(g => { g.a.play(); g.a.setEffectiveTimeScale(0); g.a.setEffectiveWeight(0); }); K.G = own; K.mixer = mixer; K.W.clear(); K.fade = 0;
  };
  M.seikoPlay = function (name, secs) {
    const a = player.clips[name]; if (!a || player.clipName === name) return;
    player.clipName = name; player.action = a; K.fade = secs || 0;
    if (!K.G.some(g => g.a === a) && !(K.W.get(a) > 0.02)) { a.reset(); a.play(); a.setEffectiveTimeScale(1); if (name === "idle") a.time = Math.random() * a.getClip().duration; }
    if (!(secs > 0)) K.W.forEach((w, k) => K.W.set(k, 0));
  };
  M.seikoTick = function (dt) {
    const sp = Math.abs(player.speed) / (player.stride || 1), forced = player.forceClip && player.clips[player.forceClip], G = K.G, want = new Map();
    M.seikoPlay(forced ? player.forceClip : sp < 0.12 ? "idle" : sp < 2.05 ? "walk" : "run", forced ? 0.2 : sp < 0.12 ? 0.28 : 0.2);
    if (player.clipName !== "walk" && player.clipName !== "run") want.set(player.action, 1);
    else {
      let i = 0; while (i < G.length - 2 && sp > G[i + 1].v) i++; const A = G[i], B = G[i + 1], k = clamp1((sp - A.v) / (B.v - A.v), 0, 1);
      want.set(A.a, 1 - k); want.set(B.a, k); const stride = A.v * A.T * (1 - k) + B.v * B.T * k;
      K.ph += (player.back ? -1 : 1) * clamp1(sp / stride, 0.3, 2.4) * (player.jump > 0 ? dt * 0.3 : dt); K.ph -= Math.floor(K.ph);
    }
    const rate = K.fade > 0 ? Math.min(1, dt / K.fade * 1.6) : 1; want.forEach((w, a) => { if (!K.W.has(a)) K.W.set(a, 0); }); let sum = 0;
    K.W.forEach((w, a) => { const t = want.get(a) || 0; w += clamp1(t - w, -rate, rate); K.W.set(a, w); sum += w; });
    G.forEach(g => { g.a.time = K.ph * g.T; }); K.W.forEach((w, a) => { const gait = G.some(g => g.a === a); a.enabled = true; a.setEffectiveWeight(sum > 0 ? w / sum : 0); if (w <= 0 && !gait && !want.has(a)) { a.stop(); K.W.delete(a); } });
    player.mixer.update(dt);
  };

  // ---------------------------------------------------------------- the game
  if (typeof pplLoad !== "function" || typeof pplFigure !== "function") return;
  // His model can be in before the last of the page's scripts are, and the poses those add (shop-rooms.js: browsing, dining; talk.js: pointing,
  // eating) used to be lost when it was. So: wait for them all, then make the poses again from a body at rest.
  const whole = new Promise(r => { if (document.readyState !== "loading") r(); else document.addEventListener("DOMContentLoaded", () => r(), { once: true }); });
  function posesAgain() {
    try {
      peds.poses = pedPoseClips(peds.tpl); const t = cloneSkinned(peds.tpl), c = {}; addActionClips(t, new THREE.AnimationMixer(t), c);
      if (player.clips && player.mixer) Object.keys(c).forEach(n => { if (player.clips[n]) return; const a = player.mixer.clipAction(c[n].getClip()); a.loop = c[n].loop; a.clampWhenFinished = c[n].clampWhenFinished; player.clips[n] = a; });
    } catch (e) { console.warn("[Motion] some poses are missing:", e); }
  }
  const loadOrig = pplLoad; window.pplLoad = function () { const a = arguments; Promise.all([M.load("people/real/"), whole]).then(() => { posesAgain(); loadOrig.apply(this, a); }); };
  const playOrig = pedPlay; window.pedPlay = function (f, name, secs, scale) { if (!f || !f.acts) return; return M.clips && f.acts.breathe ? M.play(f, name, secs, scale) : playOrig(f, name, secs, scale); };
  const figOrig = pplFigure; window.pplFigure = function (e, h, o) { const f = figOrig.apply(this, arguments); if (!f) return f;
    // (somebody in the story is one person: always built the same)
    const named = o && o.look === false, seed = f.look ? f.look.seed : o && o.seed !== undefined ? o.seed : named ? [...String(e.name)].reduce((a, c) => Math.imul(a, 31) + c.charCodeAt(0) >>> 0, 7) : Math.random() * 4294967295, age = f.look ? f.look.age : 40;
    if (window.BODY && BODY.on) BODY.frame(f, seed, age); return M.clips ? M.person(f, seed, age) : f; };
  const pOrig = pplPlayer; window.pplPlayer = function () { const r = pOrig.apply(this, arguments); if (window.BODY && BODY.on) BODY.seiko(); if (K.G && player.glb) player.stride = player.glb.children[0].scale.y * (window.BODY && BODY.on ? BODY.SEIKO.leg : 1) / DRAWN; return r; };
  const sPlay = playSeikoClip, sTick = updateSeikoClip, mine = () => M.clips && K.G && player.mixer === K.mixer && player.clips && player.clips.breathe;
  window.playSeikoClip = function (n, s) { return mine() ? M.seikoPlay(n, s) : sPlay(n, s); };
  window.updateSeikoClip = function (dt) { return mine() ? M.seikoTick(dt) : sTick(dt); };
  M.report = () => Object.assign({ clips: M.clips && Object.keys(M.clips.false).length, sets: sets.size }, M.stats); setTimeout(() => { if (window.shigoto) window.shigoto.motion = M.report; }, 0);
})();
