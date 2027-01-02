// Wet ground is smooth: no grain in the reflections, no staircase round a dry patch, no palace moat in the streets. Takes a few seconds.
//   node Game/tools/wet-ground-test.mjs      (PLAYWRIGHT=<path> if it is not installed)
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
const here = path.dirname(fileURLToPath(import.meta.url)), root = path.resolve(here, "../..");
const read = f => fs.readFileSync(path.join(root, f), "utf8");
let chromium;
try { ({ chromium } = await import("playwright")); } catch (e) { const m = await import(process.env.PLAYWRIGHT || "playwright"); chromium = m.chromium || m.default.chromium; }
let bad = 0;
const ok = (what, yes, more) => { if (!yes) bad++; console.log((yes ? "PASS " : "FAIL ") + what + (more === undefined ? "" : "  " + JSON.stringify(more))); };

// ---- the moat's water lies in the moat: three.js turns the sheet the way toRectLocal (which the moat was dug by) turns the ground
const html = read("Web/konto.html");
{
  const fn = html.match(/function fromRectLocal\([\s\S]*?\n}/)[0], from = new Function(fn + "; return fromRectLocal;")();
  const mesh = html.match(/water\.rotation\.y = (-?)m\.yaw/), ring = html.match(/rot: (-?)m\.yaw \* Math\.PI \/ 180, inner: m\.inner/);
  const yaw = 62.3, t = (mesh && mesh[1] ? -1 : 1) * yaw * Math.PI / 180, w = from(430, 100, 0, 0, yaw);
  const x = 430 * Math.cos(t) + 100 * Math.sin(t), z = -430 * Math.sin(t) + 100 * Math.cos(t);
  ok("the moat water is turned with its moat", !!mesh && Math.hypot(x - w[0], z - w[1]) < 1e-6);
  ok("and so is the hole for the palace island", !!ring && ring[1] === "");
}

// ---- edge smoothing (fxSamples in konto.html): only where the graphics card can afford it
{
  const src = html.match(/function fxSamples\(w, h\) \{[\s\S]*?\n}/)[0];
  const n = (w, h, tier, guard, safe, slow) => new Function("fxMsaa", "gfx", "window", "GPU_GUARD", "GFX_SAFE", "KONTO_PERF", "w", "h", src + "; return fxSamples(w, h);")({ max: 4, off: false, force: undefined }, { tier },
    { GPU_GUARD: guard, GFX_SAFE: { level: safe }, KONTO_PERF: { noAO: slow } }, guard, { level: safe }, { noAO: slow }, w, h);
  const card = { on: false, legacy: false };
  const got = [n(1920, 1080, "high", card, 0, false), n(3840, 2160, "ultra", card, 0, false), n(5184, 2916, "ultra", card, 0, false), n(1920, 1080, "medium", card, 0, false),
    n(1440, 900, "high", { on: true }, 0, false), n(1440, 900, "high", { on: true, legacy: true }, 0, false), n(1920, 1080, "high", card, 1, false), n(1920, 1080, "high", card, 0, true)];
  ok("edge smoothing: 4 samples, 2 at 4K, none on weak or struggling graphics", got.join() === "4,2,0,0,0,0,0,0", got);
}

