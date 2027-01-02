// Surfaces: one set of shader inputs (wetness, rain, wind, time, lightning) that every material in the world reads.
//
// Any three.js Standard, Physical, Phong or Lambert material can be "adopted": its shader gets a small patch that
// darkens it and makes it glossy as it gets wet, fills dips in flat ground with puddles that hold sharp reflections,
// and rings those puddles with raindrop ripples. Materials keep working exactly as before when it is dry, and any
// onBeforeCompile a material already had (the game's own shader tweaks) still runs first.

const RIPPLE_GLSL = /* glsl */ `
uniform float shWet;
uniform float shRain;
uniform float shTime;
uniform float shPuddles;
uniform sampler2D rOcc;
uniform vec4 rOccInfo;
uniform float rOccOn;
uniform float rOccRes;
varying vec3 vShWorldPos;
varying vec3 vShWorldN;
float shHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float shNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(shHash(i), shHash(i + vec2(1, 0)), f.x), mix(shHash(i + vec2(0, 1)), shHash(i + vec2(1, 1)), f.x), f.y);
}
float shFbm(vec2 p) { return 0.5 * shNoise(p) + 0.3 * shNoise(p * 2.13 + 7.1) + 0.2 * shNoise(p * 4.37 + 3.3); }
// Raindrop rings: each cell of a grid gets a drop at a random moment in a repeating cycle; its ring spreads and fades.
vec2 shRipples(vec2 p, float t) {
  vec2 g = vec2(0.0);
  for (int k = 0; k < 2; k++) {
    vec2 q = p * (k == 0 ? 5.0 : 7.3) + float(k) * 17.3;
    vec2 cell = floor(q);
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
      vec2 c = cell + vec2(float(i), float(j));
      float h = shHash(c);
      vec2 centre = c + vec2(shHash(c + 3.1), shHash(c + 5.7));
      float ph = fract(t * (0.9 + 0.4 * h) + h * 7.0);
      vec2 d = q - centre;
      float r = length(d);
      float ring = ph * 0.7;
      float w = sin((r - ring) * 28.0) * smoothstep(0.08, 0.0, abs(r - ring)) * (1.0 - ph) * (1.0 - ph);
      g += normalize(d + 1e-4) * w;
    }
  }
  return g;
}
float shWetAmt;
float shPuddle;
float shShel;
// Under cover? The rain engine's occlusion map holds the highest surface around the camera; a floor below it is
// sheltered. The map's texels are 16 cm squares, and asking it straight drew the dry patch under every sign and awning
// as a staircase of them. So the answer (above or not) is blended over 4x4 texels with a cubic spline, which has no
// corners left in it, and the place asked about wanders a little, as rain blowing in under an edge does.
float shCover(vec2 cell, float y) {
  if (cell.x < 0.0 || cell.y < 0.0 || cell.x >= rOccRes || cell.y >= rOccRes) return 0.0;
  float h = texture2D(rOcc, (cell + 0.5) / rOccRes).r;
  return h > -900.0 ? step(y + 0.3, h + rOccInfo.w) : 0.0;
}
float shShelter(vec3 wp) {
  if (rOccOn < 0.5) return 0.0;
  vec2 xz = wp.xz + (vec2(shNoise(wp.xz * 1.9), shNoise(wp.xz * 1.9 + 19.7)) - 0.5) * 0.5;
  vec2 q = (vec2(xz.x - rOccInfo.x, -(xz.y - rOccInfo.y)) / rOccInfo.z + 0.5) * rOccRes - 0.5;
  if (q.x < -2.0 || q.y < -2.0 || q.x > rOccRes + 1.0 || q.y > rOccRes + 1.0) return 0.0;
  vec2 b = floor(q), f = q - b, g = 1.0 - f, f2 = f * f, f3 = f2 * f;
  vec2 w0 = g * g * g / 6.0, w1 = (4.0 - 6.0 * f2 + 3.0 * f3) / 6.0, w3 = f3 / 6.0, w2 = 1.0 - w0 - w1 - w3;
  float s = 0.0;
  for (int j = 0; j < 4; j++) {
    float wy = j == 0 ? w0.y : j == 1 ? w1.y : j == 2 ? w2.y : w3.y, y = b.y + float(j) - 1.0;
    s += wy * (w0.x * shCover(vec2(b.x - 1.0, y), wp.y) + w1.x * shCover(vec2(b.x, y), wp.y)
             + w2.x * shCover(vec2(b.x + 1.0, y), wp.y) + w3.x * shCover(vec2(b.x + 2.0, y), wp.y));
  }
  return s;
}
void shSurface(vec3 wp, vec3 wn) {
  float up = clamp(wn.y, 0.0, 1.0);
  // walls take less water and in streaks running down them; anything facing the sky soaks fully
  float streak = 0.65 + 0.35 * shNoise(vec2(wp.x * 1.7 + wp.z * 1.7, wp.y * 0.12));
  shWetAmt = shWet * mix(streak * 0.75, 1.0, smoothstep(0.3, 0.9, up));
  float n = shFbm(wp.xz * 0.11) * 0.7 + shFbm(wp.xz * 0.5) * 0.3;
  shPuddle = smoothstep(0.66 - shPuddles * 0.12, 0.71 - shPuddles * 0.12, n) * smoothstep(0.93, 0.99, up) * smoothstep(0.35, 0.9, shWet);
  // floors under awnings, arcades and bridges stay (mostly) dry, with no puddles or ripples
  shShel = up > 0.35 ? shShelter(wp) : 0.0;
  shWetAmt *= 1.0 - 0.85 * shShel;
  shPuddle *= 1.0 - shShel;
}
`;

