#!/usr/bin/env node
// Builds Web/people/real/motion.bin + motion.json: how the people of Salary Man walk, run, stand, talk, phone and sit.
//
// Source: the motion capture that ships with Microsoft's Rocketbox avatar library (MIT licence, github.com/microsoft/Microsoft-Rocketbox,
// Assets/Animations). Our cast is Rocketbox, so the clips fit its skeletons bone for bone: hips, spine, neck, head and every finger.
//
//   npm i three@0.128 fflate   (anywhere; give that folder with --modules)
//   node Tools/characters/build_motion.cjs --rocketbox <checkout> --modules <folder>/node_modules [--out Web/people/real] [--all]
//
// What is done to each clip: the face bones are left out (the voices drive those); steps of a walk start on the left heel, so that two gaits
// can be blended foot for foot; the distance it travels is taken out and kept as its speed; keys that a straight turn would give anyway are
// dropped. Layout: motion.json lists clips { name, female, kind, dur, speed, tracks: [[bone, count, offset]...] }; at an offset in motion.bin
// are count times (uint16, 1/1000 of the clip) and count rotations (int16 x4). "Bip01.p" holds positions (float32 x3, metres) instead.
const fs = require("fs"), path = require("path"), vm = require("vm");
const arg = (k, d) => { const i = process.argv.indexOf("--" + k); return i < 0 ? d : process.argv[i + 1]; };
const SRC = path.join(arg("rocketbox"), "Assets/Animations"), MOD = arg("modules"), OUT = arg("out", path.resolve(__dirname, "../../Web/people/real")), ALL = process.argv.includes("--all");
global.window = global; global.self = global; global.document = { createElementNS: () => ({}), createElement: () => ({ getContext: () => null }) };
const THREE = global.THREE = Object.assign({}, require(path.join(MOD, "three/build/three.js"))); global.fflate = require(path.join(MOD, "fflate"));
for (const f of ["curves/NURBSUtils", "curves/NURBSCurve", "loaders/FBXLoader"]) vm.runInThisContext(fs.readFileSync(path.join(MOD, "three/examples/js", f + ".js"), "utf8"));
const load = f => { const b = fs.readFileSync(f); return new THREE.FBXLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), ""); };

// what goes in: [clip, kind]. Kinds with several clips are ways of doing the same thing; each person has their own (game/motion.js).
const PICK = require("./motion_clips.json");
const files = []; for (const d of fs.readdirSync(SRC)) for (const f of fs.readdirSync(path.join(SRC, d))) if (/\.max\.fbx$/.test(f)) files.push([f.replace(".max.fbx", ""), path.join(SRC, d, f)]);
const byName = new Map(files), want = ALL ? files.map(f => [f[0], f[0].slice(2)]) : Object.keys(PICK).flatMap(k => PICK[k].map(n => [n, k]));
const FACE = /Nub$|Footsteps|Eye|Lip|lip|Mouth|Cheek|Jaw|Masseter|Caninus|Nose|Tongue/, chunks = [], clips = []; let at = 0;
const put = buf => { const o = at; chunks.push(buf); at += buf.length; if (at & 3) { const p = Buffer.alloc(4 - (at & 3)); chunks.push(p); at += p.length; } return o; };
// the fewest keys that stay within tol radians of the whole track
function reduce(q, tol) {
  const n = q.length, keep = [0], t = new THREE.Quaternion(); let a = 0;
  while (a < n - 1) { let b = a + 1; for (let c = a + 2; c < n && c - a <= 60; c++) { let fine = true; for (let i = a + 1; i < c; i += Math.max(1, (c - a) >> 4)) { t.copy(q[a]).slerp(q[c], (i - a) / (c - a)); if (t.angleTo(q[i]) > tol) { fine = false; break; } } if (!fine) break; b = c; } keep.push(b); a = b; }
  return keep;
}
for (const [name, kind] of want) {
  const file = byName.get(name); if (!file) throw new Error("no such clip: " + name);
  const o = load(file), c = o.animations[0], bones = []; o.traverse(b => { if (b.isBone && !FACE.test(b.name)) bones.push(b); });
  const gait = /^._(walk|run)/.test(name), N = Math.round(c.duration * 30), mx = new THREE.AnimationMixer(o); mx.clipAction(c).play();
  const Q = new Map(bones.map(b => [b, []])), P = [], feet = [], v = new THREE.Vector3(), root = bones.find(b => b.name === "Bip01"), foot = bones.find(b => b.name === "Bip01_L_Foot");
  for (let i = 0; i <= N; i++) { mx.setTime(Math.min(c.duration * 0.99999, i / N * c.duration)); o.updateMatrixWorld(true); bones.forEach(b => Q.get(b).push(b.quaternion.clone())); P.push(root.position.clone().multiplyScalar(0.01)); foot.getWorldPosition(v); feet.push(v.z * 0.01); }
  const far = P[N].z - P[0].z, speed = far / c.duration; let first = 0;
  P.forEach((p, i) => { p.z -= far * i / N; feet[i] -= far * i / N; });
  if (gait) { let best = -9; for (let i = 0; i < N; i++) if (feet[i] - P[i].z > best) { best = feet[i] - P[i].z; first = i; } }
  let mz = 0, mxx = 0; for (let i = 0; i < N; i++) { mz += P[i].z / N; mxx += P[i].x / N; } P.forEach(p => { p.z -= mz; p.x -= mxx; });
  const turn = l => l.slice(first, N).concat(l.slice(0, first), [l[first].clone()]), tracks = [];
  const times = keep => { const b = Buffer.alloc(keep.length * 2); keep.forEach((k, i) => b.writeUInt16LE(Math.round(k / N * 65535), i * 2)); return b; };
  for (const b of bones) {
    const q = turn(Q.get(b)); q[N].copy(q[0]); for (let i = 1; i <= N; i++) if (q[i].dot(q[i - 1]) < 0) { q[i].x *= -1; q[i].y *= -1; q[i].z *= -1; q[i].w *= -1; }
    const fin = /Finger/.test(b.name); let keep = reduce(q, fin ? 0.06 : gait ? 0.006 : 0.011);
    if (fin && q.every(k => k.angleTo(q[0]) < 0.09)) keep = [0];
    const r = Buffer.alloc(keep.length * 8); keep.forEach((k, i) => q[k].toArray().forEach((x, j) => r.writeInt16LE(Math.round(Math.max(-1, Math.min(1, x)) * 32767), i * 8 + j * 2)));
    tracks.push([b.name, keep.length, put(times(keep)), put(r)]);
  }
  const p = turn(P), step = gait ? 1 : 5, keep = []; for (let i = 0; i < N; i += step) keep.push(i); keep.push(N); p[N].copy(p[0]);
  tracks.push(["Bip01.p", keep.length, put(times(keep)), put(Buffer.from(new Float32Array(keep.flatMap(k => p[k].toArray())).buffer))]);
  clips.push({ name, female: name[0] === "f", kind, dur: +c.duration.toFixed(4), speed: gait ? +speed.toFixed(3) : 0, tracks });
}
fs.writeFileSync(path.join(OUT, "motion.bin"), Buffer.concat(chunks));
fs.writeFileSync(path.join(OUT, "motion.json"), JSON.stringify({ source: "Microsoft Rocketbox motion capture (MIT), see LICENSE-Rocketbox.md; built by Tools/characters/build_motion.cjs", clips }));
console.log(clips.length + " clips, " + (at / 1e6).toFixed(2) + " MB, keys " + clips.reduce((a, c) => a + c.tracks.reduce((s, t) => s + t[1], 0), 0));