// ---- the shaders, on a made-up street: flat ground, a far wall of bright and dark stripes, a wet night
const browser = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const page = await browser.newPage();
await page.goto("about:blank");
await page.addScriptTag({ content: read("Game/vendor/three.min.js") });
await page.evaluate(() => { window.NEXTGEN = null; window.fxRender = undefined; });
await page.addScriptTag({ content: read("Web/game/nextgen.js") });
const r = await page.evaluate(() => {
  const T = THREE, W = 320, H = 180, g = NEXTGEN.glsl, out = {};
  const renderer = new T.WebGLRenderer(), errs = []; const ce = console.error; console.error = (...a) => { errs.push(a.join(" ").slice(0, 400)); };
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(60, W / H, 0.3, 500); cam.position.set(0, 1.8, 0); cam.lookAt(0, 1.2, -10); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
  const mat = f => new T.ShaderMaterial({ vertexShader: "varying vec3 p; void main(){ p = (modelMatrix * vec4(position,1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(p,1.); }", fragmentShader: "varying vec3 p; void main(){ " + f + " }" });
  const ground = new T.Mesh(new T.PlaneGeometry(400, 400), mat("gl_FragColor = vec4(vec3(.02),1.);")); ground.rotation.x = -Math.PI / 2; scene.add(ground);
  const wall = new T.Mesh(new T.BoxGeometry(60, 30, 1), mat("gl_FragColor = vec4(vec3(step(.5, fract(p.y * .25)) * 2.),1.);")); wall.position.set(0, 15, -22); scene.add(wall);
  const post = new T.Mesh(new T.BoxGeometry(0.4, 3, 0.4), mat("gl_FragColor = vec4(1.,.1,.1,1.);")); post.position.set(1.2, 1.5, -7); scene.add(post);
  const half = { minFilter: T.NearestFilter, magFilter: T.NearestFilter, type: T.HalfFloatType };
  const rt = new T.WebGLRenderTarget(W, H, half); rt.depthTexture = new T.DepthTexture(W, H); rt.depthTexture.type = T.UnsignedIntType;
  renderer.setRenderTarget(rt); renderer.render(scene, cam);
  const V = (...a) => ({ value: a.length === 1 ? a[0] : new T["Vector" + a.length](...a) }), inv = cam.matrixWorldInverse;
  const u = { tDiffuse: V(rt.texture), tDepth: V(rt.depthTexture), tRefl: V(null), tShade: V(null), tAdapt: V(null), uRRes: V(W, H), uRes: V(W, H), uSun: V(.5, .5), uSunCol: V(new T.Color(1, 1, 1)), uHaze: V(new T.Color(.5, .5, .5)), uSunDirW: V(0, 1, 0),
    uProj: V(cam.projectionMatrix), uProjInv: V(cam.projectionMatrixInverse), uViewInv: V(cam.matrixWorld), uEdge: V(0), uShN: V(1), uShK: V(1), uSteps: V(28), uDry: V(.045), uWet: V(1), uPuddles: V(.3), uPScale: V(.09), uShafts: V(0), uShaftN: V(12), uMie: V(0), uHorizon: V(0), uDay: V(0), uTime: V(0),
    uAdaptOn: V(0), uAdaptKey: V(.2), uAdaptMin: V(1), uAdaptMax: V(1), uAdaptPow: V(.5), uFar: V(500), uCloud: V(0), uKnee: V(2), uLampK: V(11), uLampAir: V(0), uLN: V(1), uLampCol: V(new T.Color(1, .8, .5)), uDownV: V(new T.Vector3(0, -1, 0).transformDirection(inv)),
    uL: { value: Array.from({ length: 14 }, () => new T.Vector4(0, 0, 0, 0)) } };
  const lamp = new T.Vector3(3, 6, -9).applyMatrix4(inv); u.uL.value[0].set(lamp.x, lamp.y, lamp.z, 1);
  const S = new T.Scene(), q = new T.Mesh(new T.PlaneGeometry(2, 2)); q.frustumCulled = false; S.add(q); const C = new T.Camera();
  const run = (frag, tex) => { const uu = Object.assign({}, u, tex ? { tRefl: V(tex) } : {}), t = new T.WebGLRenderTarget(W, H, Object.assign({}, half, { type: T.FloatType }));
    q.material = new T.ShaderMaterial({ uniforms: uu, vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }", fragmentShader: frag, depthTest: false, depthWrite: false });
    renderer.setRenderTarget(t); renderer.render(S, C); const b = new Float32Array(W * H * 4); renderer.readRenderTargetPixels(t, 0, 0, W, H, b); return { t, b }; };
  // grain: how far a pixel stands from the mean of its two neighbours either side, over the ground in the lower half
  const grain = b => { let s = 0, n = 0; for (let y = 6; y < 70; y++) for (let x = 6; x < W - 6; x++) { const i = (y * W + x) * 4; if (b[i + 3] <= 0 || b[i - 1] <= 0 || b[i + 7] <= 0) continue; s += Math.abs(b[i] - 0.5 * (b[i - 4] + b[i + 4])); n++; } return n ? s / n : -1; };
  const mean = b => { let s = 0, n = 0; for (let i = 0; i < 70 * W * 4; i += 4) if (b[i + 3] > 0) { s += b[i]; n++; } return n ? s / n : 0; };
  const raw = run(g.refl), smooth = run(g.smooth, raw.t.texture); out.rawGrain = grain(raw.b); out.grain = grain(smooth.b); out.rawMean = mean(raw.b); out.mean = mean(smooth.b);
  const sh = run(g.shade), shS = run(g.smooth, sh.t.texture); let lo = 1, hi = 0; for (let i = 0; i < 70 * W * 4; i += 4) if (shS.b[i + 3] > 0) { lo = Math.min(lo, shS.b[i]); hi = Math.max(hi, shS.b[i]); } out.shade = [lo, hi];
  u.tRefl.value = smooth.t.texture; u.tShade.value = shS.t.texture; const fin = run(g.main); out.finite = fin.b.every(Number.isFinite); out.lit = mean(fin.b);
  console.error = ce; out.errs = errs; return out;
});
await browser.close();
ok("every shader compiles", r.errs.length === 0, r.errs.slice(0, 2));
ok("the wet street reflects the wall", r.mean > 0.05, +r.mean.toFixed(3));
ok("smoothing keeps its brightness", Math.abs(r.mean - r.rawMean) < 0.1 * r.rawMean, [r.rawMean, r.mean].map(v => +v.toFixed(3)));
ok("and takes the grain out", r.grain >= 0 && r.grain < 0.35 * r.rawGrain, [r.rawGrain, r.grain].map(v => +v.toFixed(4)));
ok("the post throws a lamp shadow, and only the post", r.shade[0] < 0.5 && r.shade[1] > 0.95, r.shade.map(v => +v.toFixed(2)));
ok("the finished picture is sound", r.finite && r.lit > 0, +r.lit.toFixed(3));

// ---- the dry patch under cover is blended between the height map's squares
const surf = read("Engine/src/render/Surfaces.js");
ok("shelter is blended over the map's squares", /float shCover\(/.test(surf) && /rOccRes/.test(read("Engine/src/rain/Occlusion.js")) && /shCover/.test(read("Web/engine/shigoto.js")));
console.log(bad ? bad + " failed" : "all passed"); process.exit(bad ? 1 : 0);
