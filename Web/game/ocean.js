// The sea you see (window.SEA, off with ?sea=0, which leaves the older water in konto.html).
//
// The waves themselves belong to the engine (Engine/src/vehicles/Sea.js): long swell arriving in sets, the wind's chop on top of it, and
// breakers that come in along the shore. This file draws them: it hands the engine's numbers to the shader every frame, so the boats
// (game/boat-hook.js, and the moored ones in konto.html) float on exactly the water that is on screen.
//
//   the mesh     a disc of water under the camera, half a metre fine at your feet and reaching out nearly two kilometres, displaced by the
//                waves; past it a flat sheet to the horizon that keeps the same waves in its shading
//   the surface  worked out per pixel from the same waves plus fine ripples; waves too small for a pixel turn into roughness, so the far sea
//                is a soft sheen with a glitter path under the sun and never a shimmer
//   the colour   the real sky over the game (its gradient, its clouds, its sun) reflected by Fresnel, the sea bed showing through clear
//                shallows, blue-green depth, light coming through the thin tops of the waves
//   the foam     where crests fold, where breakers topple and trail off, and along the edge of each wave as it runs up the sand
//
// The weather drives it: a clear day has an easy swell, a storm nearly doubles it and covers it in whitecaps. Console: SEA.force("storm"),
// SEA.force(null) gives it back to the weather, SEA.state(). Tests: node Game/tools/sea-test.mjs
(function () {
  "use strict";
  if (/[?&]sea=0\b/.test(location.search)) return;
  if (!window.SHIGOTO || !SHIGOTO.Sea || typeof window.waterMaterial !== "function") { console.warn("[Konto] sea: this engine build has none"); return; }
  const old = { material: window.waterMaterial, patch: window.waterPatch, update: window.updateWater, boats: window.updateBoats };
  const sea = new SHIGOTO.Sea(), A = sea.uniforms();
  const S = window.SEA = { on: true, sea: sea, field: null, patch: null, forced: null, force: n => { S.forced = n; }, mats: [] };

  // What each graphics tier spends: how far the displaced disc reaches, how finely it is cut, and how many waves and layers a pixel gets.
  const LEVEL = {
    low:    { R: 800,  rings: 84,  seg: 128, lean: true },
    medium: { R: 1200, rings: 120, seg: 176, lean: false },
    high:   { R: 1900, rings: 180, seg: 272, lean: false },
    ultra:  { R: 2200, rings: 220, seg: 336, lean: false }
  };
  const level = () => LEVEL[gfx.tier] || LEVEL.high;

  // ---- the sea bed and the shore, once per world ------------------------------------------------------------------------------------
  let shoreTex = null;
  function field() {
    if (S.field && S.field.world === world) return S.field;
    const t0 = performance.now(), ground = waterHeightTextureF().image.data, mask = waterHeightTexture().image.data;
    const F = SHIGOTO.buildField(ground, GRID_X, GRID_Z, CELL, i => mask[i * 4 + 1] > 127);
    F.world = world; S.field = F; sea.field = F;
    if (shoreTex) shoreTex.dispose();
    shoreTex = new THREE.DataTexture(F.shore, GRID_X, GRID_Z, THREE.RGBAFormat, THREE.FloatType);
    shoreTex.magFilter = shoreTex.minFilter = THREE.LinearFilter; shoreTex.needsUpdate = true;
    console.log("[Konto] the shore worked out in " + Math.round(performance.now() - t0) + " ms");
    return F;
  }
  // quieter water round piers and moorings
  S.shelter = (x, z, r, k) => { if (!S.field) return; SHIGOTO.shelter(S.field, x, z, r, k); if (shoreTex) shoreTex.needsUpdate = true; };

  // ---- foam: a tile of bubbly lace (r), a finer one (g) and slow blotches (b) -------------------------------------------------------
  let foamTex = null;
  function foamTexture() {
    if (foamTex) return foamTex;
    const N = 256, d = new Uint8Array(N * N * 4);
    const cells = (n, seed) => { const a = new Float32Array(n * n * 2); for (let i = 0; i < a.length; i++) { const s = Math.sin((i + 1) * 127.1 + seed * 311.7) * 43758.5453; a[i] = s - Math.floor(s); } return a; };
    // the walls between bubbles: where the two nearest centres are equally far
    const lace = (n, pts, x, y, w) => {
      const u = x / N * n, v = y / N * n, cx = Math.floor(u), cy = Math.floor(v); let a = 9, b = 9;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
        const k = (((cy + j + n) % n) * n + (cx + i + n) % n) * 2, q = Math.hypot(cx + i + pts[k] - u, cy + j + pts[k + 1] - v);
        if (q < a) { b = a; a = q; } else if (q < b) b = q;
      }
      return Math.max(0, 1 - (b - a) / w);
    };
    const P1 = cells(9, 1), P2 = cells(23, 2), P3 = cells(47, 3);
    const wob = (x, y, f, p) => Math.sin((x * f + p) / N * 6.2831853) * Math.cos((y * f - p * 2) / N * 6.2831853);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = (y * N + x) * 4, wx = x + 5 * wob(x, y, 3, 20) + 2 * wob(y, x, 7, 60), wy = y + 5 * wob(y, x, 2, 90) + 2 * wob(x, y, 8, 10);
      const X = (wx + N * 4) % N, Y = (wy + N * 4) % N;
      const l1 = lace(9, P1, X, Y, 0.42), l2 = lace(23, P2, X, Y, 0.55), l3 = lace(47, P3, X, Y, 0.7);
      d[i] = 255 * Math.min(1, l1 * 0.62 + l2 * 0.34 + l3 * 0.14);
      d[i + 1] = 255 * Math.min(1, l2 * 0.6 + l3 * 0.5);
      d[i + 2] = 255 * Math.max(0, Math.min(1, 0.5 + 0.2 * wob(x, y, 1, 30) + 0.16 * wob(y, x, 2, 77) + 0.13 * wob(x + y, y - x, 3, 11) + 0.1 * wob(x - y, x + y, 5, 51)));
      d[i + 3] = 255;
    }
    foamTex = new THREE.DataTexture(d, N, N, THREE.RGBAFormat);
    foamTex.wrapS = foamTex.wrapT = THREE.RepeatWrapping; foamTex.magFilter = THREE.LinearFilter; foamTex.minFilter = THREE.LinearMipmapLinearFilter;
    foamTex.generateMipmaps = true; foamTex.anisotropy = 4; foamTex.needsUpdate = true;
    return foamTex;
  }

  // ---- the shaders -------------------------------------------------------------------------------------------------------------------
  const VERT = `
#include <common>
#include <fog_pars_vertex>
#include <logdepthbuf_pars_vertex>
uniform sampler2D tHeightF, tShore; uniform vec2 gridK, gridN; uniform vec4 uPatch;
varying vec3 vWP; varying vec2 vRest; varying float vAmp; varying float vLift;
#include <sea_waves>
void main() {
  vec3 wp = (modelMatrix * vec4(position, 1.0)).xyz;
  vRest = wp.xz; vAmp = 0.0; vLift = 0.0;
  vec2 huv = (wp.xz * gridK + 0.5) / gridN;
  float depth = -texture2D(tHeightF, huv).r;
  vec4 s = texture2D(tShore, huv);
  float amp = seaOpen(depth, s);
  vAmp = amp;
  if (uPatch.z > 0.0) {
    float rr = length(wp.xz - uPatch.xy), rim = 1.0 - smoothstep(uPatch.z * 0.8, uPatch.z * 0.97, rr);
    vec3 off = vec3(0.0);
    vec2 bent = seaBend(wp.xz);
    for (int i = 0; i < SEA_N; i++) {
      // a wave is carried by the mesh as far out as the mesh is fine enough for it; beyond that the shading still has it
      float a = uSeaA[i].x * amp * (1.0 - smoothstep(0.6, 1.0, rr / (uSeaA[i].z * uPatch.w)));
      if (a <= 0.0) continue;
      float f = uSeaW[i].z * dot(uSeaW[i].xy, bent) + uSeaA[i].y;
      off += vec3(uSeaW[i].x * uSeaW[i].w * cos(f), sin(f), uSeaW[i].y * uSeaW[i].w * cos(f)) * a;
    }
    vec4 b = seaShore(wp.xz, depth, s, 0.0);
    if (b.w > 0.0) off.xz += normalize(s.yz + 1e-5) * b.w;
    off.y += b.x;
    off *= rim;
    vLift = off.y;
    wp += off;
  }
  vWP = wp;
  vec4 mvPosition = viewMatrix * vec4(wp, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <logdepthbuf_vertex>
  #include <fog_vertex>
}`;

  const FRAG = `
#define CLAY_OFF
#include <common>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
uniform sampler2D tHeightF, tHeight, tShore, tWaterN, tFoam, tClouds;
uniform vec2 gridK, gridN; uniform vec4 uPatch; uniform vec3 uHole;
uniform float wTime, uWind, uRain, uExpo, uCloudOn, uCloudShift, uNight, uGloom;
uniform vec3 uZen, uHor, uGlow, uSunDir, uSunCol, uSky, cDeep, cShallow;
varying vec3 vWP; varying vec2 vRest; varying float vAmp; varying float vLift;
#include <sea_waves>
#include <sea_undisplay>
// the ground itself, the way it is drawn, so the water's edge is where the sand really meets it
#include <shore_ground>
float bed(vec2 p) { return shoreGround(tHeightF, p * gridK, gridN); }
// the game's own sky, in the screen colours it is painted in, turned back into light
vec3 sky(vec3 d, float blur) {
  float y = max(d.y, 0.0);
  vec3 c = mix(uHor, uZen, pow(y, 0.52));
  c += uGlow * pow(max(dot(d, uSunDir), 0.0), 6.0) * 0.16 * (1.0 - uGloom);
  #ifndef SEA_LEAN
  if (uCloudOn > 0.5) {
    vec3 ph = texture2D(tClouds, vec2(atan(d.z, d.x) / 6.2831853 + 0.5 + uCloudShift, clamp(asin(min(y, 1.0)) / 1.5707963, 0.003, 0.997)), 3.0 + blur * 9.0).rgb;
    float lum = dot(ph, vec3(0.30, 0.59, 0.11)), mask = smoothstep(0.24, 0.10, ph.b - ph.r) * smoothstep(0.24, 0.42, lum);
    c = mix(c, vec3(lum) * mix(vec3(1.0), uGlow, 0.5) * (1.0 - uNight * 0.9) * 1.08 + uHor * 0.08, mask * 0.62 * smoothstep(0.0, 0.12, y));
  }
  #endif
  c = mix(c, uHor, smoothstep(0.14, -0.06, d.y));
  c = mix(c, vec3(dot(c, vec3(0.33))) * 0.78, uGloom * 0.7);
  return kontoUnDisplay(c, uExpo);
}
vec2 ripple(vec2 p) { return texture2D(tWaterN, p).rg * 2.0 - 1.0; }
#ifndef SEA_LEAN
vec2 rainRings(vec2 p) {
  vec2 g = vec2(0.0);
  for (int k = 0; k < 2; k++) {
    vec2 q = p * (k == 0 ? 2.3 : 3.7) + float(k) * 17.3, c = floor(q); float h = rand(c), t = wTime * (1.1 + 0.6 * h) + h * 9.0;
    vec2 d = fract(q) - 0.3 - 0.4 * vec2(rand(c + floor(t) + 3.1), rand(c - floor(t) + 5.7)); float r = length(d), ph = fract(t) * 0.55;
    g += d / max(r, 1e-3) * sin((r - ph) * 42.0) * smoothstep(0.09, 0.0, abs(r - ph)) * (1.0 - ph / 0.55);
  }
  return g;
}
#endif
void main() {
  #include <logdepthbuf_fragment>
  vec2 huv = (vRest * gridK + 0.5) / gridN;
  bool inside = huv.x > 0.0 && huv.y > 0.0 && huv.x < 1.0 && huv.y < 1.0;
  if (inside && texture2D(tHeight, huv).g < 0.5) discard;
  if (uHole.z > 0.0 && distance(vRest, uHole.xy) < uHole.z) discard;
  float depth = vWP.y - bed(vWP.xz);
  if (depth < 0.004) discard;
  vec3 V = cameraPosition - vWP; float dist = length(V); V /= dist;
  vec4 s = texture2D(tShore, huv);

  // the slope of the water here: every wave a pixel can still hold, and how rough the ones it cannot make it
  vec2 px = max(abs(dFdx(vRest)), abs(dFdy(vRest))); float fp = clamp(max(px.x, px.y), 0.0, 300.0);
  vec2 sl = vec2(0.0); vec2 bent = seaBend(vRest); float up = 1.0, lost = 0.0, fold = 0.0;
  for (int i = 0; i < SEA_N; i++) {
    vec4 W = uSeaW[i]; float a = uSeaA[i].x * vAmp, ka = a * W.z, keep = 1.0 - smoothstep(0.12, 0.45, fp / uSeaA[i].z);
    float f = W.z * dot(W.xy, bent) + uSeaA[i].y, sn = sin(f);
    sl += W.xy * ka * cos(f) * keep; up -= W.w * ka * sn * keep; fold += W.w * ka * sn;
    lost += 0.5 * ka * ka * (1.0 - keep * keep);
  }
  vec2 frayed = texture2D(tFoam, vRest / 19.0 + wTime * 0.004).bg;
  vec4 b = seaShore(vRest, depth, s, (frayed.x - 0.5) * 1.5 + (frayed.y - 0.3) * 0.35);
  sl -= normalize(s.yz + 1e-5) * b.y;
  up = max(up, 0.25);

  // fine ripples, in wind-blown patches
  vec2 p = vRest; float gust = texture2D(tFoam, p / 410.0 + wTime * 0.0021).b;
  float chop = (0.085 + 0.13 * uWind) * mix(0.25, 1.6, gust);
  vec2 r = ripple(p / 31.0 + vec2(-wTime * 0.011, -wTime * 0.008)) * 0.8 + ripple(p.yx / 12.7 + vec2(wTime * 0.016, -wTime * 0.021)) * 0.8;
  #ifndef SEA_LEAN
  float near = 1.0 - smoothstep(25.0, 170.0, dist);
  r += ripple(p / 4.3 + vec2(-wTime * 0.043, wTime * 0.031)) * 0.9 * near + ripple(p.yx / 1.45 + vec2(wTime * 0.07, wTime * 0.055)) * 0.55 * near * near;
  if (uRain > 0.02 && dist < 60.0) r += rainRings(p) * uRain * 2.4 * (1.0 - dist / 60.0);
  #endif
  float flat_ = 1.0 / (1.0 + fp * 0.9);
  sl += r * chop * mix(0.35, 1.0, flat_);
  lost += chop * chop * (0.25 + 0.9 * (1.0 - flat_)) + 0.0006;
  vec3 N = normalize(vec3(-sl.x, up, -sl.y));
  float nv = dot(N, V); if (nv < 0.03) { N = normalize(N + V * (0.03 - nv)); nv = 0.03; }

  // the sky in it
  float rough = sqrt(lost);
  float F = 0.02 + 0.98 * pow(1.0 - nv, 5.0) / (1.0 + 9.0 * lost + 1.6 * rough);
  vec3 R = reflect(-V, N); R.y = abs(R.y) + rough * 0.55; R = normalize(R);
  vec3 col = sky(R, min(rough * 1.6, 1.0)) * F;

  // the sun in it: a sharp sparkle close by, a broad road of light out to the horizon
  if (uSunDir.y > -0.02) {
    vec3 H = normalize(V + uSunDir); float a2 = max(2.0 * lost, 0.0012), nh = max(dot(N, H), 0.0), nl = max(dot(N, uSunDir), 0.0);
    float q = nh * nh * (a2 - 1.0) + 1.0, D = a2 / (q * q), k = sqrt(a2) * 0.5;
    float G1 = 0.25 / ((nl * (1.0 - k) + k) * (nv * (1.0 - k) + k));
    float FH = 0.02 + 0.98 * pow(1.0 - max(dot(V, H), 0.0), 5.0);
    col += uSunCol * min(D * G1 * FH * nl, 16.0) * (1.0 - uGloom);
  }

  // the water itself: light that went in, came back out
  float sunUp = clamp(uSunDir.y * 1.4, 0.0, 1.0) * (1.0 - 0.8 * uGloom);
  vec3 lit = uSky * (1.0 + 0.5 * uGloom) + uSunCol * sunUp;
  float murk = 1.0 - exp(-depth * 0.24);
  vec3 body = mix(cShallow, cDeep, murk) * lit;
  // and through the thin top of a wave with the sun behind it
  float high = clamp((vLift + 0.25) / max(uSeaS.x * 0.5, 0.5), 0.0, 1.0) * clamp(vAmp * 1.2 + length(s.yz) * (1.0 - smoothstep(40.0, 120.0, s.x)), 0.0, 1.0);
  float through = pow(clamp(dot(V, -normalize(vec3(uSunDir.x, 0.04, uSunDir.z))) , 0.0, 1.0), 3.0) * pow(clamp(0.55 - 0.5 * dot(N, uSunDir), 0.0, 1.0), 2.0);
  body += cShallow * (uSunCol * sunUp * (through * 4.5 * high + 0.10 * high * high) + uSky * 0.10 * high * high);

  // foam
  float cover = 0.0;
  cover += smoothstep(0.34 - 0.14 * uWind, 0.80 - 0.12 * uWind, fold) * clamp(0.10 + uWind * 1.15, 0.0, 1.5) * smoothstep(0.15, 0.5, vAmp) * (0.45 + 1.1 * frayed.x) * (1.0 - 0.9 * smoothstep(1.5, 14.0, fp));     // whitecaps
  cover += (uWind - 0.3) * 0.34 * smoothstep(0.52, 0.8, texture2D(tFoam, vec2(dot(p, uSeaW[0].xy), dot(p, vec2(-uSeaW[0].y, uSeaW[0].x)) * 3.2) / 260.0 + wTime * 0.002).b) * step(0.3, uWind) * vAmp;   // old foam in windrows
  cover += b.z * 1.7;                                                                     // broken water behind a breaker
  cover += (1.0 - smoothstep(0.01, 0.16, depth)) * (0.35 + 0.45 * gust) * smoothstep(-40.0, -8.0, s.x + 12.0);   // the lip of each wave on the sand
  cover = clamp(cover, 0.0, 1.0) * (1.0 - smoothstep(30.0, 90.0, fp)) * (1.0 - smoothstep(2500.0, 5000.0, dist));
  float foam = 0.0, froth = 1.0;
  if (cover > 0.004) {
    vec2 drift = sl * 0.5;
    vec3 f1 = texture2D(tFoam, (p + drift) / 7.3 + vec2(wTime * 0.006, -wTime * 0.004)).rgb;
    float web = f1.r;
    #ifndef SEA_LEAN
    vec3 f2 = texture2D(tFoam, (p.yx + drift) / 2.9 - vec2(wTime * 0.008, wTime * 0.005)).rgb;
    web = mix(f1.r, f1.r * 0.55 + f2.g * 0.6, 1.0 - smoothstep(10.0, 90.0, dist));
    #endif
    float patchy = texture2D(tFoam, p / 47.0 + wTime * 0.003).b;
    web = mix(web, 0.42, smoothstep(0.15, 1.6, fp));
    float k = cover * (0.55 + 0.9 * patchy);
    foam = clamp(smoothstep(0.96 - k, 1.62 - k * 0.9, web + k * 0.42), 0.0, 1.0) * min(1.0, cover * 2.2);
    foam = max(foam, smoothstep(0.72, 1.15, k) * 0.9);
    froth = 0.72 + 0.28 * smoothstep(0.1, 0.8, web) + 0.12 * (patchy - 0.5);
  }
  vec3 white = vec3(0.74, 0.79, 0.81) * froth * (uSky * 1.05 + uSunCol * (0.25 + 0.75 * max(dot(N, uSunDir), 0.0)) * clamp(uSunDir.y * 4.0, 0.0, 1.0) * (1.0 - 0.8 * uGloom));

  // how much of the sea bed still shows
  float clear = exp(-depth * 0.42 / max(0.35, 0.35 + 0.65 * nv)) * (1.0 - F);
  col += body * (1.0 - F) * (1.0 - exp(-depth * 0.55));
  col = mix(col, white, foam); clear *= 1.0 - foam;
  float alpha = clamp(1.0 - clear, 0.02, 1.0);
  gl_FragColor = vec4(col / max(alpha, 0.15), alpha);
  #include <tonemapping_fragment>
  #include <encodings_fragment>
  #include <fog_fragment>
}`;

  // without game/shore.js the ground is flat triangles everywhere
  S.groundGLSL = window.SHORE ? SHORE.GLSL : `
float shoreGround(sampler2D t, vec2 p, vec2 n) {
  vec2 g = clamp(p, vec2(0.0), n - 1.001), c = floor(g), f = g - c;
  float b = texture2D(t, (c + vec2(0.5, 1.5)) / n).r, d = texture2D(t, (c + vec2(1.5, 0.5)) / n).r;
  if (f.x + f.y <= 1.0) { float a = texture2D(t, (c + 0.5) / n).r; return a + f.x * (d - a) + f.y * (b - a); }
  float e = texture2D(t, (c + 1.5) / n).r; return e + (1.0 - f.x) * (b - e) + (1.0 - f.y) * (d - e);
}
`;

  // ---- the material ------------------------------------------------------------------------------------------------------------------
  const shared = {
    uSeaW: { value: A.W }, uSeaA: { value: A.A }, uSeaB: { value: new THREE.Vector4() }, uSeaS: { value: new THREE.Vector2() },
    wTime: { value: 0 }, uWind: { value: 0.36 }, uRain: { value: 0 }, uExpo: { value: 1 }, uGloom: { value: 0 }, uNight: { value: 0 },
    uCloudOn: { value: 0 }, uCloudShift: { value: 0 }, tClouds: { value: null },
    uZen: { value: new THREE.Color(0x3d78b4) }, uHor: { value: new THREE.Color(0xc8d8e4) }, uGlow: { value: new THREE.Color(1, 0.92, 0.8) },
    uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color(1, 1, 1) }, uSky: { value: new THREE.Color(0.4, 0.5, 0.6) },
    cDeep: { value: new THREE.Color(0.006, 0.027, 0.042) }, cShallow: { value: new THREE.Color(0.030, 0.135, 0.128) }
  };
  function material(displaced) {
    field();
    if (!water.normTex) { water.normTex = new THREE.TextureLoader().load("art/terrain/water_nor.jpg"); water.normTex.wrapS = water.normTex.wrapT = THREE.RepeatWrapping; }
    water.normTex.anisotropy = 4;
    const L = level(), glsl = SHIGOTO.SEA_GLSL;
    const U = Object.assign({
      tHeight: { value: waterHeightTexture() }, tHeightF: { value: waterHeightTextureF() }, tShore: { value: shoreTex }, tWaterN: { value: water.normTex }, tFoam: { value: foamTexture() },
      gridK: { value: new THREE.Vector2(1 / CELL, 1 / CELL) }, gridN: { value: new THREE.Vector2(GRID_X, GRID_Z) },
      uPatch: { value: new THREE.Vector4(0, 0, displaced ? L.R : 0, L.seg / (2 * Math.PI * 3.6)) }, uHole: { value: new THREE.Vector3() }
    }, shared, THREE.UniformsUtils.clone(THREE.UniformsLib.fog));
    const m = new THREE.ShaderMaterial({
      name: "sea", uniforms: U, fog: true, transparent: true, defines: Object.assign({ SEA_N: SHIGOTO.SEA_TRAINS }, L.lean ? { SEA_LEAN: 1 } : {}),
      vertexShader: VERT.replace("#include <sea_waves>", glsl),
      fragmentShader: FRAG.replace("#include <sea_waves>", glsl).replace("#include <sea_undisplay>", FX_UNDISPLAY).replace("#include <shore_ground>", S.groundGLSL)
    });
    m.extensions.derivatives = true;
    m.userData.shDry = true; m.userData.pbrDone = true;      // not a surface the rain wets or the material pass retunes
    // the rest of the game looks sea materials up in water.mats by these names
    U.seaOnly = { value: 1 }; U.wAmp = { value: displaced ? 1 : 0 };
    water.mats.push(U); S.mats.push(m);
    return m;
  }
  // Broken water laid on the sea by something in it (a boat's wake): strips with uv.y from -1 to 1 across and a `fade` for how fresh it is.
  S.foamMaterial = function () {
    const m = new THREE.ShaderMaterial({
      name: "wake", transparent: true, depthWrite: false, fog: true, polygonOffset: true, polygonOffsetFactor: -2,
      uniforms: Object.assign({ tFoam: { value: foamTexture() } }, shared, THREE.UniformsUtils.clone(THREE.UniformsLib.fog)),
      vertexShader: `
#include <common>
#include <fog_pars_vertex>
#include <logdepthbuf_pars_vertex>
attribute float fade; varying float vFade; varying vec2 vUv, vP;
void main() { vFade = fade; vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xz; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;
  #include <logdepthbuf_vertex>
  #include <fog_vertex>
}`,
      fragmentShader: `
#define CLAY_OFF
#include <common>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
uniform sampler2D tFoam; uniform float wTime, uGloom; uniform vec3 uSunDir, uSunCol, uSky; varying float vFade; varying vec2 vUv, vP;
void main() {
  #include <logdepthbuf_fragment>
  vec3 a = texture2D(tFoam, vP / 5.1 + wTime * 0.004).rgb, b = texture2D(tFoam, vP.yx / 1.9 - wTime * 0.006).rgb; float soft = texture2D(tFoam, vP / 23.0).b;
  float web = a.r * 0.6 + b.g * 0.5, k = vFade * 0.78 * (1.0 - smoothstep(0.15, 1.0, abs(vUv.y) + (soft - 0.5) * 0.9)) * (0.75 + 0.7 * soft);
  float foam = max(smoothstep(0.96 - k, 1.5 - k * 0.8, web + k * 0.45), smoothstep(0.78, 1.25, k + b.r * 0.2) * 0.8) * smoothstep(0.0, 0.1, k);
  foam = max(foam, k * k * 0.2);      // the water under it is full of bubbles
  if (foam < 0.01) discard;
  vec3 white = vec3(0.74, 0.79, 0.81) * (0.75 + 0.3 * web) * (uSky * 1.05 + uSunCol * clamp(uSunDir.y * 1.6, 0.0, 1.0) * (1.0 - 0.8 * uGloom));
  gl_FragColor = vec4(white, foam * 0.92);
  #include <tonemapping_fragment>
  #include <encodings_fragment>
  #include <fog_fragment>
}` });
    m.userData.shDry = true; m.userData.pbrDone = true;
    return m;
  };
  window.waterMaterial = function (lvl, deep, shallow, opacity, opts) {
    if (!(opts && opts.sea)) return old.material.apply(this, arguments);
    return material(!!opts.waves);
  };

  // ---- the disc of water under the camera ------------------------------------------------------------------------------------------------
  window.waterPatch = function (root) {
    const L = level(), R = L.R, RINGS = L.rings, SEG = L.seg, first = 0.5;
    let lo = 1e-4, hi = 1, k = 0.05;
    for (let it = 0; it < 60; it++) { k = (lo + hi) / 2; if ((Math.exp(k) - 1) / (Math.exp(k * RINGS) - 1) * R > first) lo = k; else hi = k; }
    const n = 1 + RINGS * SEG, pos = new Float32Array(n * 3);
    let v = 1;
    for (let i = 1; i <= RINGS; i++) { const q = (Math.exp(k * i) - 1) / (Math.exp(k * RINGS) - 1) * R; for (let s = 0; s < SEG; s++, v++) { const a = (s + (i & 1) * 0.5) / SEG * Math.PI * 2; pos[v * 3] = Math.cos(a) * q; pos[v * 3 + 2] = Math.sin(a) * q; } }
    const idx = new Uint32Array(SEG * 3 + (RINGS - 1) * SEG * 6); let o = 0;
    for (let s = 0; s < SEG; s++) { idx[o++] = 0; idx[o++] = 1 + (s + 1) % SEG; idx[o++] = 1 + s; }
    for (let i = 1; i < RINGS; i++) { const a = 1 + (i - 1) * SEG, b = a + SEG, odd = i & 1;
      for (let s = 0; s < SEG; s++) { const t = (s + 1) % SEG;
        // rings are turned half a step against each other: cut each quad along its short side
        if (odd) { idx[o++] = a + s; idx[o++] = b + t; idx[o++] = b + s; idx[o++] = a + s; idx[o++] = a + t; idx[o++] = b + t; }
        else { idx[o++] = a + s; idx[o++] = a + t; idx[o++] = b + s; idx[o++] = a + t; idx[o++] = b + t; idx[o++] = b + s; } } }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), R + 20);
    const m = window.waterMaterial(0, 0, 0, 1, { sea: true, waves: true }), mesh = new THREE.Mesh(g, m);
    mesh.name = "sea swell"; mesh.frustumCulled = false; mesh.renderOrder = -1;
    root.add(mesh);
    water.patch = S.patch = { mesh: mesh, U: water.mats[water.mats.length - 1], R: R };
  };

  // ---- every frame --------------------------------------------------------------------------------------------------------------------------
  const now = { swell: 0, wind: 0, set: false };
  const weather = () => { try { return window.shigoto && shigoto.engine && shigoto.engine.weather; } catch (e) { return null; } };
  function follow(dt) {
    const w = weather(), want = SHIGOTO.SEA_STATES[S.forced || (w && w.state) || "clear"] || SHIGOTO.SEA_STATES.clear;
    // the wind's waves get up in half a minute; the swell takes its time
    const a = now.set ? 1 - Math.exp(-dt / 45) : 1, b = now.set ? 1 - Math.exp(-dt / 18) : 1;
    if (S.jump || !now.set) { now.swell = want[0]; now.wind = want[1]; S.jump = false; } else { now.swell += (want[0] - now.swell) * a; now.wind += (want[1] - now.wind) * b; }
    now.set = true;
    sea.setState(now);
    const c = (w && w.cur) || {};
    shared.uRain.value = c.rain || 0; shared.uGloom.value = Math.min(1, Math.max(0, ((c.cloud || 0) - 0.3) * 1.2));
  }
  const tint = new THREE.Color();
  function light() {
    const sun = typeof sunLight === "object" && sunLight, hemi = typeof hemiLight === "object" && hemiLight, dome = skyDome && skyDome.material && skyDome.material.uniforms;
    if (sun) { shared.uSunDir.value.copy(sunDir).normalize(); shared.uSunCol.value.copy(sun.color).multiplyScalar(sunDir.y > -0.05 ? sun.intensity * 1.7 : 0); }
    if (dome) {
      shared.uZen.value.copy(dome.zenith.value); shared.uHor.value.copy(dome.horizon.value); shared.uGlow.value.copy(dome.glow.value); shared.uNight.value = dome.night.value;
      shared.tClouds.value = dome.tClouds.value; shared.uCloudOn.value = dome.cloudOn.value; shared.uCloudShift.value = dome.cloudShift.value;
    }
    if (hemi) { shared.uSky.value.copy(hemi.color).multiplyScalar(hemi.intensity).add(tint.copy(shared.uZen.value).lerp(shared.uHor.value, 0.5).multiplyScalar(0.42)); }
    // under storm cloud the light has no blue in it
    for (const q of [shared.uSky.value, shared.uSunCol.value]) { const g = q.r * 0.3 + q.g * 0.59 + q.b * 0.11, k = shared.uGloom.value * 0.85; q.setRGB(q.r + (g - q.r) * k, q.g + (g - q.g) * k, q.b + (g - q.b) * k); }
    shared.uExpo.value = renderer ? renderer.toneMappingExposure : 1;
  }
  window.updateWater = function (dt) {
    dt = Number.isFinite(dt) ? dt : 0;
    water.t += dt; windUpdate(dt);
    for (const U of water.mats) U.wTime.value = water.t;
    follow(dt);
    sea.time = water.t; sea.advance(); sea.uniforms(A);
    shared.uSeaB.value.fromArray(A.B); shared.uSeaS.value.fromArray(A.S); shared.uWind.value = now.wind;
    light();
    const P = S.patch;
    if (!P || !P.mesh || !camera || P !== water.patch) return;
    const cx = camera.position.x, cz = camera.position.z, s = S.probe = S.field ? (sea._field(cx, cz, S._pr || (S._pr = [0, 0, 0, 1])), S._pr[0]) : 0;
    // well inland there is no sea near enough to need the disc
    const on = P.mesh.parent && P.mesh.parent.visible !== false && camera.position.y < 1100 && s > -410;
    const x = Math.round(cx / 2) * 2, z = Math.round(cz / 2) * 2;
    P.mesh.position.set(x, 0, z); P.mesh.visible = !!on;
    P.U.uPatch.value.x = x; P.U.uPatch.value.y = z;
    for (const U of water.mats) if (U.uHole && U !== P.U) U.uHole.value.set(x, z, on ? P.R * 0.985 : 0);
  };

  // ---- the boats nobody drives: moored fishing boats, the ferry, the yakatabune ------------------------------------------------------------
  const H = {};
  window.updateBoats = function (dt) {
    if (!S.patch) return old.boats.apply(this, arguments);
    boats.t += dt;
    if (!player.placed) return;
    for (const b of boats.list) {
      if (Math.abs(b.x - player.pos.x) > 900 || Math.abs(b.z - player.pos.z) > 900) continue;
      const moat = b.y !== 0, k = 6 / Math.max(3, b.len);
      if (moat) { b.obj.position.y = b.y + Math.sin(boats.t * 0.9 + b.ph) * 0.02; b.obj.rotation.z = Math.sin(boats.t * 0.7 + b.ph) * 0.02 * k; continue; }
      const c = Math.cos(b.yaw), s = Math.sin(b.yaw), l = b.len * 0.36, w = Math.max(1, b.len * 0.13);
      const at = (lx, lz) => sea.sample(b.x + lx * c + lz * s, b.z - lx * s + lz * c, H).y;
      const bow = at(0, l), stern = at(0, -l), port = at(w, 0), star = at(-w, 0), f = Math.min(1, dt * 5) || 1;
      b.lift = b.lift === undefined ? (bow + stern + port + star) / 4 : b.lift + ((bow + stern + port + star) / 4 - b.lift) * f;
      b.obj.position.y = b.y + b.lift;
      b.obj.rotation.order = "YXZ";
      b.obj.rotation.x = -Math.atan2(bow - stern, 2 * l) * 0.8; b.obj.rotation.z = Math.atan2(port - star, 2 * w) * 0.55;
    }
  };

  S.state = () => ({ on: true, weather: S.forced || (weather() && weather().state) || "clear", swell: +now.swell.toFixed(2), wind: +now.wind.toFixed(2),
    // the height sailors quote: the average of the highest third
    waves: +(4 * Math.sqrt(sea.waves.reduce((t, w) => t + w.a * w.a / 2, 0))).toFixed(2), patch: S.patch ? { r: S.patch.R, tris: S.patch.mesh.geometry.index.count / 3, visible: S.patch.mesh.visible } : null });
  console.log("[Konto] sea: on");
})();
