// The trees (Web/game/foliage.js) without a browser: every species grows at every size, sound and inside its budget, and the ring takes exactly
// the trees near the camera out of the planting. node Game/tools/foliage-test.mjs
import fs from "fs"; import path from "path"; import vm from "vm"; import { fileURLToPath } from "url";
const here = path.dirname(fileURLToPath(import.meta.url)), box = { console, performance, location: { search: "" }, gfx: { high: false, tier: "high" } };
box.document = { createElement: () => ({ getContext: () => ({ createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }), putImageData() {} }) }) }; box.window = box.self = box.globalThis = box; vm.createContext(box);
for (const f of ["../vendor/three.min.js", "../../Web/game/foliage.js"]) vm.runInContext(fs.readFileSync(path.join(here, f), "utf8"), box);
const { THREE, FOLIAGE: F } = box; let bad = 0; const ok = (c, what) => { if (!c) { bad++; console.log("FAIL", what); } };
const MAX = [72000, 26000, 9000];
for (const sp of Object.keys(F.species)) for (let v = 0; v < F.variants; v++) { let last = 1e9;
  for (let l = 0; l < 3; l++) { const g = F.geometry(sp, v, l), p = g.attributes.position, n = g.attributes.normal, t = g.userData.tris, name = `${sp} ${v} size ${l}`; let lo = 1e9, hi = -1e9, w = 0, sound = true;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); if (!isFinite(x + y + z) || !(Math.abs(n.getX(i)) + Math.abs(n.getY(i)) + Math.abs(n.getZ(i)) > 20)) sound = false; lo = Math.min(lo, y); hi = Math.max(hi, y); w = Math.max(w, Math.hypot(x, z)); }
    ok(sound, name + ": a broken position or normal"); ok(lo > -0.05 && lo < 0.01 && hi > 0.85 && hi < 1.16, `${name}: stands ${lo.toFixed(2)}..${hi.toFixed(2)}`); ok(w < 0.8, `${name}: ${w.toFixed(2)} wide`);
    ok(t <= MAX[l] && t < last, `${name}: ${t} triangles`); ok(g.userData.woodTris > 0 && t - g.userData.woodTris > 300, name + ": no wood or no leaves"); last = t; if (!v) console.log(name, t); } }
// the ring: 1,600 trees on a grid, the camera in the middle
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(); cam.position.set(0, 2, 0); cam.updateMatrixWorld();
const card = F.cardOf(new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial(), 1600), "keyaki"); let k = 0;
for (let i = -20; i < 20; i++) for (let j = -20; j < 20; j++) card.setMatrixAt(k++, new THREE.Matrix4().compose(new THREE.Vector3(i * 30 + 7, 0, j * 30 + 4), new THREE.Quaternion(), new THREE.Vector3(10, 10, 10)));
card.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 900); scene.add(card); scene.updateMatrixWorld();
const step = () => { F.update(2, scene, cam, fn => fn(card), true); const N = F.near.value; let near = 0; for (let i = 0; i < 1600; i++) { const e = card.instanceMatrix.array; if (Math.hypot(e[i * 16 + 12] - N.x, e[i * 16 + 14] - N.z) < N.w) near++; } return near; };
let near = step(); ok(near > 50 && near === F.stats.trees, `ring: ${near} cards folded, ${F.stats.trees} trees taken`);
const drawn = Object.values(F.rings).reduce((s, r) => s + r.mesh.count, 0); ok(drawn > 0 && drawn <= near, "ring: drawn " + drawn);
F.ring.high.most = [2, 5, 20]; near = step(); ok(near === 27 && F.stats.trees === 27, `a full ring draws in: ${near}`);
cam.position.y = 400; cam.updateMatrixWorld(); F.groundAt = () => 0; near = step(); ok(near === 0 && F.stats.trees === 0, "high in the air there is no ring");
cam.position.y = 2; cam.updateMatrixWorld(); card.visible = false; F.update(2, scene, cam, fn => fn(card), true); ok(F.stats.trees === 0, "hidden planting is left alone");
console.log(bad ? bad + " failed" : "foliage-test: all passed"); process.exit(bad ? 1 : 0);
