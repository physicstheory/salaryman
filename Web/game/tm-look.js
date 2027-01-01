// The Take Manhattan look, on the Salary Man (Shigoto) engine.
//
// Take Manhattan (Duncan's New York game) gets its picture from four things, and this file brings each of them to Tōkonto
// without touching how the city is built:
//   1. light: its time-of-day table. A deep blue sky, a warm sun that turns gold through the afternoon, a sky light tinted by
//      the sky itself (cool on top, warm bounce from the ground), and more contrast between sun and shade.
//   2. air: aerial haze in the horizon's colour, so towers a kilometre away go soft and warm instead of staying sharp and grey.
//   3. surfaces: its photo-scanned CC0 textures (Poly Haven / ambientCG): granite footway slabs on the pavements and a
//      plaster scan in place of the code-made concrete, each with its own normal map.
//   4. finish: its camera pass after the tone map. A gentle film S-curve, a touch more saturation, cool shadows and warm
//      highlights, a darker frame edge and fine moving grain.
// Off switch: ?look=classic (remembered), back on with ?look=tm. Console: KONTO_TM.set(false|true), KONTO_TM.state.
// Loads after konto.html's own script and wraps applySky, applyTier and fxBuild by name, like the other hooks wrap tick.

(function () {
  "use strict";
  if (typeof THREE === "undefined") return;
  const TM = window.KONTO_TM = { on: true, state: { sky: false, haze: false, pass: false, pave: false, plaster: false } };
  try {
    const q = new URLSearchParams(location.search).get("look");
    if (q === "classic") localStorage.setItem("konto.look", "classic");
    if (q === "tm") localStorage.removeItem("konto.look");
    TM.on = localStorage.getItem("konto.look") !== "classic";
  } catch (e) { /* private mode: on */ }

  const lin = hex => new THREE.Color(hex).convertSRGBToLinear();
  const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;
  const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };

  // ---------------------------------------------------------------- 1. light
  // Take Manhattan keys its table by the hour; Salary Man's sky is keyed by the sun's height (h: -1 midnight, +1 noon).
  // These are its sky top, horizon and sun colours re-keyed to the sun's height (sRGB, as authored there).
  const KEYS = [
    { at: -1.00, top: 0x050a18, hor: 0x1a2238, sun: 0x8fa8d8 },
    { at: -0.16, top: 0x26305e, hor: 0x9c6a80, sun: 0xc890a8 },
    { at:  0.02, top: 0x44609c, hor: 0xf79a62, sun: 0xff9f58 },
    { at:  0.14, top: 0x3a72b4, hor: 0xf4cf9c, sun: 0xffd49a },
    { at:  0.30, top: 0x3f7fc0, hor: 0xf2cfa4, sun: 0xffdcae },
    { at:  0.60, top: 0x2f74c2, hor: 0xccdce4, sun: 0xfff0d4 },
    { at:  1.00, top: 0x2f78c8, hor: 0xc4dcea, sun: 0xfff4e0 }
  ].map(k => ({ at: k.at, top: lin(k.top), hor: lin(k.hor), sun: lin(k.sun) }));
  const cTop = new THREE.Color(), cHor = new THREE.Color(), cSun = new THREE.Color(), c0 = new THREE.Color(), c1 = new THREE.Color();
  function keyAt(h) {
    let i = 0;
    while (i < KEYS.length - 2 && h > KEYS[i + 1].at) i++;
    const a = KEYS[i], b = KEYS[i + 1], t = clamp01((h - a.at) / (b.at - a.at)), e = t * t * (3 - 2 * t);
    cTop.copy(a.top).lerp(b.top, e); cHor.copy(a.hor).lerp(b.hor, e); cSun.copy(a.sun).lerp(b.sun, e);
  }
  // The sky dome keeps its own clouds, sun disc and stars; only its two colours move towards Take Manhattan's. Night is left
  // alone: Tōkonto's night sky and lit windows were tuned on their own.
  const SKY_MIX = 0.72;
  function tmSky(h) {
    keyAt(h);
    const day = smooth(-0.2, 0.05, h);
    if (typeof skyDome !== "undefined" && skyDome && skyDome.material && skyDome.material.uniforms) {
      const u = skyDome.material.uniforms, k = SKY_MIX * day;
      if (u.zenith) u.zenith.value.lerp(cTop, k);
      if (u.horizon) u.horizon.value.lerp(cHor, k);
    }
    if (typeof scene !== "undefined" && scene && scene.fog && scene.fog.color) scene.fog.color.lerp(cHor, SKY_MIX * day);
    if (typeof sunLight !== "undefined" && sunLight) {
      // the sun's colour is Take Manhattan's, and a little more of it: the shade side stays where it was, so the contrast grows
      sunLight.color.lerp(cSun, 0.85 * day);
      sunLight.intensity *= 1 + 0.16 * day;
    }
    if (typeof hemiLight !== "undefined" && hemiLight) {
      // sky light: the sky's colour (top towards horizon), half washed to grey; ground bounce: the horizon's warmth, dark
      c0.copy(cTop).lerp(cHor, 0.35);
      const l = c0.r * 0.3 + c0.g * 0.6 + c0.b * 0.1;
      c1.setRGB(l, l, l);
      c0.lerp(c1, 0.55).multiplyScalar(1 / Math.max(0.05, Math.max(c0.r, c0.g, c0.b)));
      hemiLight.color.lerp(c0, 0.8 * day);
      c1.copy(cHor).multiplyScalar(0.55);
      hemiLight.groundColor.lerp(c1, 0.7 * day);
    }
    if (typeof renderer !== "undefined" && renderer) {
      // golden hour carries a little more exposure in Take Manhattan (1.22 against Salary Man's 1.04); noon stays put
      const gold = smooth(0.0, 0.08, h) * (1 - smooth(0.25, 0.55, h));
      renderer.toneMappingExposure *= 1 + 0.12 * gold;
    }
    TM.state.sky = true;
  }
  if (typeof window.applySky === "function") {
    const inner = window.applySky;
    window.applySky = function (h, dirX, dirZ) {
      const r = inner.apply(this, arguments);
      if (TM.on) { try { tmSky(h); } catch (e) { if (!tmSky.warned) { tmSky.warned = true; console.warn("[TM look] sky:", e); } } }
      return r;
    };
  }

  // ---------------------------------------------------------------- 2. air
  // Salary Man's fog starts at 45% of the tier's draw distance; Take Manhattan's haze (exp2, 0.0008 on medium) has a tower
  // 1 km off half gone. The fog here starts a third as far out and ends at 60% of the old distance, which reads the same way
  // without hiding the mountains. The engine's weather still multiplies whatever is written here.
  function tmHaze() {
    if (typeof scene === "undefined" || !scene || !scene.fog || !("near" in scene.fog)) return;
    if (scene.fog.userData && scene.fog.userData.tmNear === scene.fog.near) return;   // already taken
    scene.fog.near *= 0.34;
    scene.fog.far *= 0.6;
    scene.fog.userData = { tmNear: scene.fog.near };
    TM.state.haze = true;
  }
  if (typeof window.applyTier === "function") {
    const inner = window.applyTier;
    window.applyTier = function () {
      const r = inner.apply(this, arguments);
      if (TM.on) { try { tmHaze(); } catch (e) { console.warn("[TM look] haze:", e); } }
      return r;
    };
  }

  // ---------------------------------------------------------------- 4. finish
  // Take Manhattan's out pass, from after its tone map: the picture arrives here tone mapped and in sRGB (KontoGradePass),
  // goes back to linear, gets the curve, saturation and split tone, and leaves as sRGB with the vignette and the grain.
  const FINISH_FRAG = `
precision highp float;
varying vec2 vUv;
uniform sampler2D tDiffuse;
uniform float uTime, uAmt, uVig, uGrain;
vec3 toLin(vec3 c) { return mix(pow((c + 0.055) / 1.055, vec3(2.4)), c / 12.92, vec3(lessThanEqual(c, vec3(0.04045)))); }
vec3 toSRGB(vec3 c) { return mix(pow(c, vec3(0.41666)) * 1.055 - vec3(0.055), c * 12.92, vec3(lessThanEqual(c, vec3(0.0031308)))); }
void main() {
  vec4 src = texture2D(tDiffuse, vUv);
  vec3 g = toLin(clamp(src.rgb, 0.0, 1.0));
  vec2 q = vUv - 0.5;
  g *= 1.0 - dot(q, q) * uVig;
  float l = dot(g, vec3(0.3, 0.6, 0.1));
  g = mix(g, g * g * (3.0 - 2.0 * g), 0.2 * uAmt);
  g = mix(vec3(l), g, mix(1.0, 1.07, uAmt));
  g += mix(vec3(-0.004, 0.0, 0.01), vec3(0.012, 0.004, -0.01), smoothstep(0.0, 0.6, l)) * uAmt;
  vec3 o = toSRGB(clamp(g, 0.0, 1.0));
  float n = fract(sin(dot(gl_FragCoord.xy + fract(uTime) * 61.0, vec2(12.9898, 78.233))) * 43758.5453);
  o += (n - 0.5) * uGrain;
  gl_FragColor = vec4(o, src.a);
}`;
  const finish = { pass: null, t: 0 };
  function makeFinish() {
    if (typeof THREE.ShaderPass !== "function") return null;
    const p = new THREE.ShaderPass({
      uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uAmt: { value: 1 }, uVig: { value: 0.42 }, uGrain: { value: 0.014 } },
      vertexShader: "varying vec2 vUv;\nvoid main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: FINISH_FRAG
    });
    p.material.toneMapped = false;
    return p;
  }
  if (typeof window.fxBuild === "function") {
    const inner = window.fxBuild;
    window.fxBuild = function () {
      const r = inner.apply(this, arguments);
      try {
        if (typeof fx !== "undefined" && fx.composer && fx.p && fx.p.smaa) {
          const p = finish.pass = makeFinish();
          if (p) {
            const at = fx.composer.passes.indexOf(fx.p.smaa);
            fx.composer.insertPass(p, at < 0 ? fx.composer.passes.length : at);
            p.enabled = TM.on;
            fx.p.tm = p;
            TM.state.pass = true;
          }
        }
      } catch (e) { console.warn("[TM look] finishing pass:", e); }
      return r;
    };
  }
  if (typeof window.present === "function") {
    const inner = window.present;
    window.present = function () {
      const p = finish.pass;
      if (p) {
        p.enabled = TM.on;
        finish.t += 0.016;
        p.uniforms.uTime.value = finish.t;
        // a darker frame edge is a camera's; first person at the desk or in a cutscene keeps a little less of it
        p.uniforms.uVig.value = (typeof cut === "object" && cut && cut.active) ? 0.3 : 0.42;
      }
      return inner.apply(this, arguments);
    };
  }

  // ---------------------------------------------------------------- 3. surfaces
  const IMG = {};
  function image(name) {
    if (IMG[name]) return IMG[name];
    return (IMG[name] = new Promise(res => { const im = new Image(); im.decoding = "async"; im.onload = () => res(im); im.onerror = () => res(null); im.src = "art/tm/" + name + ".webp"; }));
  }
  function texFrom(im, srgb) {
    const t = new THREE.Texture(im);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
    if (srgb) t.encoding = THREE.sRGBEncoding;
    t.needsUpdate = true;
    return t;
  }
  // Footway: Salary Man's paving is one canvas that every footway shares (clones keep the same canvas), so the granite scan is
  // painted into it once and every clone is told to upload again. Standard materials on it also get the scan's normal map.
  let paveNormal = null, paveCanvas = null;
  async function tmPave() {
    if (typeof pavingTexture !== "function") return;
    const [col, nor] = await Promise.all([image("pave"), image("pave_n")]);
    if (!col) return;
    const base = pavingTexture(), c = base.image;
    if (!c || !c.getContext) return;
    // Take Manhattan's slab is 6 per scan; the canvas is 8 per 4.2 m, so the scan is drawn at 8/6 to keep the slab near 0.5 m
    const g = c.getContext("2d"), S = c.width;
    g.save(); g.filter = "brightness(1.06) sepia(0.08)";
    const k = S * 6 / 8;
    for (let y = 0; y < S; y += k) for (let x = 0; x < S; x += k) g.drawImage(col, x, y, k, k);
    g.restore();
    base.needsUpdate = true;
    paveCanvas = c;
    if (nor) {
      const nc = document.createElement("canvas"); nc.width = nc.height = S;
      const ng = nc.getContext("2d");
      for (let y = 0; y < S; y += k) for (let x = 0; x < S; x += k) ng.drawImage(nor, x, y, k, k);
      paveNormal = texFrom(nc, false);
    }
    TM.state.pave = true;
    sweep();
  }
  // Code-made concrete (pbrMat "concrete": walls, kerbs, plinths, station concrete): the plaster scan replaces the kit's albedo
  // detail and normal map. The kit keeps its own roughness map, triplanar projection and colour normalisation.
  async function tmPlaster() {
    if (typeof pbrKitTex !== "function") return;
    const [col, nor] = await Promise.all([image("plaster"), image("plaster_n")]);
    if (!col) return;
    const put = (key, im) => {
      const t = pbrKitTex("concrete", key);
      const apply = () => { if (t.image !== im) { t.image = im; t.needsUpdate = true; } };
      apply();
      // the kit's own jpg may land after the scan and put itself back; for the first minute the scan wins
      let n = 0; const iv = setInterval(() => { apply(); if (++n > 30) clearInterval(iv); }, 2000);
    };
    put("col", col);
    if (nor) put("nor", nor);
    TM.state.plaster = true;
  }
  // Clones of the paving texture uploaded before the scan arrived keep the old picture until told; one pass over the scene
  // finds them (and gives their Standard materials the normal map), and it is repeated a few times as the city streams in.
  const swept = new WeakSet();
  function sweep() {
    if (!paveCanvas || typeof scene === "undefined" || !scene) return;
    scene.traverse(o => {
      if (!o.isMesh) return;
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of ms) {
        if (!m || swept.has(m) || !m.map || m.map.image !== paveCanvas) continue;
        swept.add(m);
        m.map.needsUpdate = true;
        if (paveNormal && m.isMeshStandardMaterial && !m.normalMap) {
          m.normalMap = paveNormal; m.normalScale = new THREE.Vector2(0.8, 0.8); m.needsUpdate = true;
        }
      }
    });
  }
  function startSurfaces() {
    tmPlaster();
    tmPave();
    let n = 0;
    const later = () => {
      const run = () => { try { sweep(); } catch (e) { /* the scene was being rebuilt */ } };
      if (window.KONTO_PERF && typeof KONTO_PERF.idle === "function") KONTO_PERF.idle().then(run); else run();
      if (++n < 12) setTimeout(later, 15000);
    };
    setTimeout(later, 15000);
  }

  // ---------------------------------------------------------------- switch
  TM.set = function (on) {
    TM.on = !!on;
    try { if (TM.on) localStorage.removeItem("konto.look"); else localStorage.setItem("konto.look", "classic"); } catch (e) { /* private mode */ }
    // the tier puts the fog back (and the hook takes its share again if on); the sky is redone on its next tick
    try { if (typeof gfx !== "undefined" && typeof applyTier === "function") applyTier(gfx.tier, { quiet: true }); } catch (e) { /* not ready */ }
    return TM.on;
  };
  if (TM.on) {
    startSurfaces();
    // the tier was applied before this file loaded; take the haze's share now
    try { tmHaze(); } catch (e) { /* no scene yet: applyTier will do it */ }
  }
  console.log("[TM look] Take Manhattan look " + (TM.on ? "on" : "off (?look=tm turns it on)"));
})();