export class Surfaces {
  constructor(engine) {
    this.engine = engine;
    const T = engine.THREE;
    this.uniforms = {
      shWet: { value: 0 },
      shRain: { value: 0 },
      shTime: { value: 0 },
      shPuddles: { value: 0.5 },
      shWind: { value: new T.Vector2(1, 0) },
      shLightning: { value: 0 },
      shNight: { value: 0 },
      // the rain engine's occlusion height map (a 1x1 "nothing overhead" until the first pass)
      rOcc: { value: Surfaces._emptyOcc(T) },
      rOccInfo: { value: new T.Vector4(0, 0, 1, 0) },
      rOccOn: { value: 0 },
      rOccRes: { value: 1 }
    };
    this.adopted = new WeakSet();
    this.count = 0;
    this._scanAt = 0;
  }

  // Patch one material. Returns true if it was patched.
  adopt(mat) {
    if (!mat || this.adopted.has(mat) || (mat.userData && mat.userData.shDry)) return false;
    const kind = mat.isMeshStandardMaterial ? "std" : mat.isMeshPhongMaterial ? "phong" : mat.isMeshLambertMaterial ? "lambert" : null;
    if (!kind || mat.isShaderMaterial) return false;
    this.adopted.add(mat);
    this.count++;
    const U = this.uniforms;
    const prev = mat.onBeforeCompile;
    const prevKey = mat.customProgramCacheKey;
    mat.onBeforeCompile = function (shader, renderer) {
      if (prev && prev !== Surfaces._noop) prev.call(this, shader, renderer);
      Object.assign(shader.uniforms, U);
      let vs = shader.vertexShader;
      if (vs.indexOf("vShWorldPos") < 0) {
        vs = "varying vec3 vShWorldPos;\nvarying vec3 vShWorldN;\n" + vs;
        vs = vs.replace("#include <project_vertex>", `#include <project_vertex>
  {
    vec4 shP = vec4(transformed, 1.0);
    vec3 shN = objectNormal;
    #ifdef USE_INSTANCING
      shP = instanceMatrix * shP; shN = mat3(instanceMatrix) * shN;
    #endif
    vShWorldPos = (modelMatrix * shP).xyz;
    vShWorldN = normalize(mat3(modelMatrix) * shN);
  }`);
      }
      shader.vertexShader = vs;
      let fs = shader.fragmentShader;
      fs = fs.replace("#include <common>", "#include <common>\n" + RIPPLE_GLSL);
      // wet albedo is darker: water fills the pores and light goes in instead of scattering back out
      fs = fs.replace("#include <color_fragment>", `#include <color_fragment>
  shWetAmt = 0.0; shPuddle = 0.0; shShel = 0.0;
  if (shWet > 0.001) {
    shSurface(vShWorldPos, dot(vShWorldN, vShWorldN) > 1e-8 ? normalize(vShWorldN) : vec3(0.0, 1.0, 0.0));
    diffuseColor.rgb *= mix(1.0, 0.52, shWetAmt);
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.55 + vec3(0.004, 0.006, 0.008), shPuddle);
  }`);
      if (kind === "std") {
        fs = fs.replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
  roughnessFactor = mix(roughnessFactor, min(roughnessFactor, 0.16), shWetAmt);
  roughnessFactor = mix(roughnessFactor, 0.025, shPuddle);
  // water running down walls in thin rivulets while it rains
  {
    float wall = 1.0 - smoothstep(0.2, 0.5, abs(vShWorldN.y));
    if (wall > 0.01 && shRain > 0.05 && shWetAmt > 0.1) {
      float riv = shNoise(vec2((vShWorldPos.x + vShWorldPos.z) * 7.0, vShWorldPos.y * 0.7 + shTime * 1.4));
      riv = smoothstep(0.7, 0.9, riv) * wall * shRain * shWetAmt;
      roughnessFactor = mix(roughnessFactor, 0.04, riv);
    }
  }`);
      } else if (kind === "phong") {
        fs = fs.replace("#include <specularmap_fragment>", `#include <specularmap_fragment>
  specularStrength = mix(specularStrength, 1.0, max(shWetAmt * 0.6, shPuddle));`);
      }
      if (kind !== "lambert") {
        // raindrop ripples bend the normal inside puddles (and faintly on any wet floor)
        fs = fs.replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
  // water lies level: it fills the grain of wet ground (its normal map) and covers it in a puddle. Left in, every grain of
  // the asphalt caught the sun or a lamp on its own, as a scatter of lone white pixels.
  float shLost = 0.0;
  if (shWetAmt > 0.01 && vShWorldN.y > 0.5) {
    float film = max(shWetAmt * 0.8, shPuddle) * smoothstep(0.5, 0.9, vShWorldN.y);
    normal = normalize(mix(normal, normalize((viewMatrix * vec4(vShWorldN, 0.0)).xyz), film));
  }
  if (shRain > 0.01 && (shPuddle > 0.01 || shWetAmt > 0.5)) {
    vec2 rg = shRipples(vShWorldPos.xz, shTime) * shRain * mix(0.03, 0.15, shPuddle);
    vec3 nw = normalize(vec3(-rg.x, 1.0, -rg.y));
    // a ring is about 3 cm across its crest: once a pixel covers more than that, rings are only noise, so they fade out
    vec2 px = max(abs(dFdx(vShWorldPos.xz)), abs(dFdy(vShWorldPos.xz)));
    float k = max(shPuddle, (shWetAmt - 0.5) * 0.4) * smoothstep(0.9, 0.98, vShWorldN.y) * (1.0 - shShel);
    float far = smoothstep(0.006, 0.030, max(px.x, px.y)), slope = shRain * mix(0.03, 0.15, shPuddle) * k;
    shLost = slope * slope * far; k *= 1.0 - far;       // what the rings no longer bend, they still blur
    normal = normalize(mix(normal, normalize((viewMatrix * vec4(nw, 0.0)).xyz), k));
  }` + (kind === "std" ? `
  // wet ground is glossy, and the grain of its normal map turned every glint into a lone bright pixel: where the normal
  // turns within a pixel, the gloss widens to cover the turn instead (Tokuyoshi and Kaplanyan 2019)
  if (shWetAmt > 0.01) {
    vec3 ndx = dFdx(normal), ndy = dFdy(normal);
    float turn = min(dot(ndx, ndx) + dot(ndy, ndy), 0.18) + shLost;
    roughnessFactor = sqrt(sqrt(pow(roughnessFactor, 4.0) + turn * shWetAmt));
  }` : ""));
      }
      shader.fragmentShader = fs;
    };
    mat.customProgramCacheKey = function () { return (prevKey ? prevKey.call(this) : "") + "|shigoto-wet3"; };
    mat.needsUpdate = true;
    return true;
  }

  // Adopt every eligible material under an object (a streamed cell, or the whole scene).
  adoptTree(root, budget) {
    let n = 0;
    root.traverse(o => {
      if (budget && n >= budget) return;
      if (!o.isMesh || !o.material) return;
      if (o.userData && o.userData.shDry) return;
      const m = o.material;
      if (Array.isArray(m)) m.forEach(x => { if (this.adopt(x)) n++; });
      else if (this.adopt(m)) n++;
    });
    return n;
  }

  // Keep adopting materials the host adds later (the game builds things as you travel). A few hundred per scan.
  autoAdopt(root, every) { this._auto = root; this._every = every || 2; }

  update(dt) {
    this.uniforms.shTime.value += dt;
    if (this._auto) {
      this._scanAt -= dt;
      if (this._scanAt <= 0) { this._scanAt = this._every; this.adoptTree(this._auto, 400); }
    }
  }
}
Surfaces._noop = function () {};
Surfaces._emptyOcc = function (T) {
  const t = new T.DataTexture(new Float32Array([-1000, 0, 0, 1]), 1, 1, T.RGBAFormat, T.FloatType);
  t.minFilter = t.magFilter = T.NearestFilter;
  t.needsUpdate = true;
  return t;
};
