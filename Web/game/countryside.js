// The land outside the towns: mountains, woods, meadows, dirt tracks and the temples at the end of them (window.LAND).
//
// Duncan, 2027-01-02: "The mountains around Tokonto city need to look very real and have awesome textures. The outside countryside needs to
// have very lush surroundings and dirt tracks need to be proper textures from polyhaven. There should be temples in the countryside that you
// might stumble into." This is the land half of that; the temples themselves are built in game/temples.js.
//
//   SCANS      seventeen ground scans (Poly Haven, CC0; Web/art/nature and Web/art/terrain) in two texture arrays: colour, and normal +
//              roughness. One draw reads any of them, which the sixteen separate textures a shader may have would not allow.
//   RELIEF     the island's heights are nineteen metres apart. Once, behind the loading screen, the graphics card works out what water would
//              have cut into them: gullies that run down the slope and branch, spurs between them, at 90 m down to 5 m. Every pixel of a
//              mountain is lit by that, and snow, scree, grass and bare rock settle where it says.
//   FIELD      a picture of the whole island, four metres to the pixel: how far the nearest dirt track is, where nothing may grow, where the
//              woods are. The ground shader draws the tracks from it (so a track is the ground, not a ribbon laid on top), and the plants
//              keep off them with it.
//   PLANTS     grass, tall grass, wild flowers, bamboo grass and ferns in rings round the camera, placed by the graphics card: nothing is
//              built or uploaded as you move, so a thick meadow costs no hitch.
//   STONES     mossy boulders in the woods and crags on the steep ground, from the same rock scans.
//   TRACKS     LAND.plan(world) lays them after the country roads: to every hidden temple, and across country between the roads.
//
// Real ground is not clay, so these shaders define CLAY_OFF. Off: ?land=0 (the older ground and grass). Console: LAND.report().
(function () {
  "use strict";
  const L = window.LAND = { version: "1.0.0", on: true, ready: { value: 0 }, tracks: [], temples: [], stats: {} };
  try { if (/[?&]land=0\b/.test(location.search)) L.on = false; } catch (e) { /* none */ }
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), lerp = (a, b, t) => a + (b - a) * t, sst = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const gl2 = () => typeof renderer !== "undefined" && renderer && renderer.capabilities && renderer.capabilities.isWebGL2;
  L.usable = () => L.on && gl2();
  const tier = () => (typeof perf !== "undefined" && perf.potato) ? "low" : (typeof gfx !== "undefined" && gfx.tier) || "high";

  // ================================================================ the scans ================================================================
  const T = "art/terrain/", N = "art/nature/";
  // name: [colour, normal, roughness (a file, or a number)]
  const SETS = [
    ["grass", T + "grass", T + "grass_nor", 0.95], ["lawn", T + "grass2", null, 0.96], ["cliff", N + "cliff", N + "cliff_nor", N + "cliff_rough"], ["massif", N + "massif", N + "massif_nor", N + "massif_rough"],
    ["alpine", N + "alpine", N + "alpine_nor", N + "alpine_rough"], ["snow", T + "snow", null, 0.62], ["sand", T + "sand", T + "sand_nor", 0.95], ["wet", T + "sand_wet", T + "sand_nor", 0.45],
    ["scree", T + "scree", null, 0.95], ["litter", N + "litter", N + "litter_nor", N + "litter_rough"], ["track", N + "track_stone", N + "track_stone_nor", N + "track_stone_rough"], ["earth", N + "track", N + "track_nor", N + "track_rough"],
    ["mud", N + "track_mud", N + "track_mud_nor", N + "track_mud_rough"], ["canopy", "canopy", null, 0.9], ["moss", T + "rock_moss", T + "rock_moss_nor", 0.9], ["rock", T + "rock", T + "rock_nor", 0.9], ["cobble", N + "moss_stone", N + "moss_stone_nor", N + "moss_stone_rough"]
  ];
  L.layer = {}; SETS.forEach((s, i) => { L.layer[s[0]] = i; });
  const arrayTex = (S, n, fill) => {
    const d = new Uint8Array(S * S * 4 * n); if (fill) for (let i = 0; i < d.length; i += 4) { d[i] = fill[0]; d[i + 1] = fill[1]; d[i + 2] = fill[2]; d[i + 3] = fill[3]; }
    const t = new THREE.DataTexture2DArray(d, S, S, n); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter; t.minFilter = S > 1 ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter; t.generateMipmaps = S > 1; t.needsUpdate = true; return t;
  };
  const U = L.U = { tCol: { value: null }, tNor: { value: null }, tRelief: { value: null }, tField: { value: null }, tHeights: { value: null }, tTint: { value: null }, tSeaNear: { value: null }, landReady: L.ready,
    uWorld: { value: new THREE.Vector2(1, 1) }, uHalf: { value: new THREE.Vector2(0, 0) }, uGrid: { value: new THREE.Vector2(1, 1) }, uTreeFar: { value: 2400 }, uGrassAvg: { value: new THREE.Vector3(0.12, 0.16, 0.06) }, uTop: { value: 1500 }, uSoaked: { value: 0 }, uEye: { value: new THREE.Vector3() } };

  // the woods from above, for hillsides too far off for a tree each: crowns packed together, each a lit cone with a ragged edge (64 m across)
  function canopy(S) {
    const h = new Float32Array(S * S), kind = new Float32Array(S * S), m = S / 64, R = (i, k) => rnd(i, k, 8807);
    for (let i = 0; i < 520; i++) {
      const cx = R(i, 1) * S, cy = R(i, 2) * S, sugi = R(i, 3) < 0.66, r = (sugi ? 1.9 + R(i, 4) * 1.3 : 2.8 + R(i, 4) * 2.1) * m, top = sugi ? 0.75 + R(i, 5) * 0.25 : 0.5 + R(i, 5) * 0.25, ph = R(i, 6) * 6.28, k = (sugi ? 0.1 : 0.55) + R(i, 7) * 0.35;
      const x0 = Math.floor(cx - r * 1.2), x1 = Math.ceil(cx + r * 1.2), y0 = Math.floor(cy - r * 1.2), y1 = Math.ceil(cy + r * 1.2);
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const dx = x - cx, dy = y - cy, a = Math.atan2(dy, dx), edge = r * (1 + 0.10 * Math.sin(a * 7 + ph) + 0.07 * Math.sin(a * 13 - ph * 2)), t = Math.hypot(dx, dy) / edge; if (t > 1) continue;
        const v = top * (sugi ? 1 - 0.85 * t : Math.sqrt(1 - t * t * 0.96)) + (rnd(x & (S - 1), y & (S - 1), 8811) - 0.5) * 0.09 * t, j = ((y + S) % S) * S + (x + S) % S;
        if (v > h[j]) { h[j] = v; kind[j] = k; }
      }
    }
    const c = new Uint8ClampedArray(S * S * 4), n = new Uint8ClampedArray(S * S * 4);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const i = y * S + x, v = h[i], k = kind[i], l = 0.30 + v * 0.85, hl = h[y * S + (x + S - 1) % S], hr = h[y * S + (x + 1) % S], hu = h[((y + S - 1) % S) * S + x], hd = h[((y + 1) % S) * S + x], gr = 0.9 + rnd(x, y, 8813) * 0.2;
      c[i * 4] = (38 + k * 52) * l * gr; c[i * 4 + 1] = (62 + k * 44) * l * gr; c[i * 4 + 2] = (34 + k * 8) * l * gr; c[i * 4 + 3] = v * 255;
      const s = 2.6 * m / 8; n[i * 4] = 128 + clamp((hl - hr) * s, -1, 1) * 120; n[i * 4 + 1] = 128 - clamp((hu - hd) * s, -1, 1) * 120; n[i * 4 + 2] = 230; n[i * 4 + 3] = 255;
    }
    return [c, n];
  }
  const pixels = (img, S) => { const c = document.createElement("canvas"); c.width = c.height = S; const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(img, 0, 0, S, S); return g.getImageData(0, 0, S, S).data; };
  const load = u => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error("missing " + u)); i.src = u + ".jpg"; });
  // Everything is read into the two arrays, one picture at a time, and the arrays go to the card once when they are full.
  L.load = function () {
    if (L.loading) return L.loading;
    const t0 = performance.now(), t = tier(), S = t === "low" ? 512 : 1024, n = SETS.length, legacy = window.GPU_GUARD && GPU_GUARD.legacy ? 512 : 0, px = legacy || S;
    const col = new Uint8Array(px * px * 4 * n), nor = new Uint8Array(px * px * 4 * n);
    return (L.loading = (async () => {
      for (let i = 0; i < n; i++) {
        const [name, c, nm, rg] = SETS[i], at = px * px * 4 * i;
        if (name === "canopy") { const q = canopy(px); col.set(q[0], at); for (let k = 0; k < q[1].length; k += 4) { nor[at + k] = q[1][k]; nor[at + k + 1] = q[1][k + 1]; nor[at + k + 2] = 230; nor[at + k + 3] = 255; } continue; }
        const im = await Promise.all([load(c), nm ? load(nm) : null, typeof rg === "string" ? load(rg) : null]);
        const C = pixels(im[0], px), Nn = im[1] && pixels(im[1], px), Rr = im[2] && pixels(im[2], px);
        // alpha: how high this grain stands (its brightness against its neighbours'), so where two grounds meet the stones of one come up through the other
        let mean = 0; for (let k = 0; k < C.length; k += 64) mean += C[k] * 0.3 + C[k + 1] * 0.59 + C[k + 2] * 0.11; mean /= C.length / 64;
        for (let k = 0, m = px * px * 4; k < m; k += 4) {
          const l = C[k] * 0.3 + C[k + 1] * 0.59 + C[k + 2] * 0.11; col[at + k] = C[k]; col[at + k + 1] = C[k + 1]; col[at + k + 2] = C[k + 2]; col[at + k + 3] = clamp(128 + (l - mean) * 1.4, 0, 255);
          if (Nn) { nor[at + k] = Nn[k]; nor[at + k + 1] = Nn[k + 1]; }
          else { const r = k % (px * 4) === (px - 1) * 4 ? k - 4 : k + 4, d = Math.min(k + px * 4, m - 4); nor[at + k] = 128 + clamp((l - (C[r] * 0.3 + C[r + 1] * 0.59 + C[r + 2] * 0.11)) * 1.6, -100, 100); nor[at + k + 1] = 128 - clamp((l - (C[d] * 0.3 + C[d + 1] * 0.59 + C[d + 2] * 0.11)) * 1.6, -100, 100); }
          nor[at + k + 2] = Rr ? Rr[k] : rg * 255; nor[at + k + 3] = 255;
        }
        if (name === "grass") { const a = [0, 0, 0]; for (let k = 0; k < C.length; k += 256) for (let j = 0; j < 3; j++) a[j] += Math.pow(C[k + j] / 255, 2.2); U.uGrassAvg.value.set(a[0] * 256 / C.length, a[1] * 256 / C.length, a[2] * 256 / C.length); }
      }
      const mk = d => { const x = arrayTex(1, 1); x.image = { data: d, width: px, height: px, depth: n }; x.minFilter = THREE.LinearMipmapLinearFilter; x.generateMipmaps = true; x.anisotropy = t === "low" ? 1 : Math.min(8, renderer.capabilities.getMaxAnisotropy()); x.needsUpdate = true; return x; };
      const a = mk(col), b = mk(nor);
      // (the pixels are let go once the card has them; a lost graphics context loads the pictures again)
      U.tCol.value = a; U.tNor.value = b; L.ready.value = 1; L.stats.scans = Math.round(performance.now() - t0);
      console.log("[Konto] land: " + n + " ground scans at " + px + " px");
    })().catch(e => { L.loading = null; console.warn("[Konto] land: the ground scans did not load:", e); }));
  };

  // ================================================================ the relief ===============================================================
  const RELIEF = `
precision highp float;
varying vec2 vUv;
uniform sampler2D tH; uniform vec2 uWorld, uGrid;
float hr(vec2 c) { return texture2D(tH, (c + 0.5) / uGrid).r; }
// the ground rounded through its samples (a cubic B-spline), so its slope has no creases in it
float H(vec2 p) {
  vec2 q = p / uWorld * (uGrid - 1.0), i = floor(q), f = q - i; float s = 0.0;
  vec4 wx = vec4((1.0 - f.x) * (1.0 - f.x) * (1.0 - f.x), 3.0 * f.x * f.x * f.x - 6.0 * f.x * f.x + 4.0, -3.0 * f.x * f.x * f.x + 3.0 * f.x * f.x + 3.0 * f.x + 1.0, f.x * f.x * f.x) / 6.0;
  vec4 wy = vec4((1.0 - f.y) * (1.0 - f.y) * (1.0 - f.y), 3.0 * f.y * f.y * f.y - 6.0 * f.y * f.y + 4.0, -3.0 * f.y * f.y * f.y + 3.0 * f.y * f.y + 3.0 * f.y + 1.0, f.y * f.y * f.y) / 6.0;
  for (int y = 0; y < 4; y++) { float r = 0.0; for (int x = 0; x < 4; x++) r += hr(i + vec2(float(x) - 1.0, float(y) - 1.0)) * wx[x]; s += r * wy[y]; }
  return s;
}
vec2 hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
// stripes that run down the slope, a fresh set in every cell, blended: read together they are rills that join
vec3 rills(vec2 p, vec2 dir) {
  vec2 ip = floor(p), fp = fract(p); vec3 va = vec3(0.0); float wt = 0.0;
  for (int i = -2; i <= 1; i++) for (int j = -2; j <= 1; j++) {
    vec2 o = vec2(float(i), float(j)), h = hash(ip - o) * 0.5, pp = fp + o - h; float w = exp(-dot(pp, pp) * 2.0), m = dot(pp, dir) * 6.28318;
    wt += w; va += vec3(cos(m), -sin(m) * 6.28318 * dir) * w;
  }
  return va / wt;
}
void main() {
  vec2 p = vUv * uWorld; float e = 9.0, h = H(p);
  vec2 g = vec2(H(p + vec2(e, 0.0)) - H(p - vec2(e, 0.0)), H(p + vec2(0.0, e)) - H(p - vec2(0.0, e))) / (2.0 * e);
  float s = length(g), k = smoothstep(0.10, 0.42, s) * smoothstep(28.0, 130.0, h);
  vec3 d = vec3(0.0);
  if (k > 0.002) {
    vec2 side = vec2(g.y, -g.x) / max(s, 1e-4) * smoothstep(0.05, 0.5, s) * 1.15;
    float a = 7.5, f = 1.0 / 118.0;
    for (int o = 0; o < 6; o++) {
      vec2 bend = side + vec2(d.z, -d.y) * 1.25; float bl = length(bend); if (bl > 1.6) bend *= 1.6 / bl;
      vec3 r = rills(p * f + float(o) * 7.3, bend); d += r * a * vec3(1.0, f, f); a *= 0.52; f *= 1.97;
    }
  }
  gl_FragColor = vec4(clamp(d.yz * k / 3.0, -1.0, 1.0) * 127.0 / 255.0 + 128.0 / 255.0, clamp(d.x * k / 30.0 + 0.5, 0.0, 1.0), k);
}`;
  function bakeRelief(W) {
    const cap = renderer.capabilities.maxTextureSize, t = tier(), w = Math.min(cap, t === "low" ? 1024 : t === "medium" || (window.GPU_GUARD && GPU_GUARD.integrated) ? 2048 : 4096), h = Math.round(w * WORLD_Z / WORLD_X);
    const rt = new THREE.WebGLRenderTarget(w, h, { minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, depthBuffer: false });
    rt.texture.anisotropy = 4;
    const d = new Float32Array(GRID_X * GRID_Z * 4); for (let i = 0; i < GRID_X * GRID_Z; i++) d[i * 4] = W.height[i];
    const ht = new THREE.DataTexture(d, GRID_X, GRID_Z, THREE.RGBAFormat, THREE.FloatType); ht.minFilter = ht.magFilter = THREE.NearestFilter; ht.needsUpdate = true;
    const m = new THREE.ShaderMaterial({ uniforms: { tH: { value: ht }, uWorld: U.uWorld, uGrid: U.uGrid }, vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }", fragmentShader: RELIEF, depthTest: false, depthWrite: false });
    const sc = new THREE.Scene(), q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m); q.frustumCulled = false; sc.add(q);
    const was = renderer.getRenderTarget(), tm = renderer.toneMapping, en = renderer.outputEncoding; renderer.toneMapping = THREE.NoToneMapping;
    renderer.setRenderTarget(rt); renderer.render(sc, new THREE.Camera()); renderer.setRenderTarget(was); renderer.toneMapping = tm; renderer.outputEncoding = en;
    m.dispose(); q.geometry.dispose(); if (U.tHeights.value) U.tHeights.value.dispose(); if (L.reliefRT) L.reliefRT.dispose();
    U.tHeights.value = ht; L.reliefRT = rt; U.tRelief.value = rt.texture; L.stats.relief = w + "x" + h;
  }

  // ================================================================ the field ================================================================
  // r: metres from the middle of the nearest track, left and right (128 is the middle, a step is 1/16 m)   g: how sure that is (0: no track)
  // b: 255 where plants may stand   a: how thick the woods are
  const F = L.field = { m: 4, w: 0, h: 0, d: null };
  function buildField(W) {
    const w = F.w = veg.w, h = F.h = veg.h, n = w * h, d = F.d = new Uint8Array(n * 4), K = 4, cw = Math.ceil(w / K) + 2, ch = Math.ceil(h / K) + 2, woods = new Float32Array(cw * ch), open = new Float32Array(cw * ch);
    for (let j = 0; j < ch; j++) for (let i = 0; i < cw; i++) {
      const x = i * K * 4, z = j * K * 4; if (x > WORLD_X || z > WORLD_Z) continue;
      const y = W.sampleHeight(x, z); if (y < 1.8) continue;
      const s = W.slopeAt(x, z), q = W.sampleUrban(x, z) > 0.08 || W.sampleRiver(x, z) > 0.3 || W.sampleLand(x, z) < 0.9 ? 0 : 1, nn = fbm(x * 0.0021, z * 0.0021, 7003, 3), tl = W.highest * (0.52 + nn * 0.05), k = j * cw + i;
      open[k] = q; if (!q) continue;
      const wood = fbm(x * 0.0125, z * 0.0125, 7101, 3), flat = s < 0.105 && y < 320 ? 1 : 0;
      woods[k] = (flat ? clamp(wood * 2.6 + 0.2, 0, 1) * 0.5 : clamp(0.82 + wood * 1.1, 0, 1) * (1 - sst(0.62, 0.85, s))) * (1 - sst(W.highest * 0.40, tl + 20, y));
    }
    for (let j = 0, o = 0; j < h; j++) { const v = j / K, j0 = Math.floor(v), fj = v - j0; for (let i = 0; i < w; i++, o += 4) { const u = i / K, i0 = Math.floor(u), fi = u - i0, a = j0 * cw + i0, mix = A => (A[a] * (1 - fi) + A[a + 1] * fi) * (1 - fj) + (A[a + cw] * (1 - fi) + A[a + cw + 1] * fi) * fj;
      const ok = veg.mask[j * w + i] ? 0 : mix(open); d[o] = 255; d[o + 2] = ok * 255; d[o + 3] = veg.mask[j * w + i] ? 0 : mix(woods) * 255; } }
    // the tracks, and the beaten ground round each temple
    const best = new Map(), put = (i, j, dist, side, sure) => { if (i < 0 || j < 0 || i >= w || j >= h) return; const k = j * w + i, b = best.get(k); if (b !== undefined && b <= dist) return; best.set(k, dist); d[k * 4] = Math.round(clamp(128 + side * dist * 16, 0, 255)); d[k * 4 + 1] = Math.round(255 * sure * (1 - sst(5.5, 7.8, dist))); };
    (W.tracks || []).forEach(t => { const P = t.pts; for (let s = 1; s < P.length; s++) { const a = P[s - 1], b = P[s], dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1, r = 13;
      for (let j = Math.floor((Math.min(a[2], b[2]) - r) / 4); j <= Math.ceil((Math.max(a[2], b[2]) + r) / 4); j++) for (let i = Math.floor((Math.min(a[0], b[0]) - r) / 4); i <= Math.ceil((Math.max(a[0], b[0]) + r) / 4); i++) {
        const x = i * 4 - a[0], z = j * 4 - a[2], u = (x * dx + z * dz) / l, over = Math.max(0, -u, u - l), c = (x * dz - z * dx) / l; if ((s > 1 && u < 0) || (s < P.length - 1 && u > l)) { const e = Math.hypot(x - (u < 0 ? 0 : dx), z - (u < 0 ? 0 : dz)); if (e < r) put(i, j, e, Math.sign(c) || 1, 1); continue; }
        if (Math.abs(c) < r) put(i, j, Math.abs(c), Math.sign(c) || 1, 1 - clamp(over / 5, 0, 1)); } } });
    (W.temples || []).forEach(t => { const r = t.yard; for (let j = Math.floor((t.z - r - 8) / 4); j <= Math.ceil((t.z + r + 8) / 4); j++) for (let i = Math.floor((t.x - r - 8) / 4); i <= Math.ceil((t.x + r + 8) / 4); i++) { const e = Math.hypot(i * 4 - t.x, j * 4 - t.z) - r + fbm(i * 0.3, j * 0.3, 6121, 2) * 5, k = (j * w + i) * 4; if (i < 0 || j < 0 || i >= w || j >= h) continue; if (e < 2) { const sure = Math.round(255 * sst(2, -7, e) * clamp(0.72 + fbm(i * 0.21, j * 0.21, 6131, 2) * 0.8, 0.3, 1)); if (sure > d[k + 1]) { d[k + 1] = sure; d[k] = 137; } } } });
    if (U.tField.value) U.tField.value.dispose();
    const t = new THREE.DataTexture(d, w, h, THREE.RGBAFormat); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; U.tField.value = t;
    // the colour of the ground, which the grass takes
    const c = W.terrainColours, q = new Uint8Array(GRID_X * GRID_Z * 4); for (let i = 0; i < GRID_X * GRID_Z; i++) { for (let k = 0; k < 3; k++) q[i * 4 + k] = clamp(Math.pow(c[i * 3 + k], 1 / 2.2) * 255, 0, 255); q[i * 4 + 3] = 255; }
    if (U.tTint.value) U.tTint.value.dispose(); const tt = new THREE.DataTexture(q, GRID_X, GRID_Z, THREE.RGBAFormat); tt.minFilter = tt.magFilter = THREE.LinearFilter; tt.needsUpdate = true; U.tTint.value = tt;
  }
  // the track under a point: how far from its middle in metres, or null. What tyres and feet ask.
  L.trackAt = (x, z) => { if (!F.d) return null; const i = Math.round(x / 4), j = Math.round(z / 4); if (i < 0 || j < 0 || i >= F.w || j >= F.h) return null; const k = (j * F.w + i) * 4; return F.d[k + 1] > 100 ? Math.abs(F.d[k] - 128) / 16 : null; };

  // ================================================================ the ground ===============================================================
  const GROUND = `
precision highp sampler2DArray;
uniform sampler2DArray tCol, tNor;
uniform sampler2D tRelief, tField, tSeaNear;
uniform vec2 uWorld, uGrid, uHalf; uniform float landReady, uTreeFar, uTop, uSoaked; uniform vec3 uGrassAvg;
varying vec3 vTW, vTN; varying vec4 vSplat; varying float vTDist;
vec3 landN = vec3(0.0, 1.0, 0.0); float landRough = 0.94; bool landOn = false;
vec3 lin(vec3 c) { return c * c * (c * 0.305306011 + 0.682171111) + c * 0.012522878; }
float lum(vec3 c) { return dot(c, vec3(0.30, 0.59, 0.11)); }
struct G { vec3 c; float h; vec2 n; float r; };
// one ground at a point: colour, how high its grain stands, slope and roughness; read at two sizes so it does not tile
G ground(float id, vec2 uv, float far) {
  vec4 a = texture(tCol, vec3(uv, id)), n = texture(tNor, vec3(uv, id)); G g;
  #ifndef LAND_LEAN
    vec2 u2 = mat2(0.8, 0.6, -0.6, 0.8) * uv * 0.23 + 0.37; vec4 b = texture(tCol, vec3(u2, id)), m = texture(tNor, vec3(u2, id));
    a = mix(a, b, 0.35 + 0.4 * far); n = mix(n, m, 0.3);
  #endif
  g.c = lin(a.rgb); g.h = a.a; g.n = (n.rg * 255.0 - 128.0) / 127.0; g.r = n.b; return g;
}
G mixG(G a, G b, float w) {
  // the higher grain wins where the two are close: stones stand out of the grass and grass grows round stones, not a cross-fade
  float t = clamp(w, 0.0, 1.0), ha = a.h * 0.55 + (1.0 - t), hb = b.h * 0.55 + t, top = max(ha, hb) - 0.22; ha = max(ha - top, 0.0); hb = max(hb - top, 0.0);
  float k = t <= 0.0 ? 0.0 : t >= 1.0 ? 1.0 : hb / (ha + hb); G g; g.c = mix(a.c, b.c, k); g.h = mix(a.h, b.h, k); g.n = mix(a.n, b.n, k); g.r = mix(a.r, b.r, k); return g;
}
float sandH(vec2 i) { vec3 q = fract(vec3(i.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float sandN(vec2 p) { vec2 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f); return mix(mix(sandH(i), sandH(i + vec2(1.0, 0.0)), f.x), mix(sandH(i + vec2(0.0, 1.0)), sandH(i + 1.0), f.x), f.y); }
// The beach, as in TERRAIN_GLSL (konto.html), which the older ground still uses: a change to one belongs in the other. From the sea up: wet sand
// with a sheen, damp sand, the tide's lines of weed and shell, dry sand blown into ripples with drifts of pebbles; each coast has its own tone.
G landSand(vec2 p, float y, float far, float dist, float seaNear, float shoreN, float shoreM) {
  float shoreY = seaNear * (1.0 - smoothstep(3.0, 6.0, y)), coastN = smoothstep(0.30, 0.75, sandN(p / 1900.0 + 3.0)), drift = sandN(p / 23.0 + 5.0);
  float wetY = y + shoreN * 0.30 + shoreM * 0.35, wet = (1.0 - smoothstep(0.22, 0.42, wetY)) * shoreY, damp = (1.0 - smoothstep(0.35, 0.95, wetY)) * shoreY;
  G s = ground(6.0, p / 6.0, far); s.c *= mix(vec3(1.12, 1.02, 0.84), vec3(0.92, 0.85, 0.75), coastN) * (0.82 + 0.36 * drift) * (1.0 + shoreM * 0.6 + shoreN * 0.26); s.n *= 0.7;
  #ifdef LAND_LEAN
    s.c *= mix(1.0, 0.62, max(wet, damp * 0.5)); s.r = mix(s.r, 0.45, wet);
  #else
    float close = 1.0 - smoothstep(30.0, 190.0, dist), bend = sandN(p / 4.1) * 7.0 + sandN(p / 1.3) * 2.0, ph = dot(p, vec2(17.3, 10.6));
    float ripK = smoothstep(-0.05, 0.12, shoreM + shoreN * 0.3) * (1.0 - damp) * close * close * (1.0 - smoothstep(0.5, 1.6, fwidth(ph)));
    vec3 dry = s.c * (1.0 + sin(ph + bend) * 0.05 * ripK);
    vec2 hump = vec2(cos(p.x * 0.83 + bend * 0.5) + 0.6 * cos(p.y * 0.47 + p.x * 0.31), cos(p.y * 0.71 - bend * 0.4) + 0.6 * cos(p.x * 0.39 - p.y * 0.52)) * 0.05 * close;
    s.n = (s.n + (vec2(0.85, 0.52) * cos(ph + bend) * 0.30 * ripK + hump * (1.0 - damp)) * vec2(1.0, -1.0)) * (1.0 - far) * (1.0 - wet * 0.75);
    s.c = mix(dry, dry * vec3(0.66, 0.64, 0.62), damp * 0.75);
    if (wet > 0.0) { G w = ground(7.0, p / 6.0, far); s.c = mix(s.c, w.c * mix(vec3(0.84, 0.80, 0.75), vec3(0.72), coastN), wet); }
    s.c = mix(s.c, dry * vec3(0.86, 0.90, 0.88), 1.0 - smoothstep(-1.1, -0.15, y));       // the bed under the water is clean and pale
    float grit = texture(tCol, vec3(p / 9.0, 8.0)).g, stones = smoothstep(0.14, 0.24, shoreM - shoreN * 0.35 + (grit - 0.51) * 0.35) * (1.0 - smoothstep(1.2, 2.4, y)) * shoreY;
    s.c = mix(s.c, lin(texture(tCol, vec3(p / 2.3, 8.0)).rgb) * mix(1.0, 0.6, damp), stones * 0.75);
    float ly = y + shoreN * 0.13 + shoreM * 0.25 + (sandN(p * 2.1) - 0.5) * 0.03, fw = fwidth(ly) + 0.013, weed = 0.0, bits = sandN(p * 7.3) * 0.45 + sandN(p * 2.6) * 0.35 + sandN(p * 0.8) * 0.2;
    for (int i = 0; i < 3; i++) { float q = (ly - (0.52 + 0.33 * float(i))) / fw; weed += exp(-q * q) * min(1.0, 0.035 / fw) * (1.0 - 0.25 * float(i)); }
    weed *= smoothstep(0.50, 0.58, bits) * smoothstep(0.35, 0.65, sandN(p / 27.0 + 11.0)) * shoreY;
    s.c = mix(s.c, mix(vec3(0.035, 0.030, 0.018), vec3(0.42, 0.39, 0.33), step(0.60, grit) * 0.6), clamp(weed, 0.0, 1.0) * 0.85);
    s.r = mix(s.r, 0.40, wet * (1.0 - stones));
  #endif
  return s;
}
vec3 landGround(vec3 tint, vec3 nv) {
  landOn = true;
  vec2 p = vTW.xz + uHalf; vec3 n = normalize(nv); float dist = vTDist, far = smoothstep(160.0, 1200.0, dist), h = vTW.y;
  vec4 rl = texture2D(tRelief, p / uWorld); vec2 rg = (rl.rg * 255.0 - 128.0) / 127.0 * 3.0; float cut = rl.b * 2.0 - 1.0, hard = rl.a;   // cut: below 0 a gully, above 0 a spur
  vec4 fd = texture2D(tField, (p / 4.0 + 0.5) / vec2(textureSize(tField, 0)));
  vec3 nr = normalize(vec3(n.x / max(n.y, 0.15) - rg.x, 1.0, n.z / max(n.y, 0.15) - rg.y));
  vec3 no = normalize(mix(n, nr, 0.9)); float slope = 1.0 - clamp(no.y, 0.0, 1.0), base = 1.0 - clamp(n.y, 0.0, 1.0);
  #ifdef LAND_LEAN
    float big = 0.5, mid = 0.5;
  #else
    float big = clamp(texture(tCol, vec3(p / 1500.0 + 0.21, 1.0)).a, 0.0, 1.0), mid = texture(tCol, vec3(p / 190.0, 1.0)).a;
  #endif
  // ---- meadow: the grass photograph in the colour the island's own map gives this place
  G g = ground(0.0, p / 3.4, far); { float k = lum(g.c) / max(lum(uGrassAvg), 0.004); vec3 t = tint * vec3(0.50, 0.72, 0.34); g.c = mix(g.c * lum(t) / max(lum(uGrassAvg), 0.004), t * k, 0.62); g.c = mix(g.c, t, far * 0.5) * (0.80 + 0.40 * mid); }
  g.n *= 0.8;
  float seaNear = texture2D(tSeaNear, (p / uWorld * (uGrid - 1.0) + 0.5) / uGrid).b, shoreN = 0.0, shoreM = 0.0;
  if (max(seaNear, vSplat.x) > 0.01) { shoreN = sandN(p / 9.0) * 0.6 + sandN(p / 3.7) * 0.4 - 0.5; shoreM = sandN(p / 118.0) * 0.55 + sandN(p / 41.0 + 7.0) * 0.45 - 0.5; }
  float beach = (1.0 - smoothstep(1.5, 2.3, h + shoreN * 1.6 + shoreM * 2.2)) * (1.0 - smoothstep(0.18, 0.34, base)) * step(-4.0, h) * seaNear;
  float sandW = clamp(max(smoothstep(0.38, 0.56, vSplat.x + (shoreN * 1.1 + shoreM * 0.8) * (1.0 - vSplat.x)), beach), 0.0, 1.0);
  float wild = clamp(hard * 3.0, 0.0, 1.0);
  // ---- woods: leaf litter under the trees, and the crowns themselves where the hillside is too far off for a tree each
  float woods = fd.a * (1.0 - sandW);
  if (woods > 0.02) {
    float crown = smoothstep(140.0, 560.0, dist), under = smoothstep(18.0, 110.0, dist);   // (from the next hillside the gaps between the trees are full of smaller ones)
    if (crown < 1.0) { G l = ground(9.0, p / 2.6, far); l.c *= vec3(0.42, 0.44, 0.31); l.c = mix(l.c, vec3(0.030, 0.058, 0.014) * (0.6 + 0.9 * l.h), 0.22 + 0.25 * mid + 0.45 * under);   /* moss and seedlings, then the whole undergrowth */ g = mixG(g, l, woods * (1.0 - crown)); g.c = mix(g.c, g.c * vec3(0.66, 0.74, 0.6), woods * far); }
    if (crown > 0.0) { vec2 cu = (p + no.xz * 14.0) / 64.0; G l; vec4 a = texture(tCol, vec3(cu, 13.0)), m = texture(tNor, vec3(cu, 13.0)); l.c = lin(a.rgb) * (0.85 + 0.55 * big + 0.3 * (mid - 0.5)); l.h = a.a; l.n = (m.rg * 255.0 - 128.0) / 127.0 * 1.3; l.r = 0.92;
      l.c = mix(l.c, l.c * vec3(1.25, 1.12, 0.85), smoothstep(0.55, 0.8, mid)); float w = crown * smoothstep(0.18, 0.55, woods + (a.a - 0.5) * 0.35); g.c = mix(g.c, l.c, w); g.n = mix(g.n, l.n, w); g.r = mix(g.r, l.r, w); }
  }
  // ---- above the trees: high pasture with stone in it
  float treeTop = uTop * 0.50, high = smoothstep(treeTop - 90.0, treeTop + 60.0, h + (mid - 0.5) * 120.0 + cut * 40.0) * (1.0 - fd.a * 0.6);
  if (high > 0.01) { G a = ground(4.0, p / 46.0, far); G b = ground(0.0, p / 3.1, 1.0); a.c *= 0.75 + 0.5 * lum(b.c) / max(lum(uGrassAvg), 0.004); a.c *= vec3(1.05, 1.06, 1.0); g = mixG(g, a, high); }
  if (sandW > 0.01) { G s = landSand(p, h, far, dist, seaNear, shoreN, shoreM); g.c = mix(g.c, s.c, sandW); g.n = mix(g.n, s.n, sandW); g.r = mix(g.r, s.r, sandW); }
  // ---- scree and river gravel: in the bottoms of the gullies below the crags
  float gully = smoothstep(-0.06, -0.34, cut), screeW = max(vSplat.z * (0.45 + 0.55 * mid), gully * high * smoothstep(0.10, 0.22, slope) * 0.9);
  if (screeW > 0.01) { G s = ground(8.0, p / 4.2, far); vec3 grey = vec3(lum(s.c)) * vec3(0.80, 0.79, 0.80); s.c = mix(s.c, grey, smoothstep(140.0, 420.0, h)); g = mixG(g, s, screeW); }
  // ---- rock: fifty metres of hillside from the air where it is steep, and the cliff itself, seen from the side, where it is steeper still
  float spur = smoothstep(0.10, 0.42, cut) * wild, lowland = 1.0 - smoothstep(20.0, 90.0, h);
  float rockW = clamp(smoothstep(0.17, 0.33, slope + (mid - 0.5) * 0.12 + spur * 0.10 * high - woods * 0.10) + vSplat.w * 0.55, 0.0, 1.0);
  rockW *= 1.0 - sandW;
  if (rockW > 0.01) {
    G m = ground(3.0, p / 52.0, far); m.c = mix(m.c, vec3(lum(m.c)) * vec3(1.04, 1.0, 0.92), 0.55 + 0.2 * high);
      float broad = texture(tCol, vec3(mat2(0.8, 0.6, -0.6, 0.8) * p / 640.0, 3.0)).a * 0.6 + texture(tCol, vec3(vec2(p.x * 0.7 - p.y * 0.7, h * 1.3) / 290.0, 3.0)).a * 0.4;
    #ifndef LAND_LEAN
      { G f = ground(14.0, p / 5.0, far); float k = 1.0 - smoothstep(40.0, 260.0, dist); m.c *= mix(1.0, lum(f.c) / 0.155, 0.6 * k); m.n += f.n * 0.55 * k; }
    #endif
    float face = smoothstep(0.30, 0.46, slope + (m.h - 0.5) * 0.16 + vSplat.w * 0.12);
    #ifdef LAND_LEAN
      face *= 1.0 - 0.9 * smoothstep(120.0, 500.0, dist);      // (fewer pixels to draw the beds with: from far off they came out as stripes)
    #endif
    if (face > 0.01) {
      // from the side: the two upright planes, so a cliff has its beds lying level and not smeared down it
      vec2 w = pow(abs(no.xz), vec2(3.0)); w /= max(w.x + w.y, 1e-4); G a = ground(2.0, vec2(p.y, h) / 17.0, far), b = ground(2.0, vec2(p.x, h) / 17.0 + 0.4, far), c;
      c.c = a.c * w.x + b.c * w.y; c.h = a.h * w.x + b.h * w.y; c.r = 0.85; c.n = vec2(a.n.x * w.x, b.n.x * w.y) * 1.1 - no.xz * (a.n.y * w.x + b.n.y * w.y) * 0.9;
      c.c = mix(vec3(lum(c.c)) * vec3(1.05, 1.0, 0.91), c.c, 0.16) * 1.35;                                       // grey andesite with the rust left in its cracks, not sandstone
      float beds = texture(tCol, vec3(h / 130.0 + big * 0.6, p.x / 2600.0, 2.0)).a; c.c *= 0.72 + 0.56 * beds;    // broad bands of harder and softer rock, right across the mountain
      m = mixG(m, c, face);
    }
    m.c *= 0.40 + 0.78 * broad;                                                                                   // wide stains and paler falls of rock, so no two faces match
    g = mixG(g, m, rockW);
  }
  // water runs in the gullies and keeps them dark; the spurs are bleached
  g.c *= mix(1.0, 0.70 + 0.55 * smoothstep(-0.45, 0.45, cut), wild * 0.9);
  // ---- snow: deep in the gullies and on the ledges, blown off the spurs and the steep faces
  float snowW = vSplat.y * 1.25 + (vSplat.y > 0.02 ? -cut * 0.75 + (mid - 0.5) * 0.5 : 0.0); snowW = smoothstep(0.28, 0.50, snowW) * (1.0 - smoothstep(0.26, 0.44, slope + (g.h - 0.5) * 0.12));
  if (snowW > 0.01) { G s = ground(5.0, p / 9.0, far); s.c = mix(s.c, vec3(0.80, 0.85, 0.92), 0.55); s.n *= 0.5; g.c = mix(g.c, s.c, snowW); g.n = mix(g.n, s.n, snowW); g.r = mix(g.r, 0.55, snowW); }
  // ---- the dirt track: two wheel ruts of packed earth and stones, grass and weeds down the middle, an edge that frays into the verge
  if (fd.g > 0.02) {
    float d = (fd.r * 255.0 - 128.0) / 16.0, a = abs(d), w1 = texture(tCol, vec3(p / 7.0, 8.0)).a - 0.5, w2 = texture(tCol, vec3(p / 23.0, 1.0)).a - 0.5;
    float body = (1.0 - smoothstep(1.25, 2.15, a + w1 * 0.9 + w2 * 0.9)) * smoothstep(0.15, 0.6, fd.g), rut = exp(-pow((a - 0.84) / 0.34, 2.0)), crown = exp(-pow(d / 0.34, 2.0));
    G t = ground(10.0, p / 2.3, far); t.c *= 0.92; G e = ground(11.0, p / 2.4, far); e.c *= 1.5; float shade = clamp(woods * 1.3, 0.0, 1.0); t = mixG(t, e, clamp(shade * 0.8 + w2 * 0.8, 0.0, 0.85) * (1.0 - rut * 0.5));
    float yard = (1.0 - smoothstep(0.05, 0.12, abs(d - 0.5625))) * (1.0 - smoothstep(0.0, 0.01, fwidth(d))); if (yard > 0.0) { G y = ground(11.0, p / 3.7 + w2, 0.6); y.c *= 1.9 * (0.75 + 0.5 * w1 + 0.5 * w2); t = mixG(t, y, yard * 0.8); rut *= 1.0 - yard; crown *= 1.0 - yard * 0.6; }   // a temple's yard: trodden earth, no ruts
    G m = ground(12.0, p / 2.1, far); t = mixG(t, m, clamp(crown * 0.95 * (0.75 + w1) + smoothstep(1.1, 1.7, a) * 0.8, 0.0, 1.0) * (1.0 - smoothstep(0.0, 0.2, slope - 0.25)));
    t.c *= 1.0 - 0.20 * rut; t.r = mix(t.r, 0.35, uSoaked * rut * 0.8);
    float sd = sign(d) * (a - 0.84) / 0.34 * rut * 0.30;                                                               // the ruts are pressed in
    vec2 across = vec2(dFdx(d), dFdy(d)); { vec2 px = dFdx(p), py = dFdy(p); float q = px.x * py.y - px.y * py.x; across = abs(q) > 1e-9 ? vec2(across.x * py.y - across.y * px.y, across.y * px.x - across.x * py.x) / q : vec2(0.0); across /= max(length(across), 1.0); }
    t.n = t.n * 1.15 - across * sd * (1.0 - far); g = mixG(g, t, body);
  }
  float fine = 1.0 - smoothstep(120.0, 900.0, dist) * 0.55;
  landN = normalize(vec3(no.x / max(no.y, 0.12) + g.n.x * fine, 1.0, no.z / max(no.y, 0.12) - g.n.y * fine)); landRough = mix(0.80, 1.0, clamp(g.r, 0.0, 1.0)); if (sandW > 0.5 || uSoaked > 0.05) landRough = min(landRough, max(g.r, 0.35));   // dry ground has next to no shine
  return max(g.c, vec3(0.0));
}`;
  const HEAD = "#define CLAY_OFF\n#define SKYLIGHT 2.6\n";          // (the open sky fills a hillside's shade far more than it does a street's)
  const uniforms = sh => { Object.assign(sh.uniforms, U); try { if (!U.tSeaNear.value) U.tSeaNear.value = waterHeightTexture(); } catch (e) { /* later */ } };
  const blanks = () => { if (!U.tCol.value) { U.tCol.value = arrayTex(1, 1, [90, 100, 60, 128]); U.tNor.value = arrayTex(1, 1, [128, 128, 230, 255]); } const px = c => { const t = new THREE.DataTexture(new Uint8Array(c), 1, 1, THREE.RGBAFormat); t.needsUpdate = true; return t; }; if (!U.tRelief.value) U.tRelief.value = px([128, 128, 128, 0]); if (!U.tField.value) U.tField.value = px([255, 0, 0, 0]); };
  L.terrainMaterial = function () {
    blanks(); L.load(); U.uWorld.value.set(CELL * (GRID_X - 1), CELL * (GRID_Z - 1)); U.uHalf.value.set(WORLD_X / 2, GROUND_Z / 2); U.uGrid.value.set(GRID_X, GRID_Z);
    const high = gfx.high, lean = tier() === "low", m = high ? new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.94, metalness: 0 }) : new THREE.MeshLambertMaterial({ vertexColors: true });
    m.onBeforeCompile = sh => {
      uniforms(sh);
      sh.vertexShader = HEAD + sh.vertexShader.replace("#include <common>", "#include <common>\nattribute vec4 splat;\nvarying vec3 vTW, vTN;\nvarying vec4 vSplat;\nvarying float vTDist;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\n  vTW = position; vTN = normal; vSplat = splat;").replace("#include <project_vertex>", "#include <project_vertex>\n  vTDist = -mvPosition.z;");
      sh.fragmentShader = HEAD + (lean ? "#define LAND_LEAN\n" : "") + sh.fragmentShader.replace("#include <common>", "#include <common>\n" + GROUND)
        .replace("#include <color_fragment>", "#include <color_fragment>\n  if (landReady > 0.5) diffuseColor.rgb = landGround(diffuseColor.rgb, vTN);" + (high ? "" : "\n  if (landOn) diffuseColor.rgb *= 1.75 * clamp(0.45 + 0.75 * dot(landN, normalize(vec3(-0.46, 0.75, 0.45))) / max(0.35, dot(normalize(vTN), normalize(vec3(-0.46, 0.75, 0.45)))), 0.55, 1.35);"))
        .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\n  if (landOn) roughnessFactor = landRough;")
        .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\n  if (landOn) normal = normalize((viewMatrix * vec4(landN, 0.0)).xyz);")
        .replace("#include <lights_fragment_end>", "#include <lights_fragment_end>\n  reflectedLight.indirectDiffuse *= SKYLIGHT;");
    };
    m.customProgramCacheKey = () => "land-ground-" + (high ? "h" : "l") + (lean ? "-lean" : "");
    return m;
  };

  // ================================================================ the tracks ===============================================================
  // Laid on the finished map: after every road, railway, airfield and landmark, and round all of them. First a place is found for each temple,
  // out of sight of the roads, then a track is brought to it from the nearest one; then a few more join roads the long way, over the hills.
  const TEMPLES = [["pagoda", "Suigetsu-ji", "水月寺"], ["inari", "Akane Inari", "茜稲荷"], ["zen", "Kazaoto-ji", "風音寺"], ["jizo", "Hotaru Jizō-dō", "蛍地蔵堂"], ["moss", "Kokeyama-dera", "苔山寺"], ["pagoda", "Hakuun-ji", "白雲寺"],
    ["zen", "Tsukikage-in", "月影院"], ["inari", "Komori Inari", "木守稲荷"], ["jizo", "Michikusa Jizō-dō", "道草地蔵堂"], ["moss", "Nemuri-dera", "眠寺"], ["zen", "Shigure-an", "時雨庵"], ["pagoda", "Seiran-ji", "青嵐寺"]];
  // Where a road was cut through a hill the hill was left standing beside it as a wall. It now falls back from the edge of the cut to a slope a
  // hillside can hold, steeper here and gentler there; ground that somebody graded stays as it was graded.
  function settle(W) {
    const H = W.height, GX = GRID_X, GZ = GRID_Z, N = GX * GZ, from = new Int32Array(N).fill(-1), dist = new Float32Array(N).fill(1e9), foot = new Float32Array(N), held = new Uint8Array(N); let n = 0;
    const hold = (x, z, r, y) => { for (let j = Math.max(0, Math.ceil((z - r) / CELL)); j <= Math.min(GZ - 1, Math.floor((z + r) / CELL)); j++) for (let i = Math.max(0, Math.ceil((x - r) / CELL)); i <= Math.min(GX - 1, Math.floor((x + r) / CELL)); i++) { const k = j * GX + i; if (Math.hypot(i * CELL - x, j * CELL - z) > r) continue; held[k] = 1; if (y !== undefined) { from[k] = k; dist[k] = 0; foot[k] = Math.max(y, H[k] > y + 25 ? y : H[k]); } } };
    const line = (P, r) => { for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i], k = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[2] - a[2]) / 12)); for (let j = 0; j <= k; j++) hold(lerp(a[0], b[0], j / k), lerp(a[2], b[2], j / k), r, lerp(a[1], b[1], j / k)); } };
    if (W.highway) line(W.highway.pts, W.highway.hw + 20); W.cities.forEach(c => (c.roads || []).forEach(r => { if (r.pts && r.link) line(r.pts, (r.halfWidth || 5) + 16); }));
    W.cities.forEach(c => (c.rails || []).forEach(r => { if (r.pts) line(r.pts, 14); }));
    (W.landmarks || []).concat(W.onsenSites || []).forEach(m => hold(m.x, m.z, 60));
    (W._roadKeepOut || []).forEach(k => hold(k.x, k.z, (k.r || Math.hypot(Math.max(-k.x0, k.x1), Math.max(-k.z0, k.z1))) + 20));
    nearestCells(from, dist, GX, GZ);
    for (let i = 0; i < N; i++) { const e = dist[i] * CELL; if (held[i] || e > 900 || from[i] < 0 || W.urban[i] > 0.02 || H[i] < 6) continue; const x = (i % GX) * CELL, z = ((i / GX) | 0) * CELL, cap = foot[from[i]] + 3 + e * (1.0 + (ridged(x / 240, z / 240, 6601, 3, 1.1) - 0.5) * 1.1); if (H[i] > cap) { H[i] = cap + Math.min((H[i] - cap) * 0.08, 14); n++; } }
    L.stats.settled = n;
  }
  L.settle = settle;
  L.plan = function (W) {
    W.tracks = []; W.temples = []; if (!L.on) return;
    settle(W);
    const H = W.height, GX = GRID_X, GZ = GRID_Z, hAt = W.sampleHeight, R0 = 120, grid = new Map(), pts = [];
    const put = (x, z, y, hw, road) => { const k = Math.floor(x / R0) + "," + Math.floor(z / R0); let l = grid.get(k); if (!l) grid.set(k, l = []); const q = [x, z, y, hw, road]; l.push(q); pts.push(q); };
    const near = (x, z, cap) => { let b = null, bd = cap; const r = Math.ceil(cap / R0), i0 = Math.floor(x / R0), j0 = Math.floor(z / R0); for (let i = i0 - r; i <= i0 + r; i++) for (let j = j0 - r; j <= j0 + r; j++) { const l = grid.get(i + "," + j); if (l) for (const q of l) { const d = Math.hypot(q[0] - x, q[1] - z); if (d < bd) { bd = d; b = q; } } } return b ? { q: b, d: bd } : null; };
    const feed = (P, hw, road, open) => { for (let i = 0; i < P.length; i++) { put(P[i][0], P[i][2], P[i][1], hw, open ? road : null); if (i) { const a = P[i - 1], b = P[i], n = Math.floor(Math.hypot(b[0] - a[0], b[2] - a[2]) / 15); for (let k = 1; k <= n; k++) { const t = k / (n + 1); put(lerp(a[0], b[0], t), lerp(a[2], b[2], t), lerp(a[1], b[1], t), hw, open ? road : null); } } } };
    // a track may leave any country road or a town's outer streets; it only has to keep off railways and the expressway
    W.cities.forEach(c => { (c.roads || []).forEach(r => { if (r.pts) feed(r.pts, r.halfWidth || 5, r, !r.elevated && (r.link || (r.halfWidth || 5) < 7)); }); (c.rails || []).forEach(r => { if (r.pts) feed(r.pts, 6, r, false); }); });
    if (W.highway) feed(W.highway.pts, W.highway.hw + 4, W.highway, false);
    const town = (x, z, m) => W.cities.some(c => c.bounds && x > c.bounds.x0 - m && x < c.bounds.x1 + m && z > c.bounds.z0 - m && z < c.bounds.z1 + m);
    const keep = (W._roadKeepOut || []).slice(), inKeep = (x, z, m) => keep.some(k => { if (k.r) return Math.hypot(x - k.x, z - k.z) < k.r + m; const l = toRectLocal(x, z, k.x, k.z, k.yaw); return l[0] > k.x0 - m && l[0] < k.x1 + m && l[1] > k.z0 - m && l[1] < k.z1 + m; });
    ((W.ski && W.ski.resorts) || []).forEach(r => { for (let k = 0; k <= 12; k++) keep.push({ x: lerp(r.base[0], r.top[0], k / 12), z: lerp(r.base[1], r.top[1], k / 12), r: 90 }); });
    (W.cities || []).forEach(c => { const V = c.village; if (V && V.paddies) V.paddies.forEach(p => keep.push({ x: p.x, z: p.z, r: Math.max(p.w, p.d) * 0.62 })); });
    const dry = (x, z) => hAt(x, z) > 2.6 && W.sampleLand(x, z) > 0.97 && W.sampleRiver(x, z) < 0.12 && W.sampleUrban(x, z) < 0.004;
    // ---- places for the temples
    const marks = (W.landmarks || []).concat(W.onsenSites || []), c = [];
    for (let x = 500; x < WORLD_X - 500; x += 70) for (let z = 500; z < WORLD_Z - 500; z += 70) {
      const h = hAt(x, z); if (h < 14 || h > 470 || !dry(x, z) || W.slopeAt(x, z) > 0.24) continue; const a = near(x, z, 950); if (!a || a.d < 170 || town(x, z, 160) || inKeep(x, z, 90)) continue;
      let rough = 0, wall = 0; for (let k = 0; k < 8; k++) { const q = hAt(x + Math.cos(k * 0.785) * 26, z + Math.sin(k * 0.785) * 26), f = hAt(x + Math.cos(k * 0.785) * 170, z + Math.sin(k * 0.785) * 170); rough = Math.max(rough, Math.abs(q - h)); wall = Math.max(wall, f - h); if (q < 4) rough = 99; } if (rough > 8.5) continue;
      if (marks.some(m => Math.hypot(m.x - x, m.z - z) < 260)) continue;
      c.push([x, z, rnd(Math.round(x), Math.round(z), 6203) * 3 + clamp(wall, 0, 60) * 0.03 - rough * 0.12 - Math.abs(a.d - 380) * 0.0016]);
    }
    c.sort((a, b) => b[2] - a[2]);
    for (const sep of [1500, 1150, 850]) for (const q of c) { if (W.temples.length >= TEMPLES.length) break; if (W.temples.some(t => Math.hypot(t.x - q[0], t.z - q[1]) < sep)) continue;
      // it faces downhill, and stands on a level terrace eased back into the slope
      const gx = hAt(q[0] + 20, q[1]) - hAt(q[0] - 20, q[1]), gz = hAt(q[0], q[1] + 20) - hAt(q[0], q[1] - 20), yaw = Math.atan2(-gx, -gz), y = hAt(q[0], q[1]), K = TEMPLES[W.temples.length], big = K[0] === "pagoda" || K[0] === "zen", r0 = big ? 42 : 34, r1 = r0 + 42;
      for (let j = Math.max(0, Math.floor((q[1] - r1) / CELL)); j <= Math.min(GZ - 1, Math.ceil((q[1] + r1) / CELL)); j++) for (let i = Math.max(0, Math.floor((q[0] - r1) / CELL)); i <= Math.min(GX - 1, Math.ceil((q[0] + r1) / CELL)); i++) { const d = Math.hypot(i * CELL - q[0], j * CELL - q[1]); if (d < r1 && H[j * GX + i] > 1) H[j * GX + i] = lerp(y, H[j * GX + i], sst(r0, r1, d)); }
      W.temples.push({ id: "temple" + W.temples.length, kind: K[0], name: K[1], jp: K[2], x: q[0], z: q[1], y: y, yaw: yaw, yard: big ? 25 : 19, gate: [q[0] + Math.sin(yaw) * (big ? 34 : 28), q[1] + Math.cos(yaw) * (big ? 34 : 28)] });
      keep.push({ x: q[0], z: q[1], r: big ? 30 : 24 }); if (W._roadKeepOut) W._roadKeepOut.push({ x: q[0], z: q[1], r: 40 }); }
    // ---- the way there
    const shut = new Uint8Array(GX * GZ); W._landShut = shut;
    for (let j = 0; j < GZ; j++) for (let i = 0; i < GX; i++) if (W.urban[j * GX + i] > 0.05) shut[j * GX + i] = 1;
    keep.forEach(k => { const r = (k.r || Math.hypot(Math.max(-k.x0, k.x1), Math.max(-k.z0, k.z1))) + 12; for (let j = Math.max(0, Math.floor((k.z - r) / CELL)); j <= Math.min(GZ - 1, Math.ceil((k.z + r) / CELL)); j++) for (let i = Math.max(0, Math.floor((k.x - r) / CELL)); i <= Math.min(GX - 1, Math.ceil((k.x + r) / CELL)); i++) { const x = i * CELL, z = j * CELL; let on; if (k.r) on = Math.hypot(x - k.x, z - k.z) < k.r + 4; else { const l = toRectLocal(x, z, k.x, k.z, k.yaw); on = l[0] > k.x0 - 6 && l[0] < k.x1 + 6 && l[1] > k.z0 - 6 && l[1] < k.z1 + 6; } if (on) shut[j * GX + i] = 1; } });
    const yardCell = new Uint8Array(GX * GZ); W.temples.forEach(t => { for (let j = Math.floor((t.z - 24) / CELL); j <= Math.ceil((t.z + 24) / CELL); j++) for (let i = Math.floor((t.x - 24) / CELL); i <= Math.ceil((t.x + 24) / CELL); i++) if (Math.hypot(i * CELL - t.x, j * CELL - t.z) < t.yard - 1) yardCell[j * GX + i] = 1; });
    const roadCell = new Uint8Array(GX * GZ); pts.forEach(q => { const i = Math.round(q[0] / CELL), j = Math.round(q[1] / CELL); if (i >= 0 && j >= 0 && i < GX && j < GZ) roadCell[j * GX + i] = q[4] ? 1 : 2; });
    const NB = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.4142], [-1, 1, 1.4142], [1, -1, 1.4142], [-1, -1, 1.4142]];
    const route = (sx, sz, gx, gz) => {
      const s = [Math.round(sx / CELL), Math.round(sz / CELL)], g = [Math.round(gx / CELL), Math.round(gz / CELL)], pad = 24, x0 = Math.max(1, Math.min(s[0], g[0]) - pad), x1 = Math.min(GX - 2, Math.max(s[0], g[0]) + pad), z0 = Math.max(1, Math.min(s[1], g[1]) - pad), z1 = Math.min(GZ - 2, Math.max(s[1], g[1]) + pad), w = x1 - x0 + 1, n = w * (z1 - z0 + 1);
      const cost = new Float32Array(n).fill(1e30), from = new Int32Array(n).fill(-1), heap = [], li = (x, z) => (z - z0) * w + x - x0;
      const push = it => { let i = heap.push(it) - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } }, pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = i * 2 + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
      cost[li(s[0], s[1])] = 0; push([0, s[0], s[1], 0]);
      while (heap.length) { const [, x, z, cc] = pop(); if (x === g[0] && z === g[1]) { const out = []; for (let v = li(x, z); v >= 0; v = from[v]) out.push([(v % w + x0) * CELL, (Math.floor(v / w) + z0) * CELL]); return out.reverse(); }
        if (cc > cost[li(x, z)]) continue; const h = H[z * GX + x];
        for (const [dx, dz, st] of NB) { const X = x + dx, Z = z + dz; if (X < x0 || X > x1 || Z < z0 || Z > z1) continue; const j = Z * GX + X, far = Math.hypot(X - s[0], Z - s[1]) > 2.5 && Math.hypot(X - g[0], Z - g[1]) > 2.5, hj = H[j], gr = Math.abs(hj - h) / (st * CELL);
          if (hj < 2.2 || W.river[j] > 0.2 || yardCell[j] || (far && (shut[j] || roadCell[j] === 2))) continue;
          const k = li(X, Z), v = cc + st * (1 + gr * gr * 170 + (gr > 0.22 ? 14 : 0) + (far && roadCell[j] ? 7 : 0) + rnd(X, Z, 6307) * 0.5); if (v < cost[k]) { cost[k] = v; from[k] = li(x, z); push([v + Math.hypot(X - g[0], Z - g[1]), X, Z, v]); } } }
      return null;
    };
    const lay = (a, path, b, name, extra) => {
      let P = [a].concat(path.slice(1, -1)).concat([b]);
      if (P.length > 6) for (let it = 0; it < 2; it++) P = P.map((q, i) => i < 1 || i > P.length - 2 ? q : [(P[i - 1][0] + q[0] * 1.4 + P[i + 1][0]) / 3.4, (P[i - 1][1] + q[1] * 1.4 + P[i + 1][1]) / 3.4]);
      // a track wanders: nobody surveyed it
      P = P.map((q, i) => i < 1 || i > P.length - 2 ? q : [q[0] + fbm(q[0] * 0.011, q[1] * 0.011, 6311, 2) * 9, q[1] + fbm(q[0] * 0.011, q[1] * 0.011, 6317, 2) * 9]);
      for (let it = 0; it < 3; it++) { const o = [P[0]]; for (let i = 0; i < P.length - 1; i++) { const u = P[i], v = P[i + 1]; if (i > 0) o.push([u[0] * 0.75 + v[0] * 0.25, u[1] * 0.75 + v[1] * 0.25]); if (i < P.length - 2) o.push([u[0] * 0.25 + v[0] * 0.75, u[1] * 0.25 + v[1] * 0.75]); } o.push(P[P.length - 1]); P = o; }
      // and it was dug out where it had to be: the sharpest banks under it are eased, along the line of it only
      { let ys = P.map(q => hAt(q[0], q[1])); for (let it = 0; it < 40; it++) ys = ys.map((y, i) => i < 3 || i > P.length - 4 ? y : (ys[i - 1] + y * 2 + ys[i + 1]) / 4); const nearest = new Map();
        P.forEach((q, n) => { const i0 = Math.round(q[0] / CELL), j0 = Math.round(q[1] / CELL); for (let j = j0 - 1; j <= j0 + 1; j++) for (let i = i0 - 1; i <= i0 + 1; i++) { const k = j * GX + i, d = Math.hypot(i * CELL - q[0], j * CELL - q[1]), b = nearest.get(k); if (!b || d < b[0]) nearest.set(k, [d, ys[n]]); } });
        nearest.forEach((b, k) => { if (H[k] < 2 || shut[k] || roadCell[k] || W.urban[k] > 0) return; H[k] = lerp(H[k], b[1], 0.8 * (1 - sst(CELL * 0.6, CELL * 1.4, b[0]))); }); }
      const t = Object.assign({ name: name, pts: P.map(q => [q[0], hAt(q[0], q[1]), q[1]]), hw: 1.7, len: 0 }, extra || {}); for (let i = 1; i < P.length; i++) t.len += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); W.tracks.push(t); return t;
    };
    // where a track leaves a road: at the edge of its tarmac, and never beside a rest area or a lookout, whose buildings it would run through
    const edge = (q, toX, toZ) => { const d = Math.hypot(toX - q[0], toZ - q[1]) || 1, o = q[3] + 0.2; return [q[0] + (toX - q[0]) / d * o, q[1] + (toZ - q[1]) / d * o]; };
    const field = q => (W.airports || []).some(a => Math.hypot(a.cx - q[0], a.cz - q[1]) < Math.max(a.sx, a.sz) / 2 + 80), open = pts.filter(q => q[4] && !field(q) && !inKeep(q[0], q[1], 30)), climb = p => { let up = 0, l = 0; for (let i = 1; i < p.length; i++) { up += Math.abs(hAt(p[i][0], p[i][1]) - hAt(p[i - 1][0], p[i - 1][1])); l += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); } return up / (l || 1); }, fits = path => path.every(p => dry(p[0], p[1]) || W.sampleUrban(p[0], p[1]) < 0.08);
    W.temples = W.temples.filter(t => {
      const o = open.map(q => [q, Math.hypot(q[0] - t.gate[0], q[1] - t.gate[1])]).sort((a, b) => a[1] - b[1]);
      let tried = 0, last = null; for (const [q, d] of o) { if (d > 1900 || tried >= 9) break; if (last && Math.hypot(last[0] - q[0], last[1] - q[1]) < 150) continue; last = q; tried++; const p = route(t.gate[0], t.gate[1], q[0], q[1]); if (!p || p.length < 4 || (climb(p) > 0.21 && tried < 8)) continue; const k = p[Math.max(0, p.length - 3)]; t.track = lay(t.gate, p, edge(q, k[0], k[1]), "the track to " + t.name, { temple: t.id }); return true; }
      return false;
    });
    const starts = open.filter(q => q[4].link && !town(q[0], q[1], 30)); let made = 0;
    for (let k = 0; k < 420 && made < 12 && starts.length; k++) {
      const a = starts[Math.floor(rnd(k, 1, 6401) * starts.length)], b = starts[Math.floor(rnd(k, 2, 6401) * starts.length)], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (d < 500 || d > 2300) continue;
      if (W.tracks.some(t => { const e = t.pts[t.pts.length - 1], s = t.pts[0]; return [e, s].some(p => Math.hypot(p[0] - a[0], p[2] - a[1]) < 300 || Math.hypot(p[0] - b[0], p[2] - b[1]) < 300); })) continue;
      const p = route(a[0], a[1], b[0], b[1]); if (!p) continue; let along = 0, l = 0; p.forEach((q, i) => { if (i) l += Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]); const n = near(q[0], q[1], 40); if (n && i > 2 && i < p.length - 3) along++; }); if (along > p.length * 0.12 || l > d * 1.9 || climb(p) > 0.15) continue;
      const m = p[2], n = p[p.length - 3]; lay(edge(a, m[0], m[1]), p, edge(b, n[0], n[1]), "a forest track"); made++;
    }
    const km = W.tracks.reduce((s, t) => s + t.len, 0) / 1000; console.log("[Konto] land: " + W.temples.length + " temples off the road, " + W.tracks.length + " dirt tracks (" + km.toFixed(1) + " km)");
  };

  // ================================================================ the plants ===============================================================
  const WINDY = () => WIND_VERT.replace("uniform float uWindTime, uWindStrength; uniform vec2 uWindDir; uniform vec3 uPush;", "");
  const PLACE = () => `
attribute vec2 aCell; attribute float aTip;
uniform sampler2D tHeights, tField, tTint; uniform vec2 uWorld, uGrid; uniform float uSp, uR, uTop; uniform vec3 uEye;
uniform float uWindTime, uWindStrength; uniform vec2 uWindDir; uniform vec3 uPush;
${WINDY()}
float pHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float pNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(pHash(i), pHash(i + vec2(1.0, 0.0)), f.x), mix(pHash(i + vec2(0.0, 1.0)), pHash(i + vec2(1.0, 1.0)), f.x), f.y); }
// the ground exactly as it is drawn: the same two triangles to a square
vec3 pGround(vec2 p) { vec2 q = clamp(p / uWorld * (uGrid - 1.0), vec2(0.0), uGrid - 1.01), i = floor(q), f = q - i; ivec2 c = ivec2(i); float a = texelFetch(tHeights, c, 0).r, b = texelFetch(tHeights, c + ivec2(0, 1), 0).r, d = texelFetch(tHeights, c + ivec2(1, 0), 0).r, e = texelFetch(tHeights, c + ivec2(1, 1), 0).r; float cell = uWorld.x / (uGrid.x - 1.0);
  return f.x + f.y <= 1.0 ? vec3(a + f.x * (d - a) + f.y * (b - a), (d - a) / cell, (b - a) / cell) : vec3(e + (1.0 - f.x) * (b - e) + (1.0 - f.y) * (d - e), (e - b) / cell, (e - d) / cell); }`;
  // a kind of plant: what it is made of, how far apart, how far out, and the rule that says where it grows (k: 0 to 1, size: metres, tone: colour)
  const blades = (o) => { const P = [], C = [], T = [], I = []; let s = 7; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    for (let b = 0; b < o.n; b++) { const a = r() * 6.283, out = Math.sqrt(r()) * o.spread, lean = o.lean * (0.35 + r()), h = o.h * (0.55 + r() * 0.6), w = o.w * (0.7 + r() * 0.5), cx = Math.cos(a) * out, cz = Math.sin(a) * out, f = a + (r() - 0.5) * 1.6, ax = Math.cos(f), az = Math.sin(f), sx = -az * w, sz = ax * w, base = P.length / 3, tone = 0.8 + r() * 0.4, g = o.segs;
      for (let k = 0; k <= g; k++) { const t = k / g, y = h * t * (1 - 0.22 * t * lean), d = lean * h * t * t, wd = k === g ? 0 : (o.belly ? Math.sin(Math.PI * (0.12 + t * 0.8)) : 1 - t * 0.55), c = [0, 1, 2].map(j => lerp(o.low[j], o.top[j], Math.pow(t, 0.8)) * tone); if (k < g) { P.push(cx + ax * d - sx * wd, y, cz + az * d - sz * wd, cx + ax * d + sx * wd, y, cz + az * d + sz * wd); C.push(...c, ...c); T.push(t, t); } else { P.push(cx + ax * d, y, cz + az * d); C.push(...c); T.push(1); } }
      for (let k = 0; k < g - 1; k++) { const q = base + k * 2; I.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } const q = base + (g - 1) * 2; I.push(q, q + 1, q + 2); }
    return { P, C, T, I }; };
  const join = list => { const o = { P: [], C: [], T: [], I: [] }; list.forEach(a => { const b = o.P.length / 3; o.P.push(...a.P); o.C.push(...a.C); o.T.push(...a.T); a.I.forEach(i => o.I.push(i + b)); }); return o; };
  const flower = () => { const st = blades({ n: 3, spread: 0.10, lean: 0.25, h: 0.5, w: 0.006, segs: 2, low: [0.30, 0.42, 0.16], top: [0.42, 0.56, 0.22] }), o = { P: [], C: [], T: [], I: [] };
    for (let k = 0; k < 3; k++) { const e = (k + 1) * 5 - 1, x = st.P[e * 3], y = st.P[e * 3 + 1], z = st.P[e * 3 + 2]; for (let p = 0; p < 6; p++) { const a = p / 6 * 6.283, b = a + 0.62, c = a - 0.62, r = 0.05, i = o.P.length / 3; o.P.push(x, y, z, x + Math.cos(c) * r * 0.8, y + 0.016, z + Math.sin(c) * r * 0.8, x + Math.cos(a) * r * 1.25, y + 0.010, z + Math.sin(a) * r * 1.25, x + Math.cos(b) * r * 0.8, y + 0.016, z + Math.sin(b) * r * 0.8); o.C.push(9, 7, 1, 10, 10, 10, 10.5, 10.5, 10.5, 10, 10, 10); o.T.push(1, 1, 1, 1); o.I.push(i, i + 1, i + 2, i, i + 2, i + 3); } }
    return join([st, blades({ n: 4, spread: 0.1, lean: 0.9, h: 0.26, w: 0.012, segs: 2, low: [0.28, 0.40, 0.15], top: [0.42, 0.58, 0.24] }), o]); };
  const sasa = () => { const o = { P: [], C: [], T: [], I: [] }; let s = 91; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };   // bamboo grass: broad leaves in fans on thin canes
    for (let c = 0; c < 4; c++) { const a = r() * 6.283, x = Math.cos(a) * 0.22 * r(), z = Math.sin(a) * 0.22 * r(), h = 0.38 + r() * 0.38; for (let l = 0; l < 5; l++) { const f = l * 1.25 + a + r() * 0.5, y = h * (0.72 + l * 0.07), L2 = 0.20 + r() * 0.12, w = 0.030, ax = Math.cos(f), az = Math.sin(f), i = o.P.length / 3, t = 0.85 + r() * 0.3; o.P.push(x, y, z, x + ax * L2 * 0.45 - az * w, y + 0.035, z + az * L2 * 0.45 + ax * w, x + ax * L2 * 0.45 + az * w, y + 0.035, z + az * L2 * 0.45 - ax * w, x + ax * L2, y - 0.045, z + az * L2); o.C.push(0.20 * t, 0.34 * t, 0.12 * t, 0.34 * t, 0.50 * t, 0.17 * t, 0.34 * t, 0.50 * t, 0.17 * t, 0.50 * t, 0.58 * t, 0.28 * t); const k = h + 0.1; o.T.push(k, k, k, 1); o.I.push(i, i + 1, i + 2, i + 1, i + 3, i + 2); }
      const i = o.P.length / 3; o.P.push(x - 0.006, 0, z, x + 0.006, 0, z, x, h, z); o.C.push(0.3, 0.34, 0.14, 0.3, 0.34, 0.14, 0.36, 0.44, 0.18); o.T.push(0, 0, h); o.I.push(i, i + 1, i + 2); }
    return o; };
  const plume = () => { const st = blades({ n: 12, spread: 0.26, lean: 0.85, h: 1.15, w: 0.018, segs: 2, low: [0.36, 0.42, 0.18], top: [0.66, 0.68, 0.34] }), o = { P: [], C: [], T: [], I: [] }; let s = 17; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };   // susuki: pampas grass, silver plumes that bend with the wind
    for (let k = 0; k < 6; k++) { const a = r() * 6.283, x = Math.cos(a) * 0.1, z = Math.sin(a) * 0.1, h = 1.25 + r() * 0.55, l = 0.22 + r() * 0.3, X = x + Math.cos(a) * l, Z = z + Math.sin(a) * l, i = o.P.length / 3; o.P.push(x - 0.005, 0, z, x + 0.005, 0, z, X, h, Z); o.C.push(0.5, 0.5, 0.26, 0.5, 0.5, 0.26, 0.72, 0.64, 0.42); o.T.push(0, 0, 0.9); o.I.push(i, i + 1, i + 2);
      // the head: a brush of fine threads that starts up the stalk and nods over to one side, each a sliver two hands long
      for (let q = 0; q < 15; q++) { const t = q / 14, f = a + (q % 2 ? 1 : -1) * (0.15 + 0.75 * r()) * (1 - t * 0.5), j = o.P.length / 3, b = 0.80 + 0.19 * t, bx = lerp(x, X, b), by = h * b, bz = lerp(z, Z, b), e = 0.24 - 0.07 * t + r() * 0.05, out = e * (0.30 + 0.34 * t), up = e * (0.86 - 0.62 * t * t), w = 0.0065, wx = -Math.sin(a) * w, wz = Math.cos(a) * w, g = 0.86 + r() * 0.22;
        o.P.push(bx - wx, by - w, bz - wz, bx + wx, by + w, bz + wz, bx + Math.cos(f) * out, by + up, bz + Math.sin(f) * out); o.C.push(0.46 * g, 0.36 * g, 0.22 * g, 0.50 * g, 0.40 * g, 0.25 * g, 0.74 * g, 0.64 * g, 0.47 * g); o.T.push(0.92, 0.92, 1); o.I.push(j, j + 1, j + 2); } }
    return join([st, o]); };
  const KINDS = L.kinds = {
    meadow: { sp: 0.34, P: 9, R: 25, grows: "any", make: () => blades({ n: 11, spread: 0.24, lean: 0.8, h: 0.44, w: 0.0095, segs: 2, low: [0.62, 0.72, 0.36], top: [1.25, 1.32, 0.72] }), rule: "k = open * (1.0 - 0.15 * woods); size = (0.62 + 0.75 * n1) * mix(1.0, 0.85, woods) * mix(1.0, 0.45, rut); k = max(k, rut * 0.5 * step(d, 0.42));" },
    grass: { sp: 0.62, P: 24, R: 84, from: 18, grows: "any", make: () => blades({ n: 9, spread: 0.40, lean: 0.8, h: 0.48, w: 0.024, segs: 1, low: [0.66, 0.76, 0.38], top: [1.2, 1.26, 0.70] }), rule: "k = open * (1.0 - 0.15 * woods); size = (0.66 + 0.7 * n1) * mix(1.0, 0.85, woods);" },
    tall: { sp: 1.5, P: 21, R: 84, grows: "open", make: plume, rule: "k = open * (1.0 - woods) * smoothstep(0.56, 0.72, n2 + verge * 0.10) * 0.8; size = 0.75 + 0.5 * n1; own = 1.0; tone = vec3(1.9);" },
    flowers: { sp: 0.6, P: 12, R: 32, grows: "open", make: flower, rule: "float patchy = pNoise(p * 0.055 + 31.0); k = open * (1.0 - woods * 0.8) * smoothstep(0.55, 0.74, patchy + verge * 0.13) * 0.55; size = 0.7 + 0.6 * r2; own = 1.0; float hue = fract(floor(pNoise(p * 0.021 + 7.0) * 9.0) * 0.37 + step(0.82, r3) * 0.4); petal = hue < 0.28 ? vec3(0.95, 0.42, 0.66) : hue < 0.52 ? vec3(0.96, 0.95, 0.90) : hue < 0.74 ? vec3(0.98, 0.80, 0.16) : vec3(0.52, 0.42, 0.90);" },
    sasa: { sp: 0.8, P: 16, R: 48, grows: "wood", make: sasa, rule: "k = open * smoothstep(0.22, 0.5, woods) * smoothstep(0.26, 0.48, n2) * 0.95; size = 0.8 + 0.7 * n1; own = 1.0;" },
    fern: { sp: 1.3, P: 10.4, R: 28, grows: "wood", model: "nature_fern", parts: /_a$/, rule: "k = open * smoothstep(0.18, 0.45, woods) * smoothstep(0.22, 0.48, pNoise(p * 0.07 + 90.0)); size = 0.9 + 0.9 * r2; own = 1.0; tone = vec3(1.9, 2.0, 1.2);" },
    herb: { sp: 2.6, P: 10.4, R: 22, grows: "open", model: "nature_shrub_a", parts: /_d$/, rule: "k = open * smoothstep(0.45, 0.68, pNoise(p * 0.06 + 50.0) + verge * 0.12) * 0.7; size = 1.0 + 0.8 * r2; own = 1.0; tone = vec3(1.5, 1.55, 1.2);" }
  };
  // how far out, by graphics tier; 0 leaves the plants to the older, sparser grass
  const REACH = L.reach = { low: 0, medium: 0.7, high: 1, ultra: 1.3 };
  const material = (K, map) => {
    const m = new THREE.MeshLambertMaterial({ vertexColors: !map, map: map || null, alphaTest: map ? 0.42 : 0, side: THREE.DoubleSide });
    K.u = { uSp: { value: K.sp }, uR: { value: K.R } };
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, U, WIND.U, K.u); sh.fragmentShader = HEAD + sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vTone;").replace("#include <color_fragment>", "#include <color_fragment>\n  diffuseColor.rgb *= vTone;").replace(/#include <(lights_fragment_begin|aomap_fragment)>/, "#include <$1>").replace(/gl_FrontFacing/g, "true");
      sh.vertexShader = "varying vec3 vTone;\n" + sh.vertexShader.replace("#include <common>", "#include <common>\n" + PLACE())
        .replace("#include <beginnormal_vertex>", "vec3 objectNormal = vec3(normal.x * 0.3, 1.0, normal.z * 0.3);")
        .replace("#include <begin_vertex>", `
  vec3 transformed; { vec2 cell = floor(modelMatrix[3].xz / uSp + 0.5) + aCell; float r1 = pHash(cell), r2 = pHash(cell + 17.3), r3 = pHash(cell + 41.7), r4 = pHash(cell + 73.1);
    vec2 p = (cell + vec2(r1, r2) * 0.92) * uSp; float dist = distance(p, uEye.xz); vec4 f = texture2D(tField, (p / 4.0 + 0.5) / vec2(textureSize(tField, 0))); vec3 g = pGround(p); float steep = length(g.yz);
    float n1 = pNoise(p * 0.11), n2 = pNoise(p * 0.035 + 11.0), d = abs(f.r * 255.0 - 128.0) / 16.0, track = f.g * (1.0 - smoothstep(1.45, 2.3, d + (n1 - 0.5) * 0.5)), rut = track, verge = f.g * (1.0 - smoothstep(2.5, 6.0, d)), woods = f.a;
    float open = smoothstep(0.35, 0.75, f.b) * (1.0 - smoothstep(0.03, 0.3, track)) * (1.0 - smoothstep(0.62, 0.88, steep)) * smoothstep(2.2, 3.4, g.x) * (1.0 - smoothstep(uTop * 0.50, uTop * 0.60, g.x));
    float k = 0.0, size = 1.0, own = 0.0; vec3 tone = vec3(1.0), petal = vec3(1.0);
    ${K.rule}
    k *= 1.0 - smoothstep(uR * 0.72, uR, dist)${K.from ? " * 1.0; k *= smoothstep(" + K.from.toFixed(1) + " * uR / " + K.R.toFixed(1) + ", " + (K.from * 1.35).toFixed(1) + " * uR / " + K.R.toFixed(1) + ", dist)" : ""};
    if (r4 >= k) { transformed = vec3(0.0, -4000.0, 0.0); vTone = vec3(0.0); }
    else {
      float a = r3 * 6.28318, ca = cos(a), sa = sin(a), s = size * (0.8 + 0.4 * r2) * min(1.0, (k - r4) * 9.0 + 0.25); vec3 v = position * s; v = vec3(v.x * ca - v.z * sa, v.y, v.x * sa + v.z * ca); v.y += dot(v.xz, g.yz);
      vec3 w = vec3(p.x, g.x - 0.02, p.y) + v; float tip = clamp(aTip, 0.0, 1.0); w += windBend(w, p, tip * tip) * s * 0.55;
      transformed = w - modelMatrix[3].xyz;
      // the grass is the colour of the ground it grows out of, greener and brighter towards the tip
      vec3 t = texture2D(tTint, (p / uWorld * (uGrid - 1.0) + 0.5) / uGrid).rgb; t = t * t * vec3(1.02, 1.22, 0.86); t = mix(t, vec3(0.115, 0.160, 0.040), 0.35);
      vTone = own > 0.5 ? tone * (0.60 + 0.25 * r1) : t * (1.75 + 0.7 * n2 + 0.5 * r1) * mix(1.0, 0.72, woods);
      if (own > 0.5) vTone *= mix(1.0, 0.72, woods);
      ${map ? "" : "if (color.r > 8.0) vTone = (color.g < 8.0 ? vec3(0.085, 0.055, 0.01) : petal * petal * 0.085) ; else if (own > 0.5) vTone *= 0.62;"}
    } }`);
    };
    m.customProgramCacheKey = () => "land-plant-" + K.name; return m;
  };
  function plantGeometry(K, g) {
    const q = new THREE.InstancedBufferGeometry(), n = Math.round(K.P / K.sp), c = new Float32Array(n * n * 2); K.P = n * K.sp; for (let i = 0; i < n * n; i++) { c[i * 2] = i % n; c[i * 2 + 1] = (i / n) | 0; }
    if (g.P) { q.setAttribute("position", new THREE.Float32BufferAttribute(g.P, 3)); q.setAttribute("color", new THREE.Float32BufferAttribute(g.C, 3)); q.setAttribute("aTip", new THREE.Float32BufferAttribute(g.T, 1)); q.setIndex(g.I); q.computeVertexNormals(); }
    else { ["position", "normal", "uv"].forEach(k => q.setAttribute(k, g.attributes[k])); q.setIndex(g.index); const p = g.attributes.position, t = new Float32Array(p.count); let top = 0.01; for (let i = 0; i < p.count; i++) top = Math.max(top, p.getY(i)); for (let i = 0; i < p.count; i++) t[i] = clamp(p.getY(i) / top, 0, 1) * 0.6; q.setAttribute("aTip", new THREE.BufferAttribute(t, 1)); }
    q.setAttribute("aCell", new THREE.InstancedBufferAttribute(c, 2)); q.instanceCount = n * n; q.boundingSphere = new THREE.Sphere(new THREE.Vector3(K.P / 2, 1, K.P / 2), K.P * 0.95); K.tris = q.index.count / 3; return q;
  }
  const loadModel = name => new Promise((ok, no) => new THREE.GLTFLoader().load("props/" + name + ".glb", ok, undefined, no));
  // the parts of a model as one geometry, standing on the ground
  function mergeModel(gl, want) { const P = [], Nn = [], Uv = [], I = []; let map = null, mat = null; gl.scene.updateMatrixWorld(true); gl.scene.traverse(o => { if (!o.isMesh || (want && !want.test(o.name) && !want.test(o.parent.name))) return; const g = o.geometry, p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv, b = P.length / 3, v = new THREE.Vector3(), m = new THREE.Matrix4().extractRotation(o.matrixWorld), q = new THREE.Box3().setFromBufferAttribute(p), cx = (q.min.x + q.max.x) / 2, cz = (q.min.z + q.max.z) / 2, sc = o.getWorldScale(new THREE.Vector3()).x; mat = o.material; map = mat.map; for (let i = 0; i < p.count; i++) { v.set((p.getX(i) - cx) * sc, p.getY(i) * sc, (p.getZ(i) - cz) * sc).applyMatrix4(m); P.push(v.x, v.y, v.z); v.set(n.getX(i), n.getY(i), n.getZ(i)).applyMatrix4(m); Nn.push(v.x, v.y, v.z); Uv.push(u.getX(i), u.getY(i)); } for (let i = 0; i < g.index.count; i++) I.push(g.index.getX(i) + b); });
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(Nn, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(Uv, 2)); g.setIndex(I); return { g, map, mat }; }
  const pool = (K, geo, mat) => { K.geo = geo; K.mat = mat; K.cells = new Map(); K.free = []; K.at = null; };
  function plantsBuild() {
    const k = REACH[tier()] * (window.GPU_GUARD && GPU_GUARD.legacy ? 0 : 1); L.reachK = k; if (!k) return;
    Object.keys(KINDS).forEach(name => { const K = KINDS[name]; if (K.geo) { K.cells.forEach(m => L.group.add(m)); return; } K.name = name; K.R0 = K.R;
      if (!K.model) { const g = plantGeometry(K, K.make()); pool(K, g, material(K)); K.u.uR.value = K.R * k; return; }
      if (K.coming || !THREE.GLTFLoader) return; K.coming = loadModel(K.model).then(gl => { const q = mergeModel(gl, K.parts), g = plantGeometry(K, q.g); pool(K, g, material(K, q.map)); K.u.uR.value = K.R * k; }).catch(e => console.warn("[Konto] land: " + K.model, e)); });
  }
  // can anything of this kind stand in this square? (open ground, woodland, or either)
  const grows = (x, z, s, where) => { const d = F.d; for (let j = Math.floor(z / 4); j <= Math.ceil((z + s) / 4); j++) for (let i = Math.floor(x / 4); i <= Math.ceil((x + s) / 4); i++) if (i >= 0 && j >= 0 && i < F.w && j < F.h) { const k = (j * F.w + i) * 4; if (d[k + 2] > 90 && (where === "any" || (where === "wood" ? d[k + 3] > 46 : d[k + 3] < 200))) return true; } return false; };
  function plantsMove(cam) {
    const gy = world.sampleHeight(cam.x, cam.z), up = cam.y - gy;
    for (const name in KINDS) { const K = KINDS[name]; if (!K.geo) continue; const R = up > 60 ? 0 : K.R * L.reachK, P = K.P, ci = Math.floor(cam.x / P), cj = Math.floor(cam.z / P), key = R ? ci + "," + cj : "none"; if (K.at === key) continue; K.at = key;
      const want = new Set(), n = Math.ceil(R / P) + 1; if (R) for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) { const x = (ci + i) * P, z = (cj + j) * P, dx = Math.max(0, Math.abs(i) - 1) * P, dz = Math.max(0, Math.abs(j) - 1) * P; if (dx * dx + dz * dz < R * R && grows(x, z, P, K.grows)) want.add((ci + i) + "," + (cj + j)); }
      K.cells.forEach((m, k) => { if (!want.has(k)) { K.cells.delete(k); m.visible = false; K.free.push(m); } });
      want.forEach(k => { if (K.cells.has(k)) return; let m = K.free.pop(); if (!m) { m = new THREE.Mesh(K.geo, K.mat); m.receiveShadow = true; m.castShadow = false; m.matrixAutoUpdate = false; m.userData.land = true; } if (m.parent !== L.group) L.group.add(m); const q = k.split(","), x = q[0] * P, z = q[1] * P; m.position.set(x, world.sampleHeight(x + P / 2, z + P / 2), z); m.updateMatrix(); m.updateMatrixWorld(true); m.visible = true; K.cells.set(k, m); }); }
  }

  // ================================================================ the stones ===============================================================
  // Mossy boulders under the trees, loose blocks on the high ground, and crags that break the line of a steep slope. Found a square at a time
  // from a hash of where they stand, so they are where they were when you come back; drawn as six instanced shapes.
  const ST = { tile: 120, cache: new Map(), meshes: [], at: null, cap: 420 };
  function stonesIn(i, j) {
    const key = i + "," + j; let l = ST.cache.get(key); if (l) return l; l = []; const S = ST.tile, sp = 7.5, n = S / sp;
    for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) { const ix = i * n + a, iz = j * n + b, r = rnd(ix, iz, 6503); if (r > 0.20) continue; const x = (ix + rnd(ix, iz, 6505)) * sp, z = (iz + rnd(ix, iz, 6507)) * sp; if (x < 40 || z < 40 || x > WORLD_X - 40 || z > WORLD_Z - 40 || vegBlocked(x, z)) continue;
      const h = world.sampleHeight(x, z); if (h < 5 || world.sampleUrban(x, z) > 0.02) continue; const s = world.slopeAt(x, z), q = F.d ? F.d[(Math.round(z / 4) * F.w + Math.round(x / 4)) * 4 + 3] / 255 : 0, high = sst(world.highest * 0.42, world.highest * 0.6, h); const t = L.trackAt(x, z); if (t !== null && t < 3.2) continue;
      const chance = clamp(sst(0.42, 0.85, s) * 0.95 + high * 0.45 + q * 0.16 + 0.012, 0, 1); if (r / 0.20 > chance) continue; const u = rnd(iz, ix, 6511), size = s > 0.55 || high > 0.5 ? 0.5 + Math.pow(u, 4) * 3.4 : 0.22 + Math.pow(u, 3) * 0.85; l.push([x, h, z, size, rnd(iz, ix, 6513), q * (1 - high)]); }
    if (ST.cache.size > 900) ST.cache.clear(); ST.cache.set(key, l); return l;
  }
  function stonesBuild() {
    if (ST.coming || !THREE.GLTFLoader || (window.GPU_GUARD && GPU_GUARD.legacy)) { ST.meshes.forEach(m => L.group.add(m)); return; }
    ST.coming = loadModel("nature_stones").then(gl => { let mat = null; const gs = []; gl.scene.traverse(o => { if (o.isMesh) { gs.push(mergeModel({ scene: gl.scene }, new RegExp("^" + (o.parent.name && o.parent !== gl.scene && !o.name ? o.parent.name : o.name) + "$")).g); mat = o.material; } });
      const m = gfx.high ? new THREE.MeshStandardMaterial({ map: mat.map, normalMap: mat.normalMap, roughnessMap: mat.roughnessMap, roughness: 1, metalness: 0 }) : new THREE.MeshLambertMaterial({ map: mat.map }); m.onBeforeCompile = sh => { sh.fragmentShader = HEAD + sh.fragmentShader.replace("#include <lights_fragment_end>", "#include <lights_fragment_end>\n  reflectedLight.indirectDiffuse *= SKYLIGHT;"); }; m.customProgramCacheKey = () => "land-stone";
      gs.forEach(g => { g.computeVertexNormals(); const q = new THREE.InstancedMesh(g, m, ST.cap); q.setColorAt(0, new THREE.Color(1, 1, 1)); q.count = 0; q.frustumCulled = false; q.castShadow = q.receiveShadow = true; ST.meshes.push(q); L.group.add(q); }); ST.at = null; }).catch(e => console.warn("[Konto] land: stones", e));
  }
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();
  function stonesMove(cam) {
    if (!ST.meshes.length) return; const k = ({ low: 0.45, medium: 0.7, high: 1, ultra: 1.35 })[tier()] || 1, S = ST.tile, key = Math.floor(cam.x / 30) + "," + Math.floor(cam.z / 30); if (ST.at === key) return; ST.at = key;
    const R = 620 * k, n = Math.ceil(R / S), ci = Math.floor(cam.x / S), cj = Math.floor(cam.z / S), all = []; for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) for (const q of stonesIn(ci + i, cj + j)) { const d = Math.hypot(q[0] - cam.x, q[2] - cam.z); if (d < R * clamp(0.14 + q[3] * 0.42, 0, 1)) all.push([d / (0.3 + q[3]), q]); }
    all.sort((a, b) => a[0] - b[0]); const cnt = ST.meshes.map(() => 0);
    for (const [, q] of all) { const i = Math.floor(q[4] * 997) % ST.meshes.length; if (cnt[i] >= ST.cap) continue; const g = world.slopeAt(q[0], q[2]); _e.set((q[4] - 0.5) * 0.7, q[4] * 61, (q[4] * 7 % 1 - 0.5) * 0.7); _q.setFromEuler(_e); const s = q[3]; _m.compose(_p.set(q[0], q[1] - s * (0.25 + g * 0.45), q[2]), _q, _s.set(s, s * (0.8 + q[4] * 0.6), s)); ST.meshes[i].setMatrixAt(cnt[i], _m); const v = 0.75 + (q[4] * 13 % 1) * 0.4, mo = q[5]; ST.meshes[i].setColorAt(cnt[i]++, _c.setRGB(v * lerp(0.98, 0.82, mo), v, v * lerp(1.0, 0.72, mo))); }
    ST.meshes.forEach((m, i) => { m.count = cnt[i]; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }); L.stats.stones = cnt.reduce((a, b) => a + b, 0);
  }

  // ---- every frame: move the rings when the camera has crossed into a new square; otherwise nothing at all
  L.tick = function () {
    if (!L.group || !L.usable() || typeof camera === "undefined" || !camera || !world) return; let show = L.ready.value > 0.5; try { if (typeof interior !== "undefined" && interior.active) show = false; } catch (e) { /* none */ } L.group.visible = show; if (!show) return;
    try { U.uSoaked.value = (typeof wx === "object" && wx && wx.rain) || 0; } catch (e) { /* dry */ }
    const c = camera.position; if (c.x < -200 || c.z < -200 || c.x > WORLD_X + 200 || c.z > WORLD_Z + 200) { L.group.visible = false; return; }
    U.uEye.value.copy(c); if (L.reachK) plantsMove(c); stonesMove(c);
  };

  L.build = function (W) {
    if (!L.usable()) return; const t0 = performance.now();
    U.uWorld.value.set(CELL * (GRID_X - 1), CELL * (GRID_Z - 1)); U.uHalf.value.set(WORLD_X / 2, GROUND_Z / 2); U.uGrid.value.set(GRID_X, GRID_Z); blanks(); L.load();
    L.group = new THREE.Group(); L.group.name = "land"; (veg.root || scene).add(L.group); ST.at = null; for (const k in KINDS) KINDS[k].at = null;
    (W.temples || []).forEach(t => vegDisc(t.x, t.z, t.yard - 3));
    bakeRelief(W); const t1 = performance.now(); buildField(W); U.uTop.value = W.highest || 1500; U.uTreeFar.value = vegRadius().tree; U.tSeaNear.value = waterHeightTexture();
    (W.tracks || []).forEach(t => { for (let i = 1; i < t.pts.length; i++) vegSeg([t.pts[i - 1][0], t.pts[i - 1][2]], [t.pts[i][0], t.pts[i][2]], 3.4); });
    plantsBuild(); stonesBuild();
    L.stats.ms = [Math.round(t1 - t0), Math.round(performance.now() - t1)];
    console.log("[Konto] land: relief " + L.stats.relief + ", " + (W.tracks || []).length + " dirt tracks, " + (W.temples || []).length + " temples");
  };
  L.report = () => Object.assign({ version: L.version, on: L.on, ready: L.ready.value, tracks: ((typeof world !== "undefined" && world && world.tracks) || []).length }, L.stats);
})();
