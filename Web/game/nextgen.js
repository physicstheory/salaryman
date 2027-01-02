// ---- Next-gen light: reflections, light in the air, eyes that adjust, motion blur -------------------------------------------------
// The play-time half of the cinematic look (ultramax.js is the cutscene half). Everything here runs in the HDR part of the AAA chain
// (fxBuild in konto.html), straight after the ambient occlusion and before the bloom, so whatever it adds also blooms and tone maps
// like the rest of the world.
//
//   reflections    screen-space reflections on every surface that faces up: roads, pavements, plazas, roofs. Dry asphalt and stone
//                  give a faint grazing sheen; in the rain the ground darkens, puddles open up in world space (they stay put as you walk)
//                  and turn to mirrors, so headlights, shop signs, lit windows and the sky all lie on the street. Rays that leave the
//                  picture fall back to the sky they were heading for. They are drawn into a picture of their own first and smoothed
//                  there (a 4x4 ordered pattern and a blur exactly as wide), so a wet street is smooth and not grainy.
//   light in air   the sun scattered through the air on the far city (warmer towards the sun), a paler, hazier horizon on the sky,
//                  and lite light shafts where towers and trees cut the sun out of the sky.
//   street lamps   the lamp heads nearest the camera become real lights after dark: warm pools on road, walls, cars and coats, and a
//                  glow in the air round each, thicker in rain. Done in this pass from depth, so no material pays for them.
//                  The light falls off with the square of the distance from a shade with a real lamp's spread, and the nearest lamps cast
//                  shadows (people, cars, trees, the lamp post itself), marched through the depth buffer.
//   pressed edges  with the clay look (game/clay.js): outer edges catch light and inner corners gather shade over a hand's breadth, so
//                  hard-modelled boxes read as shapes pressed by hand.
//   eye adaptation the average brightness of the frame is measured on the graphics card every frame (two 1x1 targets, no read-back)
//                  and the exposure follows it slowly, as an eye or a camera does: interiors, tunnels and night streets open up, a
//                  sunlit plaza after a dark station comes in bright and settles.
//   motion blur    per-pixel camera motion blur from the depth buffer and last frame's camera, only at speed in a vehicle; the car you
//                  drive stays sharp.
//
// Levels follow the graphics tier: ultra full, high a little lighter, integrated graphics (GPU_GUARD) lite, low/medium/older-computer
// mode and the graphics safe mode off. Switches: ?nextgen=0 / ?nextgen=1, localStorage konto.nextgen ("0"/"1"), NEXTGEN.set(bool),
// NEXTGEN.report() in the console. Tuning lives in NEXTGEN.k.
(function () {
  "use strict";
  const QS = location.search;
  if (/[?&]nextgen=0\b/.test(QS)) return;
  let saved = null;
  try { saved = localStorage.getItem("konto.nextgen"); } catch (e) { /* none */ }

  const NG = window.NEXTGEN = {
    version: "1.2.0",
    on: saved !== "0", forced: /[?&]nextgen=1\b/.test(QS),
    level: 0, why: "",
    k: {
      dry: 0.045,        // sheen on dry ground at a grazing angle (times the Fresnel term)
      wet: 1.0,          // how far rain takes it
      puddleScale: 0.09, // puddle size in world space (bigger number = smaller puddles)
      shafts: 0.85, mie: 0.55, horizon: 0.32,
      adaptKey: 0.20,    // the frame average the eye settles on
      adaptMin: 0.78, adaptMax: 1.75, adaptRate: 1.6, adaptPow: 0.5,
      blur: 1.0,
      overcast: 0.96, lamp: 11, lampAir: 0.004, night: 0.10, edge: 0.34, lampShadow: 0.68
    },
    checked: false, frames: 0, pass: null, blurPass: null, blurOn: false
  };

  const VERT = "varying vec2 vUv;\nvoid main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }";

  // ------------------------------------------------------------------ the main pass
  const LAMPS = 14;
  const HEAD = `#define LAMPS 14
precision highp float;
varying vec2 vUv;
uniform sampler2D tDiffuse, tDepth, tAdapt, tRefl, tShade;
uniform vec2 uRRes;
uniform mat4 uProj, uProjInv, uViewInv;
uniform vec2 uRes, uSun;
uniform vec3 uSunCol, uHaze, uSunDirW;
uniform float uEdge, uShN, uShK;
uniform sampler2D tSeaBed, tSeaShore; uniform vec4 uSeaGrid; uniform float uSeaOn;
// the sand under the sea, the way it is drawn (the same sum as in game/ocean.js)
${window.SEA ? SEA.groundGLSL : "float shoreGround(sampler2D t, vec2 p, vec2 n) { return -99.0; }"}
float seaBed(vec2 p) { return shoreGround(tSeaBed, p * uSeaGrid.xy, uSeaGrid.zw); }
uniform float uSteps, uDry, uWet, uPuddles, uPScale, uShafts, uShaftN, uMie, uHorizon, uDay, uTime, uAdaptOn, uAdaptKey, uAdaptMin, uAdaptMax, uAdaptPow, uFar, uCloud, uKnee, uLampK, uLampAir;
uniform vec4 uL[LAMPS];
uniform int uLN;
uniform vec3 uLampCol, uDownV;

// An ordered 4x4 pattern instead of random noise. The marches below start each pixel at a different offset to hide their steps; with random
// offsets that showed as grain crawling over every wet street. This one repeats every 4 pixels, so the 4-pixel blur in SMOOTH_FRAG takes it
// out completely, and it stands still.
float b2(vec2 a) { a = floor(a); return fract(a.x * 0.5 + a.y * a.y * 0.75); }
float bayer(vec2 a) { return b2(a * 0.5) * 0.25 + b2(a) + 0.03125; }
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h2(i), h2(i + vec2(1.0, 0.0)), f.x), mix(h2(i + vec2(0.0, 1.0)), h2(i + vec2(1.0, 1.0)), f.x), f.y);
}
float lum(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
vec3 overcast(vec3 c, float y) {
  float ov = mix(min(lum(c), 1.4), lum(uHaze) * 1.1, 0.6);
  return mix(c, ov * vec3(0.66, 0.70, 0.75) * (1.0 - 0.3 * max(y, 0.0)), uCloud);
}
vec3 viewPos(vec2 uv, float d) {
  vec4 v = uProjInv * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
  return v.xyz / v.w;
}
// the surface normal from the depth buffer, taking the flatter side at each edge so silhouettes do not smear
vec3 depthNormal(vec2 uv, vec3 P) {
  vec2 px = 1.0 / uRes;
  vec3 r = viewPos(uv + vec2(px.x, 0.0), texture2D(tDepth, uv + vec2(px.x, 0.0)).x) - P;
  vec3 l = P - viewPos(uv - vec2(px.x, 0.0), texture2D(tDepth, uv - vec2(px.x, 0.0)).x);
  vec3 u = viewPos(uv + vec2(0.0, px.y), texture2D(tDepth, uv + vec2(0.0, px.y)).x) - P;
  vec3 dn = P - viewPos(uv - vec2(0.0, px.y), texture2D(tDepth, uv - vec2(0.0, px.y)).x);
  vec3 dx = abs(r.z) < abs(l.z) ? r : l;
  vec3 dy = abs(u.z) < abs(dn.z) ? u : dn;
  return normalize(cross(dx, dy));
}
// march the reflected ray through the depth buffer; returns the colour and how much of it to trust
// what a rough surface sees: the hit, smeared along the picture's vertical as wet asphalt smears a headlight
vec3 smear(vec2 s, float rough, float t, float jit) {
  if (rough < 0.004) return texture2D(tDiffuse, s).rgb;
  float len = min(0.09, rough * t / (t + 12.0) * 0.55);
  vec3 a = vec3(0.0); float w = 0.0;
  for (int i = 0; i < 7; i++) {
    float o = (float(i) - 3.0 + jit * 0.8) / 3.0, g = exp(-o * o * 1.6);
    vec2 q = clamp(s + vec2(o * len * 0.12 * (mod(float(i), 2.0) * 2.0 - 1.0), o * len), 0.002, 0.998);
    a += min(texture2D(tDiffuse, q).rgb, vec3(24.0)) * g; w += g;
  }
  return a / w;
}
float viewZ(vec2 s) {
  float z = texture2D(tDepth, s).x * 2.0 - 1.0;
  return -uProj[3][2] / (z + uProj[2][2]);
}
// The ray is walked in even steps across the PICTURE, not through the world, so it never strides over a wall and leaves stripes. Depth
// along it is interpolated as 1/z. A hit is the first step whose span of depth passes behind something.
vec4 trace(vec3 P, vec3 R, float jit, float rough) {
  float len = R.z > 0.0 ? min(160.0, (-0.12 - P.z) / R.z * 0.98) : 160.0;
  vec3 E = P + R * len;
  vec4 c0 = uProj * vec4(P, 1.0), c1 = uProj * vec4(E, 1.0);
  vec2 s0 = c0.xy / c0.w * 0.5 + 0.5, s1 = c1.xy / c1.w * 0.5 + 0.5, ds = s1 - s0;
  float k0 = 1.0 / P.z, k1 = 1.0 / E.z;
  // stop at the edge of the picture, so no step is spent outside it
  float m = 1.0;
  if (ds.x > 0.0) m = min(m, (1.0 - s0.x) / ds.x); else if (ds.x < 0.0) m = min(m, -s0.x / ds.x);
  if (ds.y > 0.0) m = min(m, (1.0 - s0.y) / ds.y); else if (ds.y < 0.0) m = min(m, -s0.y / ds.y);
  m = clamp(m, 0.0, 1.0);
  float zPrev = P.z, fPrev = 0.0;
  for (int i = 1; i <= 48; i++) {
    if (float(i) > uSteps) break;
    float f = pow((float(i) + jit * 0.7) / uSteps, 1.35) * m;              // closer together near the start
    if (f > m) break;
    vec2 s = s0 + ds * f;
    float z = 1.0 / mix(k0, k1, f), sz = viewZ(s);
    float thick = max(0.35, abs(z - zPrev) + 0.02 * -z);
    if (z < sz - 0.01 * -sz && z > sz - thick - 0.9) {
      float a = fPrev, b = f;
      for (int j = 0; j < 5; j++) { float h = 0.5 * (a + b); if (1.0 / mix(k0, k1, h) < viewZ(s0 + ds * h)) b = h; else a = h; }
      vec2 sh = s0 + ds * b;
      float t = abs(1.0 / mix(k0, k1, b) - P.z) + distance(sh, s0) * -P.z;
      vec2 e = min(sh, 1.0 - sh);
      return vec4(smear(sh, rough, t, jit), smoothstep(0.0, 0.06, e.x) * smoothstep(0.0, 0.08, e.y));
    }
    zPrev = z; fPrev = f;
  }
  // nothing in the way: if the ray left towards open sky, that sky is the reflection
  vec2 last = clamp(s0 + ds * m, 0.004, 0.996);
  if (texture2D(tDepth, last).x >= 0.99999) return vec4(overcast(smear(last, rough, 60.0, jit), 0.3), 0.8 * smoothstep(0.0, 0.05, min(s0.x, 1.0 - s0.x)));
  // a miss that ends on a wall still knows roughly what is there; answering "nothing" left dark dots in far reflections
  return vec4(smear(last, max(rough, 0.12), 40.0, jit), 0.55);
}
// how much of a lamp reaches P: a short walk towards it through the depth buffer, stopping at anything solid in between
float lampSeen(vec3 P, vec3 N, vec3 l, float dl, float jit) {
  float len = min(dl * 0.94, 7.0);
  vec3 O = P + N * (0.03 + 0.004 * -P.z);
  for (int i = 0; i < 14; i++) {
    float f = (float(i) + jit) / 14.0; f = f * f;                       // closer together at the foot, where the eye checks
    vec3 q = O + l * (0.04 + len * f);
    vec4 c = uProj * vec4(q, 1.0); vec2 s = c.xy / c.w * 0.5 + 0.5;
    if (c.w <= 0.0 || s.x < 0.0 || s.y < 0.0 || s.x > 1.0 || s.y > 1.0) return 1.0;
    float gap = viewZ(s) - q.z;                                         // over 0: something stands nearer the eye than the ray
    if (gap > 0.22 + 0.006 * -q.z && gap < 0.7) return smoothstep(0.75, 1.0, f);
  }
  return 1.0;
}
vec3 shafts(vec2 uv) {
  if (uShafts <= 0.001) return vec3(0.0);
  vec2 d = (uSun - uv) / uShaftN * 0.9;
  vec2 p = uv + d * ign(gl_FragCoord.xy);
  float acc = 0.0, decay = 1.0;
  for (int i = 0; i < 24; i++) {
    if (float(i) >= uShaftN) break;
    float sky = step(0.99999, texture2D(tDepth, p).x);
    acc += sky * smoothstep(0.5, 1.6, lum(texture2D(tDiffuse, p).rgb)) * decay;
    decay *= 0.955;
    p += d;
  }
  float r = length((uv - uSun) * vec2(uRes.x / uRes.y, 1.0));
  return uSunCol * acc / uShaftN * uShafts * 0.5 * exp(-r * 1.6);
}
// one lamp's (or shop window's) light on a point: how strong, and which of the two it is
float lampOn(int i, vec3 P, vec3 N, out vec3 l, out float dl, out float lamp) {
  l = uL[i].xyz - P; float d2 = dot(l, l); dl = sqrt(d2); l /= dl;
  // a lamp's shade throws it downwards and a little outwards (w > 0); a shop window lights the pavement and the road before it, and little of the wall above (w < 0)
  lamp = step(0.0, uL[i].w);
  float ca = dot(-l, uDownV), cone = mix(mix(0.05, 0.50, smoothstep(-0.25, 0.55, ca)), smoothstep(0.06, 0.50, ca) * mix(1.45, 1.0, ca), lamp);
  float win = clamp(1.0 - d2 * d2 / 2.6e6, 0.0, 1.0);
  // the square law, scaled to 1 straight under a 7 m lamp; a shopfront is a wide window, so it eases off near the glass
  float fall = mix(1.0 / (1.0 + d2 * 0.065), min(49.0 / (d2 + 6.0), 2.5), lamp);
  return abs(uL[i].w) * cone * win * win * max(dot(N, l) * 0.9 + 0.1, 0.0) * fall;
}
// how a point of ground reflects: x how much, y how rough, z puddle, w how far it faces up
vec4 ground(vec3 P, vec3 V, vec3 N, vec3 Nw, vec3 W, float dist) {
  float up = smoothstep(0.86, 0.97, Nw.y);
  // the sea reflects for itself (game/ocean.js): taken for wet ground, it turned to a sheet of glass in the rain
  if (uSeaOn > 0.5 && W.y < 9.0 && up > 0.0 && texture2D(tSeaShore, (W.xz * uSeaGrid.xy + 0.5) / uSeaGrid.zw).r > -34.0) up *= 1.0 - smoothstep(0.02, 0.09, W.y - seaBed(W.xz)) * step(seaBed(W.xz), 0.4);
  if (up <= 0.0 || uSteps < 0.5 || dist >= 420.0) return vec4(0.0);
  float pud = smoothstep(0.42, 0.68, vnoise(W.xz * uPScale) * 0.65 + vnoise(W.xz * uPScale * 3.1) * 0.35) * uPuddles;
  // the rough part of a wet road scatters its reflection; puddles are glass
  float rough = mix(mix(0.40, 0.09, uWet), 0.0, pud);
  float F = 0.04 + 0.96 * pow(1.0 - clamp(dot(-V, N), 0.0, 1.0), 5.0);
  float k = mix(uDry * F, mix(0.08 + 0.55 * F, 0.55 + 0.45 * F, pud), uWet);   // dry: a grazing sheen only
  return vec4(k * up * (1.0 - smoothstep(240.0, 420.0, dist)), rough, pud, up);
}
// the smoothed reflection (or lamp shadow) here: its four nearest texels, leaving out those on another level (a kerb, a car roof)
vec4 resolve(sampler2D t, vec2 uv, float h, float dist) {
  vec2 q = uv * uRRes - 0.5, b = floor(q), f = q - b; vec4 a = vec4(0.0); float w = 0.0;
  for (int j = 0; j < 2; j++) for (int i = 0; i < 2; i++) {
    vec2 o = vec2(float(i), float(j)), s = (clamp(b + o, vec2(0.0), uRRes - 1.0) + 0.5) / uRRes;
    vec4 v = texture2D(t, s);
    if (v.a <= 0.0) continue;
    float g = (mix(1.0 - f.x, f.x, o.x) * mix(1.0 - f.y, f.y, o.y) + 1e-3) * exp(-abs(dot(viewPos(s, texture2D(tDepth, s).x), -uDownV) - h) / (0.04 + 0.003 * dist));
    a += v * g; w += g;
  }
  return w > 1e-5 ? a / w : vec4(0.0);
}
`;
  // The reflections on their own, before the main pass, so they can be smoothed: colour x trust, trust (0 = not ground).
  const REFL_FRAG = HEAD + `
void main() {
  gl_FragColor = vec4(0.0);
  float d = texture2D(tDepth, vUv).x;
  if (d >= 0.99999) return;
  vec3 P = viewPos(vUv, d), V = normalize(P), N = depthNormal(vUv, P);
  float dist = length(P);
  vec4 g = ground(P, V, N, mat3(uViewInv) * N, (uViewInv * vec4(P, 1.0)).xyz, dist);
  if (g.x <= 0.004) return;
  // the ground is flat: its own up is steadier than the depth buffer's normal, and keeps the reflection still
  vec3 R = reflect(V, normalize(mix(N, -uDownV, smoothstep(0.93, 0.985, (mat3(uViewInv) * N).y))));
  vec4 r = trace(P, R, bayer(gl_FragCoord.xy) - 0.5, g.y);
  float a = max(r.a, 0.004);
  gl_FragColor = vec4(min(r.rgb, vec3(24.0)) * a, a);
}`;
  // The lamps' shadows on the ground the same way: how much of the nearest lamps' light arrives.
  const SHADE_FRAG = HEAD + `
void main() {
  gl_FragColor = vec4(0.0);
  float d = texture2D(tDepth, vUv).x;
  if (d >= 0.99999) return;
  vec3 P = viewPos(vUv, d), N = depthNormal(vUv, P);
  if ((mat3(uViewInv) * N).y <= 0.8) return;
  float all = 0.0, got = 0.0;
  for (int i = 0; i < 5; i++) {
    if (float(i) >= uShN || i >= uLN) break;
    vec3 l; float dl, lamp, e = lampOn(i, P, N, l, dl, lamp);
    if (e <= 0.02) continue;
    all += e; got += e * lampSeen(P, N, l, dl, bayer(gl_FragCoord.xy + float(i) * vec2(1.0, 2.0)));
  }
  gl_FragColor = vec4(vec3(all > 0.0 ? got / all : 1.0), 1.0);
}`;
  // Takes the 4x4 pattern out of either: a 5x5 window whose outer ring counts half is exactly 4 pixels wide, and centred. Only neighbours at
  // the same height count, so nothing leaks over a kerb or round a shoe.
  const SMOOTH_FRAG = HEAD + `
void main() {
  vec4 c0 = texture2D(tRefl, vUv);
  if (c0.a <= 0.0) { gl_FragColor = vec4(0.0); return; }
  vec3 P = viewPos(vUv, texture2D(tDepth, vUv).x);
  float h = dot(P, -uDownV), lim = 0.04 + 0.003 * length(P), w = 0.0; vec4 a = vec4(0.0);
  for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++) {
    vec2 s = vUv + vec2(float(i), float(j)) / uRRes;
    if (s.x < 0.0 || s.y < 0.0 || s.x > 1.0 || s.y > 1.0) continue;
    vec4 v = texture2D(tRefl, s);
    if (v.a <= 0.0) continue;
    float g = (abs(float(i)) > 1.5 ? 0.5 : 1.0) * (abs(float(j)) > 1.5 ? 0.5 : 1.0) * exp(-abs(dot(viewPos(s, texture2D(tDepth, s).x), -uDownV) - h) / lim);
    a += v * g; w += g;
  }
  gl_FragColor = a / max(w, 1e-5);
}`;
  const FRAG = HEAD + `
void main() {
  vec2 uv = vUv;
  vec3 c = texture2D(tDiffuse, uv).rgb;
  float d = texture2D(tDepth, uv).x;
  bool sky = d >= 0.99999;
  vec3 P = viewPos(uv, sky ? 0.9999 : d);
  vec3 V = normalize(P);
  vec3 Vw = normalize(mat3(uViewInv) * V);
  float mu = dot(Vw, uSunDirW);
  if (sky) {
    // a paler, hazier band at the horizon, as real air gives
    // overcast: rain clouds close the blue
    c = overcast(c, Vw.y);
    float hz = (1.0 - smoothstep(0.0, 0.28, Vw.y)) * uHorizon * uDay;
    c = mix(c, uHaze * max(lum(c), 0.0001) / max(lum(uHaze), 0.0001) * 1.05, hz);
  } else {
    float dist = length(P);
    vec3 N = depthNormal(uv, P);
    vec3 Nw = mat3(uViewInv) * N;
    vec3 W = (uViewInv * vec4(P, 1.0)).xyz;
    // ----- street lamps: a real light under every lamp head near the camera, on whatever is there (road, coat, car, wall)
    if (uLN > 0) {
      vec3 g = vec3(0.0);
      float seen = 1.0;
      if (uShN > 0.5 && Nw.y > 0.8) { vec4 sh = resolve(tShade, uv, dot(P, -uDownV), dist); if (sh.a > 0.0) seen = 1.0 - uShK * (1.0 - sh.r); }
      for (int i = 0; i < LAMPS; i++) {
        if (i >= uLN) break;
        vec3 l; float dl, lamp, e = lampOn(i, P, N, l, dl, lamp);
        if (float(i) < uShN) e *= seen;
        g += (lamp > 0.5 ? uLampCol : vec3(1.0, 0.80, 0.60)) * e;
      }
      // the picture stands in for the surface's own colour; what already glows (signs, windows) is not lit a second time
      c += (c * exp(-lum(c) * 7.0) + 0.0035) * g * uLampK;
    }
    // ----- pressed edges: how far the surface either side falls away from (or rises above) this point's own plane
    // (near things only: on a building across the street it drew a pale outline round every window)
    if (uEdge > 0.0 && dist < 34.0) {
      float w = 0.08 + dist * 0.0026;                                  // metres; never under a pixel or two
      vec2 o = clamp(vec2(uProj[0][0], uProj[1][1]) * 0.5 * w / dist, 1.3 / uRes, vec2(0.02));
      vec3 a0 = viewPos(uv + vec2(o.x, 0.0), texture2D(tDepth, uv + vec2(o.x, 0.0)).x) - P, a1 = viewPos(uv - vec2(o.x, 0.0), texture2D(tDepth, uv - vec2(o.x, 0.0)).x) - P;
      vec3 b0 = viewPos(uv + vec2(0.0, o.y), texture2D(tDepth, uv + vec2(0.0, o.y)).x) - P, b1 = viewPos(uv - vec2(0.0, o.y), texture2D(tDepth, uv - vec2(0.0, o.y)).x) - P;
      // a step in depth is another object, not this one's edge
      float lim = w * 5.0, ka = step(length(a0), lim) * step(length(a1), lim), kb = step(length(b0), lim) * step(length(b1), lim);
      float bend = (dot(N, a0 + a1) * ka + dot(N, b0 + b1) * kb) / w;   // under 0: an outer edge; over 0: an inner corner
      bend = sign(bend) * smoothstep(0.10, 0.9, abs(bend));
      c *= 1.0 - bend * uEdge * (bend > 0.0 ? 1.0 : 0.8) * (1.0 - smoothstep(14.0, 34.0, dist)) * smoothstep(2.5, 7.0, dist);   // (not on a face held close: it drew the facets of the cheek and jaw as lines)
    }
    // ----- reflections on what faces up
    vec4 G = ground(P, V, N, Nw, W, dist);
    if (G.w > 0.0) {
      if (G.x > 0.004) {
        vec4 r = resolve(tRefl, uv, dot(P, -uDownV), dist);
        c *= 1.0 - uWet * mix(0.3, 0.55, G.z) * G.w;        // wet stone and asphalt darken
        if (r.a > 0.0) c = mix(c, min(r.rgb / r.a, vec3(mix(1.6, 6.0, uWet))), G.x * r.a);
      } else {
        c *= 1.0 - uWet * 0.3 * G.w;
      }
    }
    // ----- the sun in the air over distance
    float far = 1.0 - exp(-max(dist - 40.0, 0.0) * 0.0011);
    float phase = 0.25 + 1.6 * pow(max(mu, 0.0), 6.0);
    c += uSunCol * far * phase * uMie * 0.16 * uDay;
  }
  // ----- the lamps' light in the air, brighter in rain and mist
  if (uLN > 0 && uLampAir > 0.0) {
    float T = sky ? 200.0 : length(P); vec3 a = vec3(0.0);
    for (int i = 0; i < LAMPS; i++) {
      if (i >= uLN) break;
      vec3 q = -uL[i].xyz; float b = dot(V, q), h = 1.0 / sqrt(max(dot(q, q) - b * b, 0.06));
      a += uLampCol * (max(uL[i].w, 0.0) * h * (atan((T + b) * h) - atan(b * h)));
    }
    c += a * uLampAir;
  }
  c += shafts(uv);
  // ----- the eye
  if (uAdaptOn > 0.5) {
    float avg = max(texture2D(tAdapt, vec2(0.5)).r, 0.0005);
    c *= clamp(pow(uAdaptKey / avg, uAdaptPow), uAdaptMin, uAdaptMax);
  }
  // a lit sign keeps its colour and its lettering: very bright light is folded down before the bloom, evenly across the channels
  float mx = max(c.r, max(c.g, c.b)), over = max(mx - uKnee, 0.0);
  if (over > 0.0) c *= (uKnee + over / (1.0 + over * 0.45)) / mx;
  gl_FragColor = vec4(max(c, 0.0), 1.0);
}`;

  NG.glsl = { main: FRAG, refl: REFL_FRAG, shade: SHADE_FRAG, smooth: SMOOTH_FRAG };      // for Game/tools/wet-ground-test.mjs

  // the frame's average brightness (a log average over a 12x8 grid), blended into last frame's
  const ADAPT_FRAG = `
precision highp float;
varying vec2 vUv;
uniform sampler2D tSrc, tPrev, tDepth;
uniform float uBlend;
void main() {
  float acc = 0.0, w = 0.0;
  for (int y = 0; y < 8; y++) for (int x = 0; x < 12; x++) {
    vec2 p = vec2((float(x) + 0.5) / 12.0, (float(y) + 0.5) / 8.0);
    float cw = 1.0 - 0.6 * length(p - 0.5);                  // the middle of the picture counts more
    vec3 c = texture2D(tSrc, p).rgb;
    acc += log(max(dot(c, vec3(0.2126, 0.7152, 0.0722)), 0.0005)) * cw; w += cw;
  }
  float now = exp(acc / w);
  float prev = texture2D(tPrev, vec2(0.5)).r;
  gl_FragColor = vec4(prev <= 0.0 ? now : mix(prev, now, uBlend), 0.0, 0.0, 1.0);
}`;

  // camera motion blur from depth and last frame's camera
  const BLUR_FRAG = `
precision highp float;
varying vec2 vUv;
uniform sampler2D tDiffuse, tDepth;
uniform mat4 uProjInv, uViewInv, uPrevVP;
uniform vec3 uKeep;
uniform float uAmt, uKeepR, uTime;
void main() {
  vec2 uv = vUv;
  float d = texture2D(tDepth, uv).x;
  vec4 v = uProjInv * vec4(uv * 2.0 - 1.0, min(d, 0.9999) * 2.0 - 1.0, 1.0);
  vec3 W = (uViewInv * vec4(v.xyz / v.w, 1.0)).xyz;
  vec3 base = texture2D(tDiffuse, uv).rgb;
  if (d < 0.99999 && distance(W, uKeep) < uKeepR) { gl_FragColor = vec4(base, 1.0); return; }
  vec4 pc = uPrevVP * vec4(W, 1.0);
  vec2 prev = pc.xy / pc.w * 0.5 + 0.5;
  vec2 vel = (uv - prev) * uAmt;
  float L = length(vel);
  if (L > 0.035) vel *= 0.035 / L;
  if (L < 0.0008) { gl_FragColor = vec4(base, 1.0); return; }
  vec3 acc = base; float w = 1.0;
  float j = fract(sin(dot(uv, vec2(12.9898, 78.233)) + uTime) * 43758.5453);
  for (int i = 1; i <= 8; i++) {
    vec2 o = vel * ((float(i) + j - 0.5) / 8.0 - 0.5);
    vec2 s = clamp(uv + o, 0.001, 0.999);
    float ds = texture2D(tDepth, s).x;
    vec4 vs = uProjInv * vec4(s * 2.0 - 1.0, min(ds, 0.9999) * 2.0 - 1.0, 1.0);
    vec3 Ws = (uViewInv * vec4(vs.xyz / vs.w, 1.0)).xyz;
    float keep = (ds < 0.99999 && distance(Ws, uKeep) < uKeepR) ? 0.0 : 1.0;   // do not smear the car into the road
    acc += texture2D(tDiffuse, s).rgb * keep; w += keep;
  }
  gl_FragColor = vec4(acc / w, 1.0);
}`;

  // ------------------------------------------------------------------ levels
  function ceiling() {
    if (NG.forced) return 2;
    try { if (window.GFX_SAFE && GFX_SAFE.level >= 2) return 0; } catch (e) { /* none */ }
    try { if (window.GPU_GUARD && GPU_GUARD.legacy) return 0; } catch (e) { /* none */ }
    if (typeof gfx !== "object" || !(gfx.tier === "high" || gfx.tier === "ultra")) return 0;
    try { if (window.GPU_GUARD && GPU_GUARD.on) return 1; } catch (e) { /* none */ }
    return gfx.tier === "ultra" ? 3 : 2;
  }
  const STEPS = [0, 16, 28, 40], RSCALE = [0, 0.6, 0.75, 1],      // steps per reflected ray, and the size of the reflection picture
    SHAFT_N = [0, 0, 12, 20];

  // ------------------------------------------------------------------ build
  let adaptA = null, adaptB = null, adaptQ = null, adaptMat = null;
  function build() {
    if (NG.pass || typeof fx !== "object" || !fx.composer || !THREE.ShaderPass || !fx.p || !fx.p.ssao) return NG.pass;
    const pass = new THREE.ShaderPass({
      uniforms: {
        tDiffuse: { value: null }, tDepth: { value: null }, tAdapt: { value: null }, tRefl: { value: null }, tShade: { value: null }, uRRes: { value: new THREE.Vector2(2, 2) },
        uProj: { value: new THREE.Matrix4() }, uProjInv: { value: new THREE.Matrix4() }, uViewInv: { value: new THREE.Matrix4() },
        uRes: { value: new THREE.Vector2(2, 2) }, uSun: { value: new THREE.Vector2(0.5, 0.5) },
        uSunCol: { value: new THREE.Color(1, 0.9, 0.8) }, uHaze: { value: new THREE.Color(0.7, 0.75, 0.8) }, uSunDirW: { value: new THREE.Vector3(0, 1, 0) },
        uEdge: { value: 0 }, uShN: { value: 0 }, uShK: { value: 0 }, uSteps: { value: 0 }, uDry: { value: 0 }, uWet: { value: 0 }, uPuddles: { value: 0 }, uPScale: { value: 0.09 }, tSeaBed: { value: null }, tSeaShore: { value: null }, uSeaGrid: { value: new THREE.Vector4(1, 1, 1, 1) }, uSeaOn: { value: 0 },
        uShafts: { value: 0 }, uShaftN: { value: 12 }, uMie: { value: 0 }, uHorizon: { value: 0 }, uDay: { value: 1 }, uTime: { value: 0 },
        uAdaptOn: { value: 0 }, uAdaptKey: { value: 0.3 }, uAdaptMin: { value: 0.8 }, uAdaptMax: { value: 1.7 }, uAdaptPow: { value: 0.5 }, uFar: { value: 1000 },
        uCloud: { value: 0 }, uKnee: { value: 1.6 }, uLampK: { value: 0 }, uLampAir: { value: 0 }, uLN: { value: 0 }, uLampCol: { value: new THREE.Color(1.0, 0.76, 0.48) }, uDownV: { value: new THREE.Vector3(0, -1, 0) },
        uL: { value: Array.from({ length: LAMPS }, () => new THREE.Vector4()) }
      },
      vertexShader: VERT, fragmentShader: FRAG
    });
    pass.enabled = false;
    const blur = new THREE.ShaderPass({
      uniforms: {
        tDiffuse: { value: null }, tDepth: { value: null }, uProjInv: { value: new THREE.Matrix4() }, uViewInv: { value: new THREE.Matrix4() },
        uPrevVP: { value: new THREE.Matrix4() }, uKeep: { value: new THREE.Vector3() }, uKeepR: { value: 3.6 }, uAmt: { value: 0 }, uTime: { value: 0 }
      },
      vertexShader: VERT, fragmentShader: BLUR_FRAG
    });
    blur.enabled = false;
    const list = fx.composer.passes, at = list.indexOf(fx.p.ssao);
    fx.composer.insertPass(pass, at >= 0 ? at + 1 : 1);
    fx.composer.insertPass(blur, list.indexOf(pass) + 1);
    // eye adaptation targets
    const rt = () => new THREE.WebGLRenderTarget(1, 1, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, format: THREE.RGBAFormat, type: THREE.HalfFloatType, depthBuffer: false, stencilBuffer: false });
    adaptA = rt(); adaptB = rt();
    adaptMat = new THREE.ShaderMaterial({ uniforms: { tSrc: { value: null }, tPrev: { value: null }, tDepth: { value: null }, uBlend: { value: 1 } }, vertexShader: VERT, fragmentShader: ADAPT_FRAG, depthTest: false, depthWrite: false });
    adaptQ = new THREE.FullScreenQuad(adaptMat);
    // the reflections and lamp shadows, drawn and smoothed just before the main pass; they read the same uniforms (by reference)
    const reader = {}; for (const k in pass.uniforms) reader[k] = pass.uniforms[k];
    const fsq = (frag, u) => new THREE.FullScreenQuad(new THREE.ShaderMaterial({ uniforms: u, vertexShader: VERT, fragmentShader: frag, depthTest: false, depthWrite: false }));
    const reflQ = fsq(REFL_FRAG, reader), shadeQ = fsq(SHADE_FRAG, reader), smoothQ = fsq(SMOOTH_FRAG, Object.assign({}, reader, { tRefl: { value: null } }));
    const buf = type => new THREE.WebGLRenderTarget(2, 2, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, format: THREE.RGBAFormat, type, depthBuffer: false, stencilBuffer: false });
    const raw = buf(THREE.HalfFloatType), refl = buf(THREE.HalfFloatType), shade = buf(THREE.UnsignedByteType);
    NG.quads = [reflQ, shadeQ, smoothQ];
    function before(r, readBuffer) {
      const u = pass.uniforms, S = RSCALE[NG.level] || 0.75, w = Math.max(2, Math.round(u.uRes.value.x * S)), h = Math.max(2, Math.round(u.uRes.value.y * S));
      if (raw.width !== w || raw.height !== h) [raw, refl, shade].forEach(t => t.setSize(w, h));
      u.uRRes.value.set(w, h); u.tDiffuse.value = readBuffer.texture; u.tRefl.value = u.tShade.value = null;
      const was = r.getRenderTarget(), draw = (q, out) => {
        r.setRenderTarget(raw); q.render(r);
        smoothQ.material.uniforms.tRefl.value = raw.texture;
        r.setRenderTarget(out); smoothQ.render(r);
      };
      draw(reflQ, refl);
      if (u.uLN.value > 0 && u.uShN.value > 0) draw(shadeQ, shade);
      u.tRefl.value = refl.texture; u.tShade.value = shade.texture;
      r.setRenderTarget(was);
    }
    // measure the frame just before the main pass reads it: the pass's own render is wrapped
    const render = pass.render.bind(pass);
    pass.render = function (r, writeBuffer, readBuffer, dt, mask) {
      if (pass.uniforms.uAdaptOn.value > 0.5) {
        adaptMat.uniforms.tSrc.value = readBuffer.texture;
        adaptMat.uniforms.tPrev.value = adaptA.texture;
        const was = r.getRenderTarget();
        r.setRenderTarget(adaptB); adaptQ.render(r); r.setRenderTarget(was);
        const t = adaptA; adaptA = adaptB; adaptB = t;
        pass.uniforms.tAdapt.value = adaptA.texture;
      }
      before(r, readBuffer);
      return render(r, writeBuffer, readBuffer, dt, mask);
    };
    NG.pass = pass; NG.blurPass = blur;
    fx.p.nextgen = pass; fx.p.ngblur = blur;
    return pass;
  }

  // ------------------------------------------------------------------ per frame
  const v3 = new THREE.Vector3(), prevVP = new THREE.Matrix4(), curVP = new THREE.Matrix4();
  let lastT = performance.now(), havePrev = false;
  function clamp01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  // the lamp heads nearest the camera, from a 60 m grid over the list buildStreetLights leaves in lampLook.list
  let grid = null, gridRev = -1;
  const near = [], glow = [];
  function lamps(out, lit) {
    const list = typeof lampLook === "object" && lampLook.list;
    if (!list || !list.length) return 0;
    if (gridRev !== lampLook.rev) {
      grid = new Map(); gridRev = lampLook.rev;
      list.forEach(p => { const k = Math.floor(p[0] / 60) + "," + Math.floor(p[2] / 60), a = grid.get(k); if (a) a.push(p); else grid.set(k, [p]); });
    }
    // centred a little ahead of the camera: that is where the light will be seen
    camera.getWorldDirection(v3); const cx = camera.position.x + v3.x * 22, cz = camera.position.z + v3.z * 22, cy = camera.position.y;
    near.length = 0;
    const gx = Math.floor(cx / 60), gz = Math.floor(cz / 60);
    for (let j = gz - 1; j <= gz + 1; j++) for (let i = gx - 1; i <= gx + 1; i++) {
      const a = grid.get(i + "," + j); if (!a) continue;
      for (let n = 0; n < a.length; n++) { const p = a[n], d = Math.hypot(p[0] - cx, p[2] - cz); if (d < 75 && Math.abs(p[1] - cy) < 60) near.push([d, p]); }
    }
    near.sort((a, b) => a[0] - b[0]);
    // shopfronts with their lights on: the built fronts (game/shop-life.js) know where they glow; without them, the shops with a door
    const cap = NG.level > 1 ? LAMPS : 8; glow.length = 0;
    const add = (x, y, z, k) => { const d = Math.hypot(x - cx, z - cz); if (d < 60) glow.push([d, [x, y, z], -k]); };
    if (window.ShopLife && ShopLife.lights) ShopLife.lights(cx, cz, 60, add);
    else if (typeof shops === "object" && shops.list) for (let n = 0; n < shops.list.length; n++) {
      const s = shops.list[n]; if (!s.door || s.vend) continue;
      add(s.door[0] + Math.sin(s.yaw || 0) * 2.2, (s.groundY || 0) + 3.1, s.door[1] + Math.cos(s.yaw || 0) * 2.2, 0.8);
    }
    glow.sort((a, b) => a[0] - b[0]);
    // street lamps first (the first few cast shadows), but a shopping street keeps most of the places for its windows
    near.length = Math.min(near.length, Math.max(cap - glow.length, 5), cap);
    for (let i = 0; i < glow.length && near.length < cap; i++) near.push(glow[i]);
    const n = near.length;
    for (let i = 0; i < n; i++) {
      const p = near[i][1];
      v3.set(p[0], p[1], p[2]).applyMatrix4(camera.matrixWorldInverse);
      out[i].set(v3.x, v3.y, v3.z, (near[i][2] || 1) * lit * clamp01((75 - near[i][0]) / 20));     // fades in, so none pops
    }
    return n;
  }
  function feed(pass, dt) {
    const u = pass.uniforms, sp = fx.p.scene, K = NG.k, L = NG.level;
    u.tDepth.value = sp && sp.rt ? sp.rt.depthTexture : null;
    u.uProj.value.copy(camera.projectionMatrix); u.uProjInv.value.copy(camera.projectionMatrixInverse); u.uViewInv.value.copy(camera.matrixWorld);
    u.uRes.value.set(fx.w || 2, fx.h || 2); u.uFar.value = camera.far;
    u.uTime.value = (NG.frames++ % 991) * 0.6131;
    const indoor = (typeof interior === "object" && interior && interior.active) || (window.shigoto && shigoto.engine && shigoto.engine.weather && shigoto.engine.weather.indoors);
    // the weather
    let wet = 0, pud = 0;
    try { const w = shigoto.engine.weather; wet = clamp01(w.wetness || 0); pud = clamp01(w.puddles || 0); } catch (e) { /* no weather engine */ }
    if (indoor) { wet = 0; pud = 0; }
    u.uSteps.value = STEPS[L];
    u.uDry.value = K.dry * (indoor ? 2.5 : 1);           // polished indoor floors get more of it
    u.uWet.value = wet * K.wet; u.uPuddles.value = Math.max(pud, wet * 0.6); u.uPScale.value = K.puddleScale;
    const SU = window.SEA && SEA.patch && !indoor ? SEA.patch.U : null; u.uSeaOn.value = SU ? 1 : 0;
    if (SU) { u.tSeaBed.value = SU.tHeightF.value; u.tSeaShore.value = SU.tShore.value; u.uSeaGrid.value.set(SU.gridK.value.x, SU.gridK.value.y, SU.gridN.value.x, SU.gridN.value.y); }
    // the sun
    let on = 0, day = 0;
    try {
      day = clamp01((sunDir.y + 0.05) / 0.25);
      v3.copy(sunDir).multiplyScalar(5000).add(camera.position).project(camera);
      u.uSun.value.set(v3.x * 0.5 + 0.5, v3.y * 0.5 + 0.5);
      const off = Math.max(Math.abs(v3.x), Math.abs(v3.y));
      on = v3.z < 1 ? clamp01((1.8 - off) / 0.8) : 0;
      on *= clamp01((sunDir.y + 0.03) / 0.1);
      u.uSunDirW.value.copy(sunDir).normalize();
      if (sunLight) u.uSunCol.value.copy(sunLight.color).multiplyScalar(0.4 + 0.6 * Math.min(1.4, sunLight.intensity));
    } catch (e) { on = 0; }
    if (scene && scene.fog) u.uHaze.value.copy(scene.fog.color);
    const cine = window.ULTRAMAX && ULTRAMAX.level > 0;      // the cutscene mode draws its own shafts and air
    u.uDay.value = indoor ? 0 : day * (1 - 0.6 * wet);
    u.uShafts.value = (cine || indoor || !SHAFT_N[L]) ? 0 : on * K.shafts * (1 - wet);
    u.uShaftN.value = SHAFT_N[L] || 12;
    u.uMie.value = cine ? 0 : K.mie; u.uHorizon.value = cine ? 0 : K.horizon;
    // overcast and street lamps
    let cloud = 0; try { cloud = clamp01(((shigoto.engine.weather.cur || {}).cloud || 0) - 0.35) / 0.45; cloud = clamp01(cloud); } catch (e) { /* none */ }
    u.uCloud.value = indoor ? 0 : cloud * K.overcast;
    u.uDownV.value.set(0, -1, 0).transformDirection(camera.matrixWorldInverse);
    const lit = typeof nightState === "object" ? clamp01(nightState.lit) : 0;
    u.uLN.value = indoor || lit < 0.03 ? 0 : lamps(u.uL.value, lit);
    u.uKnee.value = 2.2 - 1.3 * lit;
    u.uLampK.value = K.lamp; u.uLampAir.value = K.lampAir * (1 + 2.5 * wet);
    // the painted pool under each lamp hands over to the real light
    if (typeof lampLook === "object" && lampLook.near) lampLook.near.value = u.uLN.value ? 0.10 : 1;
    u.uShN.value = [0, 1, 3, 5][L]; u.uShK.value = K.lampShadow;
    u.uEdge.value = window.KONTO_CLAY && KONTO_CLAY.on ? K.edge : 0;
    // the eye
    const adapt = L >= 2 || NG.forced;
    u.uAdaptOn.value = adapt ? 1 : 0;
    // rooms are lit to be seen: the eye settles darker there and hardly opens up, or pale floors burn out
    u.uAdaptKey.value = indoor ? K.adaptKey * 0.62 : K.adaptKey; u.uAdaptMin.value = indoor ? 0.6 : K.adaptMin; u.uAdaptMax.value = indoor ? 1.1 : K.adaptMax; u.uAdaptPow.value = K.adaptPow;
    if (adaptMat) {
      adaptMat.uniforms.uBlend.value = 1 - Math.exp(-K.adaptRate * Math.min(dt, 0.25));
      adaptMat.uniforms.tDepth.value = u.tDepth.value;
    }
  }
  function feedBlur(blur) {
    const u = blur.uniforms, car = typeof drive === "object" && drive ? drive.car : null;
    curVP.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    let amt = 0;
    if (car && !(window.ULTRAMAX && ULTRAMAX.level > 0) && !(typeof camMode === "object" && camMode.on)) {
      const sp = Math.abs(car.speed || 0);
      amt = clamp01((sp - 9) / 25) * NG.k.blur * (NG.level >= 2 ? 1 : 0.6);
    }
    if (typeof gameSet === "object" && gameSet && gameSet.motionBlur === false) amt = 0;
    NG.blurOn = amt > 0.01 && havePrev;
    blur.enabled = NG.blurOn;
    if (NG.blurOn) {
      u.tDepth.value = fx.p.scene.rt.depthTexture;
      u.uProjInv.value.copy(camera.projectionMatrixInverse); u.uViewInv.value.copy(camera.matrixWorld);
      u.uPrevVP.value.copy(prevVP); u.uAmt.value = amt * 0.9; u.uTime.value = NG.frames * 0.37;
      if (car.pos) u.uKeep.value.set(car.pos.x, car.pos.y + 0.8, car.pos.z);
      const kd = typeof CAR_KINDS === "object" && CAR_KINDS[car.kind];
      u.uKeepR.value = Math.max(3, (kd && kd.L ? kd.L : 5) * 0.5 + 1.2);      // a bus is longer than a hatchback
    }
    prevVP.copy(curVP); havePrev = true;
  }

  function frame() {
    const now = performance.now(), dt = Math.min(0.5, (now - lastT) / 1000); lastT = now;
    const want = (NG.on || NG.forced) ? ceiling() : 0;
    if (want !== NG.level) { NG.level = want; NG.why = want ? ["", "lite", "high", "ultra"][want] : "off"; }
    const pass = build();
    if (!pass) return;
    pass.enabled = NG.level > 0;
    if (NG.level > 0) { camera.updateMatrixWorld(); feed(pass, dt); feedBlur(NG.blurPass); }
    else { if (typeof lampLook === "object" && lampLook.near) lampLook.near.value = 1; NG.blurPass.enabled = false; NG.blurOn = false; havePrev = false; }
    // a graphics driver that cannot build these shaders would show black: step aside instead
    if (NG.level > 0 && !NG.checked && NG.frames > 2) {
      NG.checked = true;
      const bad = m => { const q = renderer.properties.get(m).program || renderer.properties.get(m).currentProgram; return !!(q && q.diagnostics && q.diagnostics.runnable === false); };
      if (bad(pass.material) || bad(adaptMat) || NG.quads.some(q => bad(q.material))) { NG.on = NG.forced = false; NG.why = "shader"; console.warn("[NextGen] this graphics driver cannot build the light pass; it is off"); }
    }
  }

  function hook() {
    if (typeof window.fxRender !== "function") { setTimeout(hook, 500); return; }
    const inner = window.fxRender;
    window.fxRender = function () {
      try { if (fx.composer) frame(); } catch (e) { console.warn("[NextGen]", e); NG.level = 0; if (NG.pass) NG.pass.enabled = false; if (NG.blurPass) NG.blurPass.enabled = false; }
      const r = inner.apply(this, arguments);
      if (fx.composer && !NG.pass) try { frame(); } catch (e) { /* next frame */ }
      return r;
    };
  }
  hook();

  // A city night is never black: the sky over it gives a dim blue light of its own, enough to read a street by.
  function hookSky() {
    if (typeof window.applySky !== "function") return;
    const inner = window.applySky;
    window.applySky = function (h) {
      const r = inner.apply(this, arguments);
      if (NG.level > 0 && hemiLight) hemiLight.intensity += NG.k.night * clamp01(-h * 4 + 0.2);
      return r;
    };
  }
  hookSky();

  NG.set = function (on) { NG.on = !!on; try { localStorage.setItem("konto.nextgen", on ? "1" : "0"); } catch (e) { /* none */ } return NG.report(); };
  NG.report = function () {
    const u = NG.pass && NG.pass.uniforms;
    return { version: NG.version, on: NG.on, level: NG.level, why: NG.why, ceiling: ceiling(), pass: !!NG.pass, blur: NG.blurOn,
      wet: u ? +u.uWet.value.toFixed(2) : 0, steps: u ? u.uSteps.value : 0, adapt: u ? !!u.uAdaptOn.value : false };
  };
  console.log("[NextGen] " + NG.version + " ready: reflections, light in the air, eye adaptation, motion blur");
})();
