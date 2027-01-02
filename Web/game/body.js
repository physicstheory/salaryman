// Everybody's own build (window.BODY; off ?body=0). The cast came with two skeletons: every man was the same man and every woman the same
// woman, and the men's legs were short for their height (hip joint at 49% of it; people are nearer 51 to 53%). Here each person gets their own
// stature, leg length, shoulders, arms and head size from their seed, set on the bones of their own figure, so clothes and moves follow. The flesh
// on those bones (slim, ordinary, heavy) is npc-look.js's buildGeo, which also gives Seiko his.
//   BODY.frame(figure, seed, age)     a figure from pplFigure
//   BODY.seiko()                      Seiko, after a change of clothes: slim, long in the leg, square in the shoulder
(function () {
  const B = window.BODY = { version: "1", on: !/[?&]body=0\b/.test(location.search), SEIKO: { leg: 1.1, torso: 0.975, shoulder: 0.99, arm: 1.02, head: 0.965 } };
  if (!B.on || typeof THREE === "undefined") { B.on = false; return; }
  const LEG = ["L_Calf", "R_Calf", "L_Foot", "R_Foot"], TORSO = ["Spine1", "Spine2", "Neck"], SHOULDER = ["L_UpperArm", "R_UpperArm"], ARM = ["L_Forearm", "R_Forearm", "L_Hand", "R_Hand"];
  // moves the joints; gives back how much higher the hips stand and how much taller the figure is, in the model's own metres
  B.apply = function (root, P) {
    const b = {}; root.traverse(o => { if (o.isBone && o.name.startsWith("Bip01_")) { const n = o.name.slice(6); if (!b[n]) b[n] = o; } });
    if (!b.L_Calf || !b.Spine1 || !b.L_UpperArm) return null;
    const len = l => l.reduce((a, n) => a + (b[n] ? b[n].position.length() : 0), 0), set = (l, k) => l.forEach(n => { if (b[n]) b[n].position.multiplyScalar(k); });
    const hip = len(["L_Calf", "L_Foot"]) * (P.leg - 1), up = len(TORSO) * (P.torso - 1);
    set(LEG, P.leg); set(TORSO, P.torso); set(SHOULDER, P.shoulder); set(ARM, P.arm); if (b.Head) b.Head.scale.setScalar(P.head);
    return { hip, tall: hip + up + 0.22 * (P.head - 1) };
  };
  const rng = s => () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  B.plan = function (seed, female, age) {
    const r = rng((seed ^ 0x2c1b3c6d) >>> 0), n = s => { for (let i = 0; i < 1; i++) r(); return (r() + r() + r() - 1.5) / 1.5 * s; }, old = Math.max(0, Math.min(1, ((age || 40) - 62) / 20));
    return { leg: (female ? 1.005 : 1.085) + n(0.055), torso: (female ? 1 : 0.975) + n(0.03) - old * 0.025, shoulder: (female ? 1 : 0.95) + n(0.075), arm: (female ? 1 : 1.01) + n(0.03), head: 0.98 + n(0.03), stature: 1 + n(0.055) - old * 0.03 };
  };
  B.frame = function (f, seed, age) {
    const w = f && f.holder && f.holder.children[0]; if (!w || f.frame) return f;
    const P = B.plan(seed >>> 0, !!f.female, age), got = B.apply(f.body, P); if (!got) return f;
    const k = P.stature / (1 + got.tall / 1.78); w.scale.multiplyScalar(k); w.position.y *= k;      // as tall as they were meant to be, give or take their own few centimetres
    f.lift = got.hip; f.body.position.y += got.hip; f.frame = P; return f;
  };
  B.seiko = function () {
    const h = player.glb, root = h && h.children[0]; if (!root || root.userData.frame) return;
    const P = B.SEIKO, got = B.apply(root, P); if (!got) return; root.userData.frame = P;
    const k = 1 / (1 + got.tall / 1.78), s = root.scale.x * k; root.scale.setScalar(s); root.position.multiplyScalar(k);
    root.children[0].position.y += got.hip;
    if (window.NPC_LOOK && NPC_LOOK.slim) try { NPC_LOOK.slim(root); } catch (e) { console.warn("[Body] Seiko keeps his old figure:", e); }
  };
})();
