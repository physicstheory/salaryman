// ---- The map in 3D: the full map and the minimap (2027-01-01) ------------------------------------------------------------------------------
// Duncan: "the minimap should be the same as GTA VI ... it can be changed to 2D but 3D ... the map shouldn't be as blocky and it should be
// colourful ... the logos for restaurants and stores should be bigger and clay like, and when you hover it will say the name of the store, what
// they sell and a short description ... landmarks will be 3D as well and are coloured when you visit them in the story".
//
// One small WebGL scene of its own, made from the same plan the city is built from: the ground with a smooth coast, the streets, every building
// with its real footprint and height as a soft clay block, trees, and a modelled clay landmark for each place worth knowing. The same scene is
// both maps: the canvas sits in the corner while you play and fills the page when the map is open. 2D is the same scene pressed flat.
// The icons, labels, route pin and your arrow are drawn over it on a 2D canvas, so they stay sharp.
//
// It has its own graphics context, so losing it never touches the game: the old flat map (drawMapView in konto.html) comes back instead.
// Off: ?map3d=0. Console: KMAP.report(). Words and icons: map3d-data.js. Landmark models: map3d-models.js. Styles: art/map3d.css.
(function () {
  "use strict";
  const DATA = window.KONTO_MAP_DATA, MODELS = window.KONTO_MAP_MODELS;
  if (typeof THREE !== "object" || !DATA || !MODELS || /[?&]map3d=0\b/.test(location.search)) return;
  const T = THREE, PI = Math.PI, clampN = (v, a, b) => v < a ? a : v > b ? b : v, mixN = (a, b, t) => a + (b - a) * t, D2R = PI / 180;
  const legacy = !!(window.GPU_GUARD && GPU_GUARD.legacy), lean = () => legacy || (typeof gfx === "object" && gfx && gfx.tier === "low");
  const K = window.KMAP = { version: "1.0.0", ready: false, dead: false, built: 0, errors: [], marks: [], icons: {}, seen: {}, filter: "all", flat: false };
  const fail = (w, e) => { if (K.errors.length < 20) K.errors.push(w + ": " + (e && e.stack || e)); if (K.errors.length < 4) console.warn("[Konto] map:", w, e); };
  // auto: flat from far out, and the city stands up as you zoom in. "3d" and "2d" hold it one way
  const MODES = { auto: "Auto", "3d": "3D", "2d": "2D" }; K.mode = "auto"; try { const m = localStorage.getItem("konto.mapmode"); if (MODES[m]) K.mode = m; } catch (e) { /* auto */ }
  const IN3D = 2600, OUT2D = 9500, rise = K.rise = a => { if (K.mode !== "auto") return K.mode === "2d" ? 0 : 1; const t = Math.min(1, Math.max(0, Math.log(OUT2D / a) / Math.log(OUT2D / IN3D))); return t * t * (3 - 2 * t); };
  const hash = (x, z) => { const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return s - Math.floor(s); };
  const soft = (x, z) => { const i = Math.floor(x), j = Math.floor(z); let a = x - i, b = z - j; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); return (hash(i, j) * (1 - a) + hash(i + 1, j) * a) * (1 - b) + (hash(i, j + 1) * (1 - a) + hash(i + 1, j + 1) * a) * b; };
  const rgb = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];

  // ================================================================ the shaders ===============================================================
  const U = {                                              // shared by everything on the map
    uFlat: { value: 1 }, uRise: { value: 1 }, uTall: { value: new T.Vector2(16, 0.5) }, uNight: { value: 0 }, uTime: { value: 0 }, uPx: { value: 1 }, uSun: { value: new T.Vector3(-0.52, 0.72, 0.42).normalize() }, uFade: { value: new T.Vector2(1e6, 2e6) }, uMid: { value: new T.Vector3() }, uDetail: { value: 1 }
  };
  const LIGHT = `
    uniform float uNight; uniform vec3 uSun; uniform vec3 uMid; uniform vec2 uFade;
    float h21(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
    float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1., 0.)), f.x), mix(h21(i + vec2(0., 1.)), h21(i + vec2(1., 1.)), f.x), f.y); }
    vec3 clayLit(vec3 c, vec3 n, vec3 v, float ao){
      float d = dot(n, uSun), w = smoothstep(-0.55, 0.95, d);
      vec3 shade = mix(vec3(0.60, 0.56, 0.80), vec3(1.06, 1.02, 0.96), w);
      float rim = pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 3.0);
      vec3 o = c * shade * ao + c * rim * 0.14 + vec3(1.0, 0.95, 0.88) * pow(clamp(dot(reflect(-uSun, n), v), 0.0, 1.0), 14.0) * 0.10;
      return mix(o, o * vec3(0.34, 0.34, 0.62) + vec3(0.03, 0.02, 0.09), uNight);
    }
    vec3 far(vec3 c, vec3 w){ float f = smoothstep(uFade.x, uFade.y, distance(w.xz, uMid.xz)); return mix(c, mix(vec3(0.80, 0.90, 0.99), vec3(0.13, 0.13, 0.33), uNight), f); }
  `;
  // brought nearer to the camera along its own line of sight: it covers what it lies on without moving on the screen
  const NEARER = `vec4 nearer(vec4 mv, float b){ float d = length(mv.xyz); mv.xyz *= max(0.05, 1.0 - b / d); return mv; }`;
  const mat = (o) => new T.ShaderMaterial(Object.assign({ extensions: { derivatives: true } }, o, { uniforms: Object.assign({}, U, o.uniforms || {}) }));
  function materials(field, fw, fh) {
    const M = {};
    M.ground = mat({
      uniforms: { uField: { value: field }, uWorld: { value: new T.Vector2(WORLD_X, WORLD_Z) }, uTex: { value: new T.Vector2(fw, fh) } },
      vertexShader: `uniform float uFlat; varying vec3 vW; varying vec3 vN; varying float vH; varying vec3 vV;
        void main(){ vec3 p = position; vH = p.y; p.y = max(p.y, 0.0) * uFlat; vW = p; vN = normalize(mix(vec3(0., 1., 0.), normal, uFlat)); vec4 mv = viewMatrix * vec4(p, 1.0); vV = cameraPosition - p; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: LIGHT + `uniform sampler2D uField; uniform vec2 uWorld; uniform float uTime, uDetail; varying vec3 vW; varying vec3 vN; varying float vH; varying vec3 vV;
        void main(){
          vec2 uv = vW.xz / uWorld; vec4 F = texture2D(uField, clamp(uv, 0.0005, 0.9995));
          float away = max(max(-uv.x, uv.x - 1.0), max(-uv.y, uv.y - 1.0)); if (away > 0.0) { F = vec4(0.0, 0.0, 1.0, 0.0); } float coast = (F.r - 0.5) * 10.0, aa = max(fwidth(coast), 0.02), land = smoothstep(-aa, aa, coast), deep = F.b, city = smoothstep(0.30, 0.62, F.g), wood = F.a;
          // the land: sand, meadow, woodland, rock, snow
          float h = vH, steep = 1.0 - clamp(vN.y, 0.0, 1.0);
          vec3 g = mix(vec3(0.99, 0.89, 0.67), vec3(0.68, 0.87, 0.52), smoothstep(1.4, 7.0, coast + h * 0.45));
          g = mix(g, vec3(0.45, 0.76, 0.50), smoothstep(0.25, 0.75, wood) * 0.85); g = mix(g, vec3(0.36, 0.66, 0.53), smoothstep(160.0, 420.0, h) * 0.8);
          g = mix(g, vec3(0.70, 0.62, 0.80), smoothstep(430.0, 820.0, h + steep * 260.0)); g = mix(g, vec3(0.97, 0.97, 1.0), smoothstep(880.0, 1120.0, h - steep * 240.0));
          g = mix(g, vec3(0.97, 0.88, 0.77), city); g *= 0.97 + 0.06 * vn(vW.xz * 0.021);
          vec3 lit = clayLit(g, normalize(vN), normalize(vV), 1.0);
          lit = mix(lit, mix(vec3(0.20, 0.19, 0.38), lit, 0.35), uNight * city);
          // the water: turquoise over the shallows, blue out at sea, foam that breathes along the shore
          float d = clamp(deep * 1.25, 0.0, 1.0); vec3 s = mix(vec3(0.34, 0.88, 0.82), vec3(0.09, 0.72, 0.80), smoothstep(0.0, 0.16, d)); s = mix(s, vec3(0.15, 0.55, 0.96), smoothstep(0.10, 0.55, d)); s = mix(s, vec3(0.18, 0.42, 0.98), smoothstep(0.5, 1.0, d));
          float w1 = vn(vW.xz * 0.010 + uTime * 0.05), w2 = vn(vW.xz * 0.023 - uTime * 0.07); s += (smoothstep(0.52, 0.56, w1 * 0.6 + w2 * 0.4) - smoothstep(0.56, 0.62, w1 * 0.6 + w2 * 0.4)) * 0.045 * uDetail;
          float foam = smoothstep(-2.3 - 0.5 * sin(uTime * 0.7 + w1 * 9.0), -0.2, coast) * (1.0 - smoothstep(0.0, 0.10, deep)); s = mix(s, vec3(0.93, 1.0, 0.98), foam * 0.75);
          s = mix(s, s * vec3(0.20, 0.27, 0.52) + vec3(0.02, 0.02, 0.07), uNight);
          gl_FragColor = vec4(far(mix(s, lit, land), vW), 1.0);
        }`
    });
    // streets, plots, railways, the route: flat shapes laid on the ground, in the order they are drawn. A line keeps a least width on the screen.
    const LAID = `attribute vec2 side; attribute vec2 wide; attribute vec4 tint; uniform float uFlat, uPx; uniform float uBias; varying vec4 vC; varying vec3 vW; varying vec2 vS; ${NEARER}
        void main(){ vec3 p = position; p.y *= uFlat; float d = -(viewMatrix * vec4(p, 1.0)).z; float w = max(wide.x, wide.y * d * uPx); p.xz += side * w; vC = tint; vW = p; vS = vec2(length(side) > 0.0 ? sign(uv.x) : 0.0, uv.y); gl_Position = projectionMatrix * nearer(viewMatrix * vec4(p, 1.0), uBias); }`;
    M.laid = mat({ uniforms: { uBias: { value: 14 } }, depthWrite: false, side: T.DoubleSide, vertexShader: LAID, fragmentShader: LIGHT + `varying vec4 vC; varying vec3 vW; varying vec2 vS;
        void main(){ vec3 c = vC.rgb; float n = 0.975 + 0.05 * vn(vW.xz * 0.05); vec3 night = mix(c * vec3(0.33, 0.33, 0.60) + vec3(0.03, 0.02, 0.09), c * 0.92, step(0.9, vC.a)); gl_FragColor = vec4(far(mix(c * n, night, uNight), vW), 1.0); }` });
    M.route = mat({ uniforms: { uBias: { value: 30 }, uCol: { value: new T.Color(1, 0.29, 0.50) }, uSoft: { value: 1 } }, depthWrite: false, transparent: true, side: T.DoubleSide, vertexShader: LAID, fragmentShader: `uniform vec3 uCol; uniform float uTime, uSoft; varying vec4 vC; varying vec3 vW; varying vec2 vS;
        void main(){ float a = abs(vS.x), e = fwidth(vS.x); vec3 c = mix(uCol, vec3(1.0, 0.97, 0.94), smoothstep(0.66 - e, 0.66 + e, a)); float p = fract(vS.y * 0.02 - uTime * 0.55); c = mix(c, mix(uCol, vec3(1.0), 0.55), (1.0 - smoothstep(0.0, 0.5, p)) * step(a, 0.62)); gl_FragColor = vec4(c, uSoft); }` });
    // buildings and trees: clay blocks, their windows drawn in when you are close
    const BV = `attribute vec4 tint; attribute float base; uniform float uFlat, uRise; uniform vec2 uTall; uniform float uBias; varying vec3 vC; varying float vK; varying vec3 vW; varying vec3 vN; varying vec3 vV; varying float vUp; ${NEARER}`;
    M.block = mat({
      uniforms: { uBias: { value: 5 } },
      vertexShader: BV + `void main(){ vec3 p = position; vUp = p.y - base; p.y = base * uFlat + (min(vUp, uTall.x) + max(vUp - uTall.x, 0.0) * uTall.y) * uRise; vC = tint.rgb; vK = floor(tint.a * 255.0 + 0.5); vW = vec3(p.x, position.y, p.z); vN = normal; vV = cameraPosition - p; gl_Position = projectionMatrix * nearer(viewMatrix * vec4(p, 1.0), uBias); }`,
      fragmentShader: LIGHT + `uniform float uDetail; varying vec3 vC; varying float vK; varying vec3 vW; varying vec3 vN; varying vec3 vV; varying float vUp;
        void main(){
          vec3 n = normalize(vN), c = vC; float ao = mix(0.74, 1.0, smoothstep(-1.0, 9.0, vUp)), glow = 0.0;
          if (vK > 0.5 && vK < 4.5 && abs(n.y) < 0.4) {
            vec2 t = normalize(vec2(-n.z, n.x)); float u = dot(vW.xz, t), v = vUp; vec2 cell = vK < 1.5 ? vec2(3.4, 4.0) : vK < 2.5 ? vec2(4.2, 3.1) : vK < 3.5 ? vec2(4.6, 3.8) : vec2(3.2, 3.0);
            vec2 q = vec2(u, v) / cell, f = fract(q), e = fwidth(q) + 0.02, half2 = vK < 1.5 ? vec2(0.42, 0.28) : vec2(0.27, 0.27);
            float win = smoothstep(half2.x + e.x, half2.x - e.x, abs(f.x - 0.5)) * smoothstep(half2.y + e.y, half2.y - e.y, abs(f.y - 0.5)); win *= step(1.2, v) * clamp(1.5 - max(e.x, e.y) * 2.2, 0.0, 1.0) * uDetail;
            float on = step(0.52, h21(floor(q) + floor(t * 7.0))); c = mix(c, c.r < 0.25 ? vec3(0.62, 0.80, 1.0) : c * 0.72 + vec3(0.06, 0.10, 0.20), win * (c.r < 0.25 ? 0.62 : 0.8)); glow = win * on;
          }
          vec3 o = clayLit(c * (0.97 + 0.06 * vn(vW.xz * 0.11 + vW.y * 0.09)), n, normalize(vV), ao); o = mix(o, vec3(1.0, 0.80, 0.46), glow * uNight * 0.85);
          gl_FragColor = vec4(far(o, vW), 1.0);
        }`
    });
    const stencil = { stencilWrite: true, stencilFunc: T.EqualStencilFunc, stencilRef: 0, stencilZPass: T.IncrementStencilOp };
    M.blockShadow = mat(Object.assign({ uniforms: { uBias: { value: 9 } }, transparent: true, depthWrite: false, side: T.DoubleSide, vertexShader: BV + `uniform vec3 uSun; void main(){ vec3 p = position; float h = max(0.0, p.y - base); h = (min(h, uTall.x) + max(h - uTall.x, 0.0) * uTall.y) * uRise; p.y = base * uFlat; p.xz -= uSun.xz / uSun.y * h; gl_Position = projectionMatrix * nearer(viewMatrix * vec4(p, 1.0), uBias); }`, fragmentShader: `uniform float uNight; void main(){ gl_FragColor = vec4(0.27, 0.17, 0.46, mix(0.24, 0.34, uNight)); }` }, stencil));
    // a landmark: plain clay until it has been visited, then its colours run up it from the ground and the fine parts come out
    const MV = `attribute vec4 tint; attribute float spin; uniform float uBias; varying vec3 vC; varying float vD; varying vec3 vP; varying vec3 vN; varying vec3 vW; varying vec3 vV; ${NEARER}`;
    M.mark = (col) => mat({
      uniforms: { uBias: { value: 6 }, uPaint: { value: 0 }, uTall: { value: 10 }, uGlow: { value: 0 }, uPlain: { value: new T.Color(0.70, 0.86, 0.98) } }, side: T.DoubleSide,
      vertexShader: MV + `void main(){ vC = tint.rgb; vD = tint.a; vP = position; vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vV = cameraPosition - w.xyz; gl_Position = projectionMatrix * nearer(viewMatrix * w, uBias); }`,
      fragmentShader: LIGHT + `uniform float uPaint, uTall, uGlow; uniform vec3 uPlain; varying vec3 vC; varying float vD; varying vec3 vP; varying vec3 vN; varying vec3 vW; varying vec3 vV;
        void main(){
          float line = uPaint * (uTall * 1.25 + 6.0) - 3.0 - (vn(vP.xz * 0.35 + vP.y * 0.1) - 0.5) * uTall * 0.16, on = smoothstep(-0.4, 0.4, line - vP.y); if (vD > 0.5 && on < 0.5) discard;
          vec3 n = normalize(vN), v = normalize(vV); if (dot(n, v) < 0.0) n = -n; float ao = mix(0.78, 1.0, smoothstep(-1.0, uTall * 0.16 + 2.0, vP.y));
          vec3 plain = uPlain * (0.95 + 0.09 * vn(vP.xz * 0.8 + vP.y * 0.7)), c = mix(plain, vC, on); float edge = on * (1.0 - smoothstep(0.0, uTall * 0.07 + 0.6, line - vP.y)) * step(uPaint, 0.999);
          vec3 o = clayLit(c, n, v, ao); o = mix(o, c * 0.86, uNight * on * 0.62); o += vec3(1.0, 0.72, 0.40) * edge * 0.55 + c * uGlow * 0.16; gl_FragColor = vec4(far(o, vW), 1.0);
        }`
    });
    M.markShadow = mat(Object.assign({ uniforms: { uBias: { value: 8 }, uFoot: { value: 0 } }, transparent: true, depthWrite: false, side: T.DoubleSide, vertexShader: `uniform vec3 uSun; uniform float uBias, uFoot; ${NEARER} void main(){ vec4 w = modelMatrix * vec4(position, 1.0); float h = max(0.0, w.y - uFoot); w.y = uFoot; w.xz -= uSun.xz / uSun.y * h; gl_Position = projectionMatrix * nearer(viewMatrix * w, uBias); }`, fragmentShader: `uniform float uNight; void main(){ gl_FragColor = vec4(0.27, 0.17, 0.46, mix(0.24, 0.34, uNight)); }` }, stencil));
    return M;
  }

  // ================================================================ the ground ================================================================
  // heights with the holiday islands put in, which are not part of the island's own height map
  const G = { h: null, nx: 0, nz: 0, cell: 1 };
  const H = K.ground = (x, z) => {
    const fx = clampN(x / G.cell, 0, G.nx - 1.001), fz = clampN(z / G.cell, 0, G.nz - 1.001), i = Math.floor(fx), j = Math.floor(fz), a = fx - i, b = fz - j, q = j * G.nx + i, h = G.h;
    return h ? Math.max(0, (h[q] * (1 - a) + h[q + 1] * a) * (1 - b) + (h[q + G.nx] * (1 - a) + h[q + G.nx + 1] * a) * b) : 0;
  };
  function* makeGround(w) {
    const nx = G.nx = GRID_X, nz = G.nz = GRID_Z, cell = G.cell = WORLD_X / (GRID_X - 1), h = G.h = new Float32Array(nx * nz), dry = new Float32Array(nx * nz), town = new Float32Array(nx * nz), wood = new Float32Array(nx * nz);
    const sites = DEST.sites || [];
    for (let j = 0; j < nz; j++) {
      for (let i = 0; i < nx; i++) {
        const x = i * cell, z = j * cell, k = j * nx + i; let y = w.height[w.idx(i, j)], r = w.sampleRiver(x, z);
        for (const s of sites) if (Math.abs(x - s.cx) < s.hx && Math.abs(z - s.cz) < s.hz) { const q = s.h(x - s.cx, z - s.cz); const e = Math.pow(Math.abs(x - s.cx) / s.hx, 4) + Math.pow(Math.abs(z - s.cz) / s.hz, 4) + (soft(x / 90, z / 90) - 0.5) * 0.24, v = mixN(q, Math.min(y, -9), clampN((e - 0.62) / 0.34, 0, 1)); if (v > y) { y = v; r = 0; } }
        const rim = Math.min(x, z, WORLD_X - x, WORLD_Z - z) - 60 - soft(x / 210, z / 210) * 260; if (rim < 90) y = Math.min(y, mixN(-34, Math.max(y, 0), clampN((rim + 110) / 200, 0, 1)));      // the country ends in a shore, not a cut
        h[k] = y; dry[k] = Math.min(clampN(y - 0.15, -5, 5), r > 0.02 ? clampN((0.45 - r) * 14, -5, 5) : 5);
        for (const c of w.cities) { const b = c.bounds; if (x > b.x0 - 240 && x < b.x1 + 240 && z > b.z0 - 240 && z < b.z1 + 240) town[k] = Math.max(town[k], clampN((c.footprint(x, z) - 0.06) / 0.26, 0, 1)); }
        wood[k] = soft(i / 13, j / 13) * 0.6 + soft(i / 5 + 7, j / 5) * 0.4;
      }
      if (j % 24 === 23) yield;
    }
    // drawn up to a finer grid through a smoothing curve, which is what makes the coast a line and not a staircase
    const k = lean() ? 2 : 3, W = nx * k, HH = nz * k, px = new Uint8Array(W * HH * 4), wt = []; for (let s = 0; s < k; s++) { const t = (s + 0.5) / k; wt.push([(1 - t) ** 3 / 6, (3 * t ** 3 - 6 * t * t + 4) / 6, (-3 * t ** 3 + 3 * t * t + 3 * t + 1) / 6, t ** 3 / 6]); }
    const sea = new Float32Array(nx * nz); for (let q = 0; q < sea.length; q++) sea[q] = clampN(-h[q] / 46, 0, 1);
    for (const [src, ch, f] of [[dry, 0, v => 127.5 + v * 25.5], [town, 1, v => v * 255], [sea, 2, v => v * 255], [wood, 3, v => v * 255]]) {
      const mid = new Float32Array(W * nz);
      for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const o = j * nx, a = src[o + Math.max(0, i - 1)], b = src[o + i], c = src[o + Math.min(nx - 1, i + 1)], d = src[o + Math.min(nx - 1, i + 2)]; for (let s = 0; s < k; s++) { const q = wt[s]; mid[j * W + i * k + s] = a * q[0] + b * q[1] + c * q[2] + d * q[3]; } }
      yield;
      for (let j = 0; j < nz; j++) { const a = Math.max(0, j - 1) * W, b = j * W, c = Math.min(nz - 1, j + 1) * W, d = Math.min(nz - 1, j + 2) * W; for (let s = 0; s < k; s++) { const q = wt[s], o = (j * k + s) * W; for (let i = 0; i < W; i++) px[(o + i) * 4 + ch] = clampN(f(mid[a + i] * q[0] + mid[b + i] * q[1] + mid[c + i] * q[2] + mid[d + i] * q[3]), 0, 255); } if (j % 90 === 89) yield; }
    }
    const tex = new T.DataTexture(px, W, HH, T.RGBAFormat); tex.magFilter = T.LinearFilter; tex.minFilter = K.r.capabilities.isWebGL2 ? T.LinearMipmapLinearFilter : T.LinearFilter; tex.generateMipmaps = K.r.capabilities.isWebGL2; tex.anisotropy = lean() ? 1 : 4; tex.needsUpdate = true;
    K.mat = materials(tex, W, HH); yield;
    // tiles of the height map, each with a full and a half set of triangles
    const S = 40, full = [], half = [], sz = S + 1; for (const [step, out] of [[1, full], [2, half]]) for (let j = 0; j < S; j += step) for (let i = 0; i < S; i += step) { const a = j * sz + i, b = a + step, c = a + step * sz, d = c + step; out.push(a, c, b, b, c, d); }
    const fi = new T.BufferAttribute(new Uint16Array(full), 1), hi = new T.BufferAttribute(new Uint16Array(half), 1); K.tiles = []; K.tileIdx = [fi, hi];
    for (let tj = 0; tj * S < nz - 1; tj++) for (let ti = 0; ti * S < nx - 1; ti++) {
      const p = new Float32Array(sz * sz * 3), n = new Int8Array(sz * sz * 4);
      for (let j = 0; j <= S; j++) for (let i = 0; i <= S; i++) { const gi = Math.min(nx - 1, ti * S + i), gj = Math.min(nz - 1, tj * S + j), q = gj * nx + gi, o = j * sz + i, e = (a, b) => Math.max(0, h[clampN(gj + b, 0, nz - 1) * nx + clampN(gi + a, 0, nx - 1)]); p[o * 3] = gi * cell; p[o * 3 + 1] = h[q]; p[o * 3 + 2] = gj * cell; const dx = (e(-1, 0) - e(1, 0)) / (2 * cell), dz = (e(0, -1) - e(0, 1)) / (2 * cell), l = Math.hypot(dx, 1, dz); n[o * 4] = dx / l * 127; n[o * 4 + 1] = 127 / l; n[o * 4 + 2] = dz / l * 127; }
      const g = new T.BufferGeometry(); g.setAttribute("position", new T.BufferAttribute(p, 3)); g.setAttribute("normal", new T.BufferAttribute(n, 4, true)); g.setIndex(fi); g.computeBoundingSphere(); const m = new T.Mesh(g, K.mat.ground); m.renderOrder = 0; m.matrixAutoUpdate = false; K.scene.add(m); K.tiles.push(m);
    }
    // the open sea beyond the edge of the world
    const o = 60000, g = new T.PlaneGeometry(WORLD_X + o * 2, WORLD_Z + o * 2); g.rotateX(-PI / 2); g.translate(WORLD_X / 2, -30, WORLD_Z / 2); const far = new T.Mesh(g, K.mat.ground); far.renderOrder = -1; K.scene.add(far);
  }

  // ================================================================ laid on the ground ========================================================
  class Laid {
    constructor(order) { this.p = []; this.s = []; this.w = []; this.c = []; this.t = []; this.i = []; this.order = order; }
    v(x, y, z, sx, sz, w, px, c, u, v) { this.p.push(x, y, z); this.s.push(sx, sz); this.w.push(w, px); this.c.push(c[0], c[1], c[2], c[3] || 0); this.t.push(u || 0, v || 0); return this.p.length / 3 - 1; }
    line(pts, hw, px, c, loop) {                            // pts: [x, y, z]; a join in the middle of each corner, a little past the ends
      const n = pts.length; if (n < 2) return this; let a0 = -1, run = 0;
      for (let k = 0; k < (loop ? n + 1 : n); k++) {
        const q = pts[k % n], a = pts[loop ? (k - 1 + n) % n : Math.max(0, k - 1)], b = pts[loop ? (k + 1) % n : Math.min(n - 1, k + 1)]; let ax = q[0] - a[0], az = q[2] - a[2], bx = b[0] - q[0], bz = b[2] - q[2]; const la = Math.hypot(ax, az), lb = Math.hypot(bx, bz); if (la < 1e-4) { ax = bx; az = bz; } if (lb < 1e-4) { bx = ax; bz = az; }
        const na = Math.hypot(ax, az) || 1, nb = Math.hypot(bx, bz) || 1; let tx = ax / na + bx / nb, tz = az / na + bz / nb; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l; const m = Math.min(1.7, 1 / Math.max(0.3, tx * ax / na + tz * az / na)); run += k ? la : 0;
        const e = loop ? 0 : k === 0 ? -1 : k === n - 1 ? 1 : 0, sx = -tz * m, sz = tx * m, A = this.v(q[0], q[1], q[2], sx + tx * e, sz + tz * e, hw, px, c, 1, run); this.v(q[0], q[1], q[2], -sx + tx * e, -sz + tz * e, hw, px, c, -1, run); if (k) this.i.push(a0, a0 + 1, A, A, a0 + 1, A + 1); a0 = A;
      }
      return this;
    }
    pad(x, z, w, d, r, yaw, c, lift) {                      // a slab with round corners
      const cs = Math.cos(yaw), sn = Math.sin(yaw), hw = w / 2, hd = d / 2; r = Math.min(r, hw, hd); const ring = [], y = H(x, z) + (lift || 0);
      for (const [sx, sz, a0] of [[1, 1, 0], [-1, 1, PI / 2], [-1, -1, PI], [1, -1, PI * 1.5]]) for (let k = 0; k <= 3; k++) { const a = a0 + PI / 6 * k, lx = sx * (hw - r) + Math.cos(a) * r, lz = sz * (hd - r) + Math.sin(a) * r, X = x + lx * cs + lz * sn, Z = z - lx * sn + lz * cs; ring.push(this.v(X, H(X, Z) + (lift || 0), Z, 0, 0, 0, 0, c)); }
      const m = this.v(x, y, z, 0, 0, 0, 0, c); for (let k = 0; k < ring.length; k++) this.i.push(m, ring[k], ring[(k + 1) % ring.length]); return this;
    }
    geometry() { const g = new T.BufferGeometry(), n = this.p.length / 3; g.setAttribute("position", new T.BufferAttribute(new Float32Array(this.p), 3)); g.setAttribute("side", new T.BufferAttribute(new Float32Array(this.s), 2)); g.setAttribute("wide", new T.BufferAttribute(new Float32Array(this.w), 2)); g.setAttribute("tint", new T.BufferAttribute(new Uint8Array(this.c), 4, true)); g.setAttribute("uv", new T.BufferAttribute(new Float32Array(this.t), 2)); g.setIndex(new T.BufferAttribute(n > 65535 ? new Uint32Array(this.i) : new Uint16Array(this.i), 1)); return g; }
    mesh(material) { const m = new T.Mesh(this.geometry(), material || K.mat.laid); m.frustumCulled = false; m.matrixAutoUpdate = false; m.renderOrder = this.order; K.scene.add(m); return m; }
  }
  const PAD = { office: "#e6e3f6", tower: "#dfe0fa", landmark: "#dfe0fa", parking: "#cfd3e6", park: "#9fdc8c", civic: "#fbeab8", shop: "#ffe6cf", midrise: "#fbe3d4", flats: "#fde3c6", houses: "#f6ebcf", campus: "#d9ecb4", wharf: "#cfe3ea", shed: "#dbe6dd", factory: "#e1dbe8", shrine: "#a5d68a", farm: "#dce27a" };
  const CROPS = ["#dce27a", "#b9d96a", "#f2d472", "#a9d47c"];
  function* makeStreets(w) {
    const lay = new Laid(2), col = {}; for (const k in PAD) col[k] = rgb(PAD[k]);
    const moat = w.cities[0] && w.cities[0].moat;
    for (const c of w.cities) for (const p of c.plots) { const yaw = p.yaw * D2R, q = p.kind === "farm" ? rgb(CROPS[Math.floor(hash(p.centre[0], p.centre[1]) * 4)]) : col[p.kind] || col.midrise; lay.pad(p.centre[0], p.centre[1], p.size[0], p.size[1], Math.min(p.size[0], p.size[1]) * 0.16, yaw, q); }
    yield;
    if (moat) {
      const yaw = moat.yaw * D2R, cs = Math.cos(yaw), sn = Math.sin(yaw), W = (x, z) => [moat.centre[0] + x * cs + z * sn, moat.groundY, moat.centre[1] - x * sn + z * cs], I = moat.inner, ring = [], r = 60; lay.pad(moat.centre[0], moat.centre[1], I * 2, I * 2, 50, yaw, rgb("#a4dc90"), 1);
      for (const [sx, sz, a0] of [[1, 1, 0], [-1, 1, PI / 2], [-1, -1, PI], [1, -1, PI * 1.5]]) for (let k = 0; k <= 5; k++) { const a = a0 + PI / 10 * k; ring.push(W(sx * (I - r) + Math.cos(a) * r, sz * (I - r) + Math.sin(a) * r)); }
      lay.line(ring, moat.width / 2, 2, rgb("#2fc4d6"), true); lay.pad(...[W(0, -I * 0.33)].map(q => [q[0], q[2]])[0], I * 1.42, I * 0.9, 24, yaw, rgb("#e8dcc0"), 6);
    }
    lay.mesh(); yield;
    // the streets, then the avenues over them, then the country roads and the railways
    const street = new Laid(3), edge = new Laid(4), ave = new Laid(5), rail = new Laid(6), rails2 = new Laid(6.5), white = rgb("#fffdf6"), lane = rgb("#fff6ea"), rim = rgb("#f0bd92"), road = rgb("#fffaf0");
    for (const c of w.cities) {
      for (const L of c.streetPlan || []) for (const r of L.runs) { const a = L.pt(r[0]), b = L.pt(r[1]), d = Math.hypot(a[0] - b[0], a[1] - b[1]), n = Math.max(1, Math.ceil(d / 34)), pts = []; for (let k = 0; k <= n; k++) { const x = mixN(a[0], b[0], k / n), z = mixN(a[1], b[1], k / n); pts.push([x, H(x, z), z]); } street.line(pts, L.hw, L.hw < 2.6 ? 0.2 : 0.35, L.hw < 2.6 ? lane : white); }
      yield;
      for (const r of c.roads) { if (r.elevated || r.cls === "expressway" || r.cls === "ramp") continue; const pts = r.pts.map(q => [q[0], Math.max(q[1], H(q[0], q[2])), q[2]]), cls = r.cls === "arterial"; edge.line(pts, r.halfWidth + 1.8, cls ? 1.5 : 1.05, rim, r.loop); ave.line(pts, r.halfWidth, cls ? 1.0 : 0.65, road, r.loop); }
      // the railways, in the colours of their lines
      (c.rails || []).forEach((r, k) => { const hue = r.cls === "shinkansen" ? "#3f8cf0" : r.cls === "loop" ? "#35b46c" : ["#ff8a3a", "#e8557a", "#9a6bf0", "#2fb7c8", "#f0b429", "#e5503e"][k % 6], pts = r.pts.map(q => [q[0], Math.max(q[1], H(q[0], q[2])) + 1, q[2]]); rail.line(pts, 4.2, 1.15, rgb("#ffffff"), r.loop); rails2.line(pts, 2.6, 0.7, rgb(hue).concat(255), r.loop); });
    }
    if (w.links) w.links.forEach(l => { const r = l.road; if (!r || !r.pts || w.cities.some(c => c.roads.includes(r))) return; const pts = r.pts.map(q => [q[0], Math.max(q[1], H(q[0], q[2])), q[2]]); edge.line(pts, r.halfWidth + 1.8, 1.05, rim, r.loop); ave.line(pts, r.halfWidth, 0.65, road, r.loop); });
    const scr = w.cities[0] && w.cities[0].scramble; if (scr) ave.pad(scr.at[0], scr.at[1], 56, 56, 26, 0, road, 0.5);
    street.mesh(); edge.mesh(); ave.mesh(); rail.mesh(); rails2.mesh(); yield;
    // the expressway stands on its own legs: a deck with a thickness, and a shadow under it
    const decks = []; if (w.highway) decks.push({ pts: w.highway.pts, hw: w.highway.hw, loop: w.highway.loop }); w.cities.forEach(c => c.roads.forEach(r => { if (r.elevated || r.cls === "expressway" || r.cls === "ramp") if (!w.highway || r.pts !== w.highway.pts) decks.push({ pts: r.pts, hw: r.halfWidth, loop: r.loop }); }));
    const sh = new Laid(5.5), top = new Laid(21), low = new Laid(20), amber = rgb("#ffb03a").concat(255), under = rgb("#d9822b"), dim = rgb("#d5bfc4");
    for (const d of decks) { const st = d.pts.length > 800 ? 3 : 1, P = d.pts.filter((q, k) => k % st === 0 || k === d.pts.length - 1); sh.line(P.filter(q => q[1] > H(q[0], q[2]) + 2.5 || true).map(q => [q[0] - U.uSun.value.x * Math.max(0, q[1] - H(q[0], q[2])), H(q[0], q[2]), q[2] - U.uSun.value.z * Math.max(0, q[1] - H(q[0], q[2]))]), d.hw + 1, 0.9, dim, d.loop); low.line(P.map(q => [q[0], Math.max(q[1], H(q[0], q[2])) - 0.4, q[2]]), d.hw + 2.2, 1.9, under, d.loop); top.line(P.map(q => [q[0], Math.max(q[1], H(q[0], q[2])) + 1.2, q[2]]), d.hw, 1.35, amber, d.loop); }
    const dm = K.mat.laid.clone(); dm.uniforms = Object.assign({}, U, { uBias: { value: 20 } }); sh.mesh(); low.mesh(dm); top.mesh(dm);
  }

  // ================================================================ the buildings =============================================================
  // Duncan's key: dark blue is a building you can walk into, light blue is one you cannot
  const SHUT = { wall: ["#a8d3f8", "#b9ddfb", "#9ccaf4", "#c6e4fc", "#b0d9f4"], home: ["#dceefc", "#cfe7fb", "#e4f2fd"], roof: ["#93c5f0", "#a5d1f5", "#84b9ea"] }, OPEN = { wall: ["#1f4fb4", "#2559c4", "#1a46a3"], roof: ["#163a8a"] };
  const ROOFED = { houses: 1, machiya: 1, coast: 1 }, KIND = { office: 1, glass: 1, flats: 2, civic: 2, shop: 3, houses: 4, machiya: 4, coast: 4 };
  // every door in the game that leads to a room, as the rectangle of its building
  function openDoors() {
    const out = []; for (const q of shops.list || []) if (!q.vend && !q.parent && q.door && q.at) out.push({ q, x: q.at[0], z: q.at[1], yaw: q.yaw || 0, hw: q.size ? q.size[0] / 2 : 5, hd: q.size ? q.size[1] / 2 : 5, door: q.door, n: 0 });
    return out;
  }
  const holds = (s, x, z, pad) => { const a = (s.yaw || 0) * D2R, dx = x - s.c[0], dz = z - s.c[1], c = Math.cos(a), n = Math.sin(a); return Math.abs(dx * c - dz * n) < s.size[0] / 2 + pad && Math.abs(dx * n + dz * c) < s.size[1] / 2 + pad; };
  const opens = (d, s) => { if (Math.abs(d.x - s.c[0]) > 120 || Math.abs(d.z - s.c[1]) > 120) return false; const c = Math.cos(d.yaw), n = Math.sin(d.yaw), dx = s.c[0] - d.x, dz = s.c[1] - d.z; if (Math.abs(dx * c - dz * n) < d.hw && Math.abs(dx * n + dz * c) < d.hd) return true; return holds(s, d.door[0] - n * 3, d.door[1] - c * 3, 0.5) || !d.hw && holds(s, d.door[0] - n * 7, d.door[1] - c * 7, 0.5); };      // (a flat knows only its door, and its building may stand back from it)
  const CH = 560;
  class Blocks {
    constructor() { this.p = []; this.n = []; this.c = []; this.b = []; this.i = []; }
    v(x, y, z, nx, ny, nz, c, k, b) { this.p.push(x, y, z); this.n.push(nx * 127, ny * 127, nz * 127, 0); this.c.push(c[0], c[1], c[2], k); this.b.push(b); return this.b.length - 1; }
    block(s, col, kind) {                                  // a box with its corners and its top edge rubbed round
      const a = s.yaw * D2R, cs = Math.cos(a), sn = Math.sin(a), hw = s.size[0] / 2, hd = s.size[1] / 2, r = Math.min(hw, hd, s.h) * 0.2, e = Math.min(r, 2.6), y0 = s.y, y1 = s.y + s.h, ring = [[hw, -hd + r, 1, -0.35], [hw, hd - r, 1, 0.35], [hw - r, hd, 0.35, 1], [-hw + r, hd, -0.35, 1], [-hw, hd - r, -1, 0.35], [-hw, -hd + r, -1, -0.35], [-hw + r, -hd, -0.35, -1], [hw - r, -hd, 0.35, -1]], at = this.b.length, x = s.c[0], z = s.c[1];
      for (const [y, ins, up] of [[y0 - 3, 0, 0], [y1 - e, 0, 0], [y1, e, 1]]) for (const q of ring) { const lx = q[0] * (1 - ins / hw), lz = q[1] * (1 - ins / hd), l = Math.hypot(q[2], q[3]), nx = q[2] / l * (1 - up), nz = q[3] / l * (1 - up); this.v(x + lx * cs + lz * sn, y, z - lx * sn + lz * cs, nx * cs + nz * sn, up, -nx * sn + nz * cs, col, kind, y0); }
      for (let r2 = 0; r2 < 2; r2++) for (let k = 0; k < 8; k++) { const p = at + r2 * 8 + k, q = at + r2 * 8 + (k + 1) % 8; this.i.push(p, p + 8, q, q, p + 8, q + 8); } for (let k = 1; k < 7; k++) this.i.push(at + 16, at + 17 + k, at + 16 + k);
    }
    house(s, wall, roof) {                                 // four walls and a tiled roof with deep eaves
      const a = s.yaw * D2R, cs = Math.cos(a), sn = Math.sin(a), turn = s.size[1] > s.size[0], hw = s.size[0] / 2, hd = s.size[1] / 2, rise = Math.min(Math.min(hw, hd) * 0.72, s.h * 0.5), y0 = s.y, ye = s.y + s.h - rise * 0.75, W = (lx, y, lz, nx, ny, nz, c, k) => this.v(s.c[0] + lx * cs + lz * sn, y, s.c[1] - lx * sn + lz * cs, nx * cs + nz * sn, ny, -nx * sn + nz * cs, c, k, y0);
      for (const [nx, nz] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) { const tx = -nz, tz = nx, X = nx * hw, Z = nz * hd, ex = tx * hw, ez = tz * hd, q = [W(X - ex, y0 - 3, Z - ez, nx, 0, nz, wall, 4), W(X + ex, y0 - 3, Z + ez, nx, 0, nz, wall, 4), W(X + ex, ye, Z + ez, nx, 0, nz, wall, 4), W(X - ex, ye, Z - ez, nx, 0, nz, wall, 4)]; this.i.push(q[0], q[2], q[1], q[0], q[3], q[2]); }
      const o = 0.75, ow = hw + o, od = hd + o, yr = ye + rise, rg = turn ? [0, (hd - hw) + hw * 0.35] : [(hw - hd) + hd * 0.35, 0], E = [[ow, od], [-ow, od], [-ow, -od], [ow, -od]], yb = ye - 0.25;
      const face = (pts, nx, ny, nz) => { const l = Math.hypot(nx, ny, nz), id = pts.map(q => W(q[0], q[1], q[2], nx / l, ny / l, nz / l, roof, 0)); for (let k = 1; k + 1 < id.length; k++) this.i.push(id[0], id[k], id[k + 1]); };
      const A = [rg[0], yr, rg[1]], B = [-rg[0], yr, -rg[1]], e = k => [E[k][0], yb, E[k][1]];
      if (turn) { face([e(0), e(3), B, A], rise, ow, 0); face([e(2), e(1), A, B], -rise, ow, 0); face([e(1), e(0), A], 0, od - rg[1], rise); face([e(3), e(2), B], 0, od - rg[1], -rise); } else { face([e(1), e(0), A, B], 0, od, rise); face([e(3), e(2), B, A], 0, od, -rise); face([e(0), e(3), A], rise, ow - rg[0], 0); face([e(2), e(1), B], -rise, ow - rg[0], 0); }
    }
    round(x, y, z, r, col, b) { const at = this.b.length, M = 9, R = 6; for (let j = 0; j <= R; j++) for (let k = 0; k < M; k++) { const t = j / R * PI, a = k / M * 2 * PI + j * 0.35, s = Math.sin(t), nx = Math.cos(a) * s, ny = Math.cos(t), nz = Math.sin(a) * s; this.v(x + nx * r, y + ny * r * 0.92, z + nz * r, nx, ny, nz, col, 0, b); } for (let j = 0; j < R; j++) for (let k = 0; k < M; k++) { const a = at + j * M + k, c = at + j * M + (k + 1) % M; if (j) this.i.push(a, c, a + M); if (j < R - 1) this.i.push(c, c + M, a + M); } }
    ball(x, y, z, r, col, b) { const at = this.b.length, t = 0.5257, u = 0.8507; for (const q of [[-t, 0, u], [t, 0, u], [-t, 0, -u], [t, 0, -u], [0, u, t], [0, u, -t], [0, -u, t], [0, -u, -t], [u, t, 0], [-u, t, 0], [u, -t, 0], [-u, -t, 0]]) this.v(x + q[0] * r, y + q[1] * r * 0.92, z + q[2] * r, q[0], q[1], q[2], col, 0, b); for (const k of [1, 4, 0, 4, 9, 0, 4, 5, 9, 8, 5, 4, 1, 8, 4, 1, 10, 8, 10, 3, 8, 8, 3, 5, 3, 2, 5, 3, 7, 2, 3, 10, 7, 10, 6, 7, 6, 11, 7, 6, 0, 11, 6, 1, 0, 10, 1, 6, 11, 0, 9, 2, 11, 9, 5, 2, 9, 11, 2, 7]) this.i.push(at + k); }
    mesh() {
      const g = new T.BufferGeometry(); g.setAttribute("position", new T.BufferAttribute(new Float32Array(this.p), 3)); g.setAttribute("normal", new T.BufferAttribute(new Int8Array(this.n), 4, true)); g.setAttribute("tint", new T.BufferAttribute(new Uint8Array(this.c), 4, true)); g.setAttribute("base", new T.BufferAttribute(new Float32Array(this.b), 1)); g.setIndex(new T.BufferAttribute(this.b.length > 65535 ? new Uint32Array(this.i) : new Uint16Array(this.i), 1)); g.computeBoundingSphere();
      const m = new T.Mesh(g, K.mat.block); m.matrixAutoUpdate = false; m.renderOrder = 10; K.scene.add(m); const out = { m, n: this.b.length, tris: this.i.length / 3 };
      if (!lean()) { const s = new T.Mesh(g, K.mat.blockShadow); s.matrixAutoUpdate = false; s.renderOrder = 8; K.scene.add(s); out.s = s; } return out;
    }
  }
  // the flat Akio finds him comes later in the story, so its building turns dark blue then
  let flatAt = ""; function flatOpen() {
    const f = typeof story === "object" && story && story.career && story.career.flat, k = f && f.door ? f.door.join() : ""; if (k === flatAt) return; flatAt = k; if (K.flatMesh) { const m = K.flatMesh; K.scene.remove(m.m); if (m.s) K.scene.remove(m.s); m.m.geometry.dispose(); K.chunks = K.chunks.filter(c => c !== m); K.flatMesh = null; } if (!k) return;
    const yw = f.yaw || 0, d = { x: f.door[0], z: f.door[1], yaw: yw, hw: 0, hd: 0, door: f.door }, b = new Blocks(); for (const s of solids) if (!s.furniture && !s.pier && !s.deck && s.size && s.h >= 2.6 && opens(d, s)) b.block({ c: s.c, size: [s.size[0] + 1.6, s.size[1] + 1.6], yaw: s.yaw || 0, y: s.y, h: Math.max(s.h, 30) + 1.2 }, rgb(OPEN.wall[0]), 2); if (b.b.length) K.chunks.push(K.flatMesh = b.mesh());
  }
  const LEAF = ["#6cc873", "#58b868", "#86d070", "#4aa868", "#9ad86a"].map(rgb), BLOOM = ["#ffb3cb", "#ff9fbe", "#ffd07a"].map(rgb);
  function* makeBuildings(w) {
    const cells = new Map(), put = (x, z, f) => { const k = Math.floor(x / CH) + "," + Math.floor(z / CH); (cells.get(k) || cells.set(k, []).get(k)).push(f); }, shut = {}, open = {}, doors = K.doors = openDoors(); for (const k in SHUT) shut[k] = SHUT[k].map(rgb); for (const k in OPEN) open[k] = OPEN[k].map(rgb); const pick = (l, r) => l[Math.floor(r * l.length)];
    const clear = K.marks.filter(m => m.clear), inMark = (x, z) => clear.some(m => { const dx = x - m.x, dz = z - m.z; if (Math.abs(dx) > 220 || Math.abs(dz) > 220) return false; const c = Math.cos(m.yaw), s = Math.sin(m.yaw); return Math.abs(dx * c - dz * s) < m.clear[0] && Math.abs(dx * s + dz * c) < m.clear[1]; });
    let n = 0;
    for (const s of solids) {
      if (s.furniture || s.pier || s.deck || !s.size || s.h < 2.6 || Math.min(s.size[0], s.size[1]) < 2.2 || inMark(s.c[0], s.c[1])) continue;
      const st = s.style, r = hash(s.c[0], s.c[1]), r2 = hash(s.c[1], s.c[0]), q = { c: s.c, size: s.size, yaw: s.yaw || 0, y: s.y, h: s.h }; let go = false; for (const d of doors) if (opens(d, s)) { d.n++; go = true; } if (go) q.h = Math.max(q.h, 30);      // a low shop still shows between its tall neighbours
      if (ROOFED[st] && s.h < 16) { const wall = pick(go ? open.wall : shut.home, r), rc = pick(go ? open.roof : shut.roof, r2); put(s.c[0], s.c[1], b => b.house(q, wall, rc)); } else { const wall = pick(go ? open.wall : shut.wall, r); put(s.c[0], s.c[1], b => b.block(q, wall, KIND[st] || 0)); } if (++n % 4000 === 0) yield;
    }
    // a shop whose building is not among the solids still gets one
    for (const d of doors) if (!d.n && d.q.size && d.q.groundY !== undefined && !inMark(d.x, d.z)) { d.n = -1; const q = { c: [d.x, d.z], size: d.q.size, yaw: d.yaw / D2R, y: d.q.groundY, h: d.q.height || 6 }; put(d.x, d.z, b => b.block(q, open.wall[0], 3)); }
    K.blocksN = n;
    // trees: in every park and shrine, and over the hills
    const thin = lean() ? 0.4 : 1, tree = (x, z, r, c) => { const y = H(x, z); put(x, z, b => { if (r < 8 && !lean()) b.round(x, y + r * 0.85, z, r, c, y); else b.ball(x, y + r * 0.85, z, r, c, y); if (r > 4.5) b.ball(x + r * 0.7, y + r * 0.55, z + r * 0.35, r * 0.66, c, y); }); };
    for (const c of w.cities) for (const p of c.plots) { if (p.kind !== "park" && p.kind !== "shrine") continue; const a = p.yaw * D2R, cs = Math.cos(a), sn = Math.sin(a), m = Math.min(40, Math.round(p.size[0] * p.size[1] / 130 * thin)); for (let k = 0; k < m; k++) { const lx = (hash(k * 3.1, p.centre[0]) - 0.5) * p.size[0] * 0.86, lz = (hash(k * 5.7, p.centre[1]) - 0.5) * p.size[1] * 0.86, x = p.centre[0] + lx * cs + lz * sn, z = p.centre[1] - lx * sn + lz * cs, q = hash(x, z); if (!inMark(x, z)) tree(x, z, 2.4 + q * 2, q > 0.72 ? BLOOM[Math.floor(q * 50) % 3] : LEAF[Math.floor(q * 97) % 5]); } }
    yield;
    const moat = w.cities[0] && w.cities[0].moat; if (moat) { const a = moat.yaw * D2R, cs = Math.cos(a), sn = Math.sin(a); for (let k = 0; k < 260 * thin; k++) { const lx = (hash(k, 3) - 0.5) * moat.inner * 1.8, lz = (hash(k, 7) - 0.5) * moat.inner * 1.8, x = moat.centre[0] + lx * cs + lz * sn, z = moat.centre[1] - lx * sn + lz * cs, q = hash(x, z); if (!inMark(x, z) && Math.abs(lx) > 30) tree(x, z, 4 + q * 3.4, q > 0.8 ? BLOOM[k % 2] : LEAF[k % 5]); } }
    for (let k = 0, got = 0; k < 26000 && got < 5200 * thin; k++) {
      const x = hash(k, 1.3) * WORLD_X, z = hash(k, 9.1) * WORLD_Z, y = H(x, z); if (y < 7 || y > 760) continue; const i = Math.round(x / G.cell), j = Math.round(z / G.cell); if (w.sampleRiver(x, z) > 0.1 || w.cities.some(c => { const b = c.bounds; return x > b.x0 - 60 && x < b.x1 + 60 && z > b.z0 - 60 && z < b.z1 + 60 && c.footprint(x, z) > 0.03; })) continue;
      let road = false; indexNear(nav.idx.roads, x - 34, z - 34, x + 34, z + 34, () => { road = true; }); if (road || inMark(x, z) || (w.airports || []).some(ap => Math.hypot(ap.cx - x, ap.cz - z) < ap.sx * 0.52) || farm(w, x, z)) continue;
      const q = hash(i, j); tree(x, z, 11 + q * 10, LEAF[Math.floor(q * 91) % 5]); got++; if (k % 3000 === 0) yield;
    }
    K.chunks = []; for (const [, list] of cells) { const b = new Blocks(); for (const f of list) f(b); if (b.b.length) K.chunks.push(b.mesh()); yield; }
  }
  const farm = (w, x, z) => w.cities.some(c => c.plots.some(p => p.kind === "farm" && Math.abs(p.centre[0] - x) < p.size[0] * 0.6 + 12 && Math.abs(p.centre[1] - z) < p.size[1] * 0.6 + 12));

  // ================================================================ the landmarks =============================================================
  const P = DATA.places;
  // id, model, where, how big it must look on the page (px), and from how far out it is shown
  function plan(w) {
    const out = [], city = w.cities[0], site = n => { const s = (city.sites || []).find(q => q.name === n); return s && s.at; }, ward = (x, z) => { try { const p = placeAt(x, z); return p.sub || p.street || ""; } catch (e) { return ""; } };
    const add = (id, model, kind, name, x, z, yaw, o) => out.push(Object.assign({ id, model, kind, name, x, z, yaw: yaw || 0, y: H(x, z), px: 42, upto: 9000, text: P[kind][1], sort: P[kind][0], how: P[kind][2], icon: "landmark", opt: {} }, o));
    if (home.door) { const a = home.yaw; add("home", "home", "home", "The family home", home.door[0] - Math.sin(a) * 8.9, home.door[1] - Math.cos(a) * 8.9, a, { px: 62, close: 1.9, upto: 1e9, clear: [15, 16], icon: "home", big: 1, r: 30, where: "Mizuho" }); }
    const plotAt = at => at && city.plots.find(p => Math.hypot(p.centre[0] - at[0], p.centre[1] - at[2]) < 3), tower = (id, model, kind, name, sn, o) => { const at = site(sn); if (!at) return; const p = plotAt(at); add(id, model, kind, name, at[0], at[2], p ? p.yaw * D2R : 0, Object.assign({ y: at[1], clear: [44, 44], r: 75 }, o)); };
    tower("soti", "soti", "soti", "SOTI Tower", "Soti Tower", { px: 78, upto: 1e9, big: 1, clear: [33, 33], r: 0 }); tower("bank", "bank", "bank", "Konto Central Bank", "Konto Central Bank", { upto: 6500 }); tower("broadcast", "broadcast", "broadcast", "Konto Broadcasting Centre", "Konto Broadcasting Centre", { upto: 6500 }); tower("government", "government", "government", "Tōkonto City Hall", "Konto Metropolitan Government", { px: 46, upto: 9000, clear: [48, 38] });
    const c = city.castle; if (c) { const a = city.moat ? city.moat.yaw * D2R : 0; add("castle", "castle", "castle", "Gosho Castle", c.keep[0], c.keep[1], a, { px: 74, upto: 1e9, big: 1, clear: [60, 60], r: 130, y: H(c.keep[0], c.keep[1]) + 5, near: [c.gate, 60] }); if (c.parliament) add("parliament", "parliament", "parliament", "The Diet of Konto", c.parliament[0], c.parliament[1], a, { px: 48, upto: 6500, clear: [116, 42], r: 110 }); }
    if (city.scramble) add("scramble", "scramble", "scramble", "Gosho Scramble", city.scramble.at[0], city.scramble.at[1], city.scramble.yaw * D2R, { px: 46, upto: 6500, r: 30 });
    let k = 0; const seen = {}, central = {};
    w.cities.forEach((ct, ci) => (ct.stations || []).forEach(st => {
      const yaw = (st.yaw || 0) * D2R, big = !!st.terminus && !ci, n = seen[st.name] = (seen[st.name] || 0) + 1, d = st.conc && st.conc.door; let turn = yaw; if (d) { const dx = d[0] - st.centre[0], dz = d[1] - st.centre[1]; if (dx * Math.sin(yaw) + dz * Math.cos(yaw) < 0) turn += PI; }
      const where = ward(st.centre[0], st.centre[1]), lines = ["A busy interchange with shops under the tracks.", "Two platforms, one coffee stand and a very punctual stationmaster.", "The evening crowd here is known for running.", "Good bento on the upper floor.", "Quiet by day, packed at six."];
      if (big) add("st:central", "central", "central", st.name, st.centre[0], st.centre[1], turn, { px: 84, upto: 1e9, big: 1, clear: [168, 62], icon: "station", door: d, r: 70, y: st.groundY });
      else add("st:" + Math.round(st.centre[0]) + "," + Math.round(st.centre[1]), ci ? "halt" : "station", "station", st.name === "SOTI" ? "SOTI Station" : st.name, st.centre[0], st.centre[1], turn, { px: ci ? 44 : 40, upto: ci ? 1e9 : 5200, clear: [st.size[0] / 2 + 2, st.size[1] / 2 + 4], icon: "station", door: d, r: 60, y: st.groundY, opt: { k: k++, up: st.elevated }, text: ci ? "The line through " + ct.name + ". A country platform, a ticket gate and a timetable with a lot of white in it." : lines[Math.floor(hash(st.centre[0], st.centre[1]) * lines.length)] + (n > 1 ? " One of several exits that share the name, which has ruined many first dates." : " Trains run to every part of the city."), where });
    }));
    (shops.list || []).filter(s => s.plaza).forEach((s, i) => add("plaza" + i, "plaza", "station", "Konto Plaza", s.at[0], s.at[1], s.yaw, { px: 40, upto: 3600, clear: [s.size[0] / 2 + 2, s.size[1] / 2 + 2], icon: "plaza", door: s.door, r: 26, sort: "Department store", sells: DATA.chains.plaza[1], text: DATA.chains.plaza[2], how: "Go inside." }));
    (w.airports || []).forEach(ap => { const s = ap.shop, x = s ? s.at[0] : ap.cx, z = s ? s.at[1] : ap.cz; add("air" + ap.code, "airport", "airport", ap.name, x, z, s ? s.yaw : ap.yaw * D2R, { px: ap.big ? 64 : 44, upto: 1e9, icon: "airport", clear: [110, 60], r: 130, door: s && s.door, opt: { big: ap.big }, how: ap.big ? "By train: the Airport Line, from any station in the capital. By car: the expressway runs to the door, with four car parks." : undefined, text: ap.big ? "International departures, a very long car park and the best view of leaving. Flights go to Seoul, the Kohana Islands and Ryūjima." : "A short runway, a windsock and one café. Useful if you own a pilot." }); });
    if (window.flightSchool) flightSchool.sites.forEach(f => add("fly" + f.ap.code, "flyschool", "flyschool", "Sorano Flying School", f.door[0], f.door[1], f.yaw, { px: 34, upto: 5200, icon: "flyschool", door: f.door, clear: [20, 16], r: 30, where: f.ap.name }));
    const country = { lighthouse: "lighthouse", windfarm: "windfarm", shrine: "summit", mast: "mast", lookout: "lookout", farm: "farm", camp: "camp", rest: "rest" };
    (w.landmarks || []).forEach(l => add("land:" + l.id, country[l.kind] || "lookout", country[l.kind] || "lookout", l.name, l.x, l.z, l.yaw, { px: l.kind === "windfarm" ? 52 : 38, upto: l.kind === "lighthouse" || l.kind === "windfarm" || l.kind === "shrine" ? 1e9 : 7000, icon: l.kind, r: l.kind === "windfarm" ? 160 : 60, land: l.id, clear: [26, 24], opt: l.turbines ? { at: l.turbines.map(t => { const x = t.x !== undefined ? t.x : t[0], z = t.z !== undefined ? t.z : t[1], dx = x - l.x, dz = z - l.z, cs = Math.cos(l.yaw), sn = Math.sin(l.yaw); return [dx * cs - dz * sn, dx * sn + dz * cs, H(x, z) - H(l.x, l.z)]; }) } : {} }));
    (onsens.list || []).forEach((o, i) => add("onsen" + i, "onsen", "onsen", o.name, o.door[0], o.door[1], o.yaw, { px: 38, upto: 9000, icon: "onsen", r: 45 }));
    (ski.list || []).forEach((R, i) => { const nm = R.name || (R.res && R.res.name) || "Ski resort"; add("ski" + i, "ski", "ski", nm + " Ski Resort", R.res.base[0], R.res.base[1], 0, { px: 42, upto: 1e9, icon: "ski", r: 120 }); });
    w.cities.forEach((ct, ci) => (ct.sites || []).forEach(s => { if (/ shrine$/.test(s.name)) add("shrine:" + ct.name, "shrine", "shrine", ct.name + " Shrine", s.at[0], s.at[2], 0, { px: 36, upto: 6000, icon: "shrine", clear: [13, 17], r: 34, where: ct.name }); }));
    (DEST.sites || []).forEach(s => add("trip:" + s.id, s.id, "holiday", AIR_DESTS[s.id].name, s.cx, s.cz, 0, { px: 70, upto: 1e9, icon: "holiday", r: 600, big: 1, text: DATA.holidays[s.id] || AIR_DESTS[s.id].blurb }));
    return out;
  }
  function* makeMarks() {
    for (const m of K.marks) {
      try {
        const b = MODELS.build(m.model, m.opt), g = b.geometry(); g.computeBoundingBox(); const bb = g.boundingBox; m.tall = bb.max.y; m.size = Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z); m.span = Math.max(m.size * 0.8, m.tall * 0.62);
        const mt = K.mat.mark(); mt.uniforms.uTall.value = m.tall; m.open = !!(m.door || m.id === "home" || m.id === "soti" || m.icon === "station" && (shops.list || []).some(q => q.station && Math.hypot(q.at[0] - m.x, q.at[1] - m.z) < 6)); if (m.open) mt.uniforms.uPlain.value = new T.Color(0.13, 0.32, 0.72); m.u = mt.uniforms; m.mesh = new T.Mesh(g, mt); m.mesh.rotation.y = m.yaw; m.mesh.renderOrder = 12; K.scene.add(m.mesh); m.paint = m.to = K.seen[m.id] ? 1 : 0; m.u.uPaint.value = m.paint;
        if (!lean()) { const s = K.mat.markShadow.clone(); s.uniforms = Object.assign({}, U, { uBias: { value: 8 }, uFoot: { value: 0 } }); m.sh = new T.Mesh(g, s); m.sh.rotation.y = m.yaw; m.sh.renderOrder = 9; K.scene.add(m.sh); }
      } catch (e) { fail("landmark " + m.id, e); }
      yield;
    }
  }

  // ================================================================ building it, a slice at a time ============================================
  let job = null, jobWorld = null, overlay = null, ctxO = null, canvas = null;
  function start() {
    if (K.dead || job || !world || !nav.idx || !solids.length) return;
    jobWorld = world;
    try {
      if (!K.r) {
        canvas = K.canvas = document.createElement("canvas"); canvas.id = "map3d"; canvas.setAttribute("aria-hidden", "true");
        K.r = new T.WebGLRenderer({ canvas, antialias: true, alpha: false, stencil: true, powerPreference: "high-performance" }); K.r.autoClear = true; K.r.setClearColor(0x2f6bff, 1);
        canvas.addEventListener("webglcontextlost", e => { e.preventDefault(); K.dead = true; K.ready = false; document.body.classList.remove("map3d"); });
        K.scene = new T.Scene(); K.cam = new T.PerspectiveCamera(32, 1.6, 10, 60000); dom();
      }
      while (K.scene.children.length) { const o = K.scene.children.pop(); if (o.geometry) o.geometry.dispose(); }
      K.ready = false; K.feats = null; K.iconsLeft = null;
      job = (function* () { const t0 = performance.now(); yield* makeGround(world); K.marks = plan(world); yield; yield* makeStreets(world); yield* makeBuildings(world); yield* makeMarks(); makeRoute(); features(); yield; K.built = Math.round(performance.now() - t0); K.ready = true; document.body.classList.add("map3d"); place(); for (const k of Object.keys(DATA.icons)) { K.icon(k); yield; } })();
    } catch (e) { fail("start", e); K.dead = true; }
  }
  function work(ms) { if (!job) return; const end = performance.now() + ms; try { while (performance.now() < end) if (job.next().done) { job = { next: () => ({ done: true }), over: true }; break; } } catch (e) { fail("building", e); K.dead = true; K.ready = false; job = { next: () => ({ done: true }), over: true }; document.body.classList.remove("map3d"); } }
  K.finish = () => { start(); work(1e9); return K.ready; };

  // ================================================================ clay icons ================================================================
  // A shape is filled flat, its edge is softened, and the softness is read as height: that gives it a puffed, pressed-on look under one light.
  const N = 176;
  const pen = g => ({
    circle(x, y, r, sy) { g.beginPath(); g.ellipse(x, y, r, r * (sy || 1), 0, 0, 7); g.fill(); }, ellipse(x, y, a, b, t) { g.beginPath(); g.ellipse(x, y, a, b, t || 0, 0, 7); g.fill(); },
    box(x, y, w, h, r, a) { g.save(); g.translate(x, y); if (a) g.rotate(a); roundRect(g, -w / 2, -h / 2, w, h, Math.min(r, w / 2, h / 2)); g.fill(); g.restore(); },
    poly(p) { g.beginPath(); p.forEach((q, i) => i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); g.closePath(); g.lineJoin = "round"; g.lineWidth = 0.06; g.fill(); g.stroke(); },
    line(p, w) { g.beginPath(); p.forEach((q, i) => i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); g.lineWidth = w; g.lineCap = g.lineJoin = "round"; g.stroke(); },
    arc(x, y, r, w, a, b) { g.beginPath(); g.arc(x, y, r, a, b); g.lineWidth = w; g.lineCap = "round"; g.stroke(); }, ring(x, y, r, w) { g.beginPath(); g.arc(x, y, r, 0, 7); g.lineWidth = w; g.stroke(); },
    star(x, y, a, b, n) { const p = []; for (let i = 0; i < n * 2; i++) { const t = -PI / 2 + i * PI / n, r = i % 2 ? b : a; p.push([x + Math.cos(t) * r, y + Math.sin(t) * r]); } this.poly(p); },
    bowl(x, y, r, h) { g.beginPath(); g.moveTo(x - r, y); g.lineTo(x + r, y); g.quadraticCurveTo(x + r * 0.92, y + h * 0.95, x + r * 0.3, y + h); g.lineTo(x - r * 0.3, y + h); g.quadraticCurveTo(x - r * 0.92, y + h * 0.95, x - r, y); g.fill(); },
    moon(x, y, r) { g.beginPath(); g.arc(x, y, r, 0.6, 4.6); g.quadraticCurveTo(x - r * 0.1, y + r * 0.1, x + Math.cos(0.6) * r, y + Math.sin(0.6) * r); g.fill(); },
    plane(x, y, r) { this.poly([[x, y - r], [x + r * 0.14, y - r * 0.7], [x + r * 0.15, y - r * 0.22], [x + r * 0.92, y + r * 0.26], [x + r * 0.92, y + r * 0.46], [x + r * 0.15, y + r * 0.26], [x + r * 0.11, y + r * 0.68], [x + r * 0.34, y + r * 0.86], [x + r * 0.34, y + r], [x, y + r * 0.9], [x - r * 0.34, y + r], [x - r * 0.34, y + r * 0.86], [x - r * 0.11, y + r * 0.68], [x - r * 0.15, y + r * 0.26], [x - r * 0.92, y + r * 0.46], [x - r * 0.92, y + r * 0.26], [x - r * 0.15, y - r * 0.22], [x - r * 0.14, y - r * 0.7]]); },
    palm(x, y, r) { for (let k = 0; k < 6; k++) { const a = -PI * 0.5 + (k - 2.5) * 0.62; g.beginPath(); g.ellipse(x + Math.cos(a) * r * 0.52, y + Math.sin(a) * r * 0.42, r * 0.52, r * 0.15, a + (Math.cos(a) > 0 ? 0.25 : -0.25), 0, 7); g.fill(); } },
    text(t, x, y, s) { g.font = "900 " + s + "px " + UI; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(t, x, y); }
  });
  function blur(a, r) { const t = new Float32Array(a.length), w = 1 / (2 * r + 1); let s = a; for (let pass = 0; pass < 2; pass++) { for (let j = 0; j < N; j++) { let v = 0; for (let i = -r; i <= r; i++) v += s[j * N + clampN(i, 0, N - 1)]; for (let i = 0; i < N; i++) { t[j * N + i] = v * w; v += s[j * N + Math.min(N - 1, i + r + 1)] - s[j * N + Math.max(0, i - r)]; } } const o = new Float32Array(a.length); for (let i = 0; i < N; i++) { let v = 0; for (let j = -r; j <= r; j++) v += t[clampN(j, 0, N - 1) * N + i]; for (let j = 0; j < N; j++) { o[j * N + i] = v * w; v += t[Math.min(N - 1, j + r + 1) * N + i] - t[Math.max(0, j - r) * N + i]; } } s = o; } return s; }
  const work2d = document.createElement("canvas"); work2d.width = work2d.height = N; const wg = work2d.getContext("2d", { willReadFrequently: true });
  K.icon = function (k) {
    if (K.icons[k]) return K.icons[k]; const d = DATA.icons[k] || DATA.icons.landmark, Z = new Float32Array(N * N), C = new Float32Array(N * N * 3), A = new Float32Array(N * N);
    const mask = (f, sc) => { wg.setTransform(1, 0, 0, 1, 0, 0); wg.clearRect(0, 0, N, N); wg.fillStyle = wg.strokeStyle = "#fff"; wg.setTransform(N / 2 * sc, 0, 0, N / 2 * sc, N / 2, N / 2); wg.lineWidth = 0.05; f(pen(wg)); const im = wg.getImageData(0, 0, N, N).data, m = new Float32Array(N * N); for (let i = 0; i < m.length; i++) m[i] = im[i * 4 + 3] / 255; return m; };
    const press = (m, col, hgt, soft, body) => { const b = blur(m, soft), c = rgb(col); if (!body) { const s = blur(m, 5), off = 4; for (let j = N - 1; j >= off; j--) for (let i = N - 1; i >= 0; i--) { const q = j * N + i, sh = s[(j - off) * N + Math.max(0, i - 2)] * (1 - m[q]) * 0.34; C[q * 3] *= 1 - sh; C[q * 3 + 1] *= 1 - sh * 1.05; C[q * 3 + 2] *= 1 - sh * 0.8; } } for (let q = 0; q < m.length; q++) { const a = m[q]; if (!a) continue; const t = clampN((b[q] - 0.42) / 0.58, 0, 1), dome = Math.sqrt(1 - (1 - t) * (1 - t)); Z[q] += a * (0.25 + dome) * hgt; for (let e = 0; e < 3; e++) C[q * 3 + e] = C[q * 3 + e] * (1 - a) + c[e] * a; if (body) A[q] = a; } };
    press(mask(p => p.box(0, 0, 1.86, 1.86, 0.60), 1), d.body, 0.34, 11, true); for (const [col, hgt, f] of d.layers) press(mask(f, 0.80), col, hgt * 0.95, Math.max(3, Math.round(3 + hgt * 20)));
    const z = blur(Z, 1), out = document.createElement("canvas"); out.width = out.height = N; const g = out.getContext("2d"), im = g.createImageData(N, N), L = [-0.46, -0.62, 0.64], S = N * 0.30;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const q = j * N + i; if (!A[q]) continue; const dent = (hash(Math.floor(i / 13), Math.floor(j / 13) + k.length) - 0.5) * 0.10, nx = -(z[j * N + Math.min(N - 1, i + 1)] - z[j * N + Math.max(0, i - 1)]) * S / 2 + dent * 0.3, ny = -(z[Math.min(N - 1, j + 1) * N + i] - z[Math.max(0, j - 1) * N + i]) * S / 2 + dent * 0.2, l = 1 / Math.hypot(nx, ny, 1), dif = (nx * L[0] + ny * L[1] + L[2]) * l, hi = Math.pow(clampN((nx * -0.25 + ny * -0.36 + 0.90) * l, 0, 1), 26) * 0.16, lit = clampN(0.44 + dif * 0.88, 0.34, 1.32);
      for (let e = 0; e < 3; e++) im.data[q * 4 + e] = clampN(C[q * 3 + e] * lit * (e === 2 ? 1 + (1 - Math.min(1, lit)) * 0.22 : 1) + hi * 255, 0, 255); im.data[q * 4 + 3] = A[q] * 255;
    }
    g.putImageData(im, 0, 0); out.body = d.body; return K.icons[k] = out;
  };

  // ================================================================ everything with a name ====================================================
  // what an icon stands for: {x, z, name, icon, cat, prio, upto, sort, sells, text, where}
  const CATS = { all: "Everything", food: "Food", shops: "Shops", trains: "Trains", sights: "Landmarks", yours: "Yours" };
  const nearestStation = (x, z) => { let b = null, d = 1e9; for (const m of K.marks) if (m.icon === "station") { const q = Math.hypot(m.x - x, m.z - z); if (q < d) { d = q; b = m; } } return b ? [b, d] : null; };
  const wardOf = (x, z) => { try { const p = placeAt(x, z); return (p.sub && / · /.test(p.sub) ? p.sub.split(" · ")[0] : p.street) || p.city; } catch (e) { return ""; } };
  function features() {
    const out = []; K.marks.forEach(m => out.push(m)); K.marks.forEach(m => { m.cat = m.icon === "station" ? "trains" : m.id === "home" ? "yours" : m.icon === "plaza" ? "shops" : "sights"; m.mark = true; m.prio = (m.big ? 100 : 60) + m.px * 0.1; });
    for (const s of shops.list || []) {
      if (s.station || s.airport || s.plaza || s.vend || s.parent || !DATA.chains[s.brand]) continue; const C = DATA.chains[s.brand], h = hash(s.at[0], s.at[1]);
      out.push({ shop: s, x: s.at[0], z: s.at[1], y: s.groundY, lift: 16 + (Math.max(s.height || 8, 30) - 16) * 0.5, name: s.name, icon: s.brand, cat: DATA.foodChains[s.brand] ? "food" : "shops", prio: s.mall ? 52 : s.police ? 46 : 40 + h * 4, upto: s.mall ? 5200 : s.police ? 4200 : 3000, sort: C[0], sells: C[1], text: C[2], own: C[3][Math.floor(h * C[3].length)], door: s.door });
    }
    if (window.ShopLife && ShopLife.fronts) try { for (const q of ShopLife.fronts()) { const C = DATA.trades[q.trade]; if (C) out.push({ x: q.x, z: q.z, y: q.y, lift: 3.4, name: q.name, jp: q.jp, icon: "t_" + q.trade, cat: DATA.foodTrades[q.trade] ? "food" : "shops", prio: 10 + hash(q.x, q.z) * 8, upto: 620, sort: C[0], sells: C[1], text: C[2], door: [q.x + Math.sin(q.ry) * 2.5, q.z + Math.cos(q.ry) * 2.5], small: true }); } } catch (e) { fail("shopfronts", e); }
    (carparks.list || []).forEach(c => out.push({ x: c.c[0], z: c.c[1], name: c.site && c.site.park ? "Airport parking P" + c.site.park : "Car park", icon: "parking", cat: "shops", prio: 6, upto: 1500, sort: "Parking", text: "Rows of cars and nobody watching them." }));
    (bikeParks.list || []).forEach(b => out.push({ x: b.start[0], z: b.start[1], name: b.name + " bike park", icon: "bike", cat: "sights", prio: 30, upto: 6000, sort: "Bike park", text: "Downhill trails, jumps and a lift back to the top." }));
    K.feats = out; K.cells = new Map(); out.forEach((f, i) => { f.i = i; f.a = 0; if (f.small) { const k = Math.floor(f.x / 200) + "," + Math.floor(f.z / 200); (K.cells.get(k) || K.cells.set(k, []).get(k)).push(f); } }); K.main = out.filter(f => !f.small);
  }
  const moving = [];                                       // your own things, which move: home's garage, your cars
  function yours() {
    moving.length = 0; if (garage.built) moving.push({ i: "g", x: garage.centre[0], z: garage.centre[1], name: "Your parking space", icon: "garage", cat: "yours", prio: 70, upto: 4200, sort: "Parking", text: "A bay of your own. Rarer than promotion." });
    (garage.cars || []).forEach((r, i) => { if (!(drive.car && drive.car.rec === r)) moving.push({ i: "c" + i, x: r.pos.x, z: r.pos.z, name: r.name || "Your car", icon: "car", cat: "yours", prio: 72, upto: 7000, sort: "Your car", text: "Parked where you left it, if you are lucky." }); });
    if (window.TEMPLES && TEMPLES.pins) TEMPLES.pins().forEach(t => moving.push(t));          // the temples in the countryside you have come across
    return moving;
  }
  K.search = () => (K.feats || []).concat(yours()).map(f => ({ x: f.x, z: f.z, name: secret(f) ? "Undiscovered" : f.name, kind: f.sort + (f.small || f.shop ? " · " + wardOf(f.x, f.z) : ""), tags: secret(f) ? "" : f.icon + " " + (f.sells || ""), feat: f }));
  const secret = f => !!(f.land && window.country && !(country.found && country.found[f.land]) && !K.seen[f.id]);

  // ================================================================ visiting ==================================================================
  // a landmark is painted once Seiko has been there: through the door where there is one, on foot or at the wheel where there is not
  K.visit = function (id, quiet) {
    if (K.seen[id]) return false; K.seen[id] = 1; const m = K.marks.find(q => q.id === id); if (!m) return true; m.to = 1; m.fresh = !quiet; if (quiet) { m.paint = 1; if (m.u) m.u.uPaint.value = 1; }
    else if (window.UIKIT && UIKIT.toast && !(typeof cut === "object" && cut.active)) try { UIKIT.toast({ app: "Maps", title: m.name, body: "Now in colour on your map", secs: 5 }); } catch (e) { /* the map still knows */ } return true;
  };
  function been() {
    if (!player || !player.placed || typeof title === "object" && title.on) return; flatOpen(); const inside = interior.active, s = inside && interior.shop, R = inside && interior.room, p = inside ? interior.ret || player.pos : drive.car ? drive.car.pos : player.pos, rk = R && R.key ? String(R.key) : "";
    // the story opens with him leaving Mizuho, so home and its station are his from the start
    if (typeof story === "object" && story) { K.visit("home", true); const halt = K.marks.find(m => m.name === "Mizuho Station"); if (halt) K.visit(halt.id, true); if (story.flags && story.flags.hired) K.visit("soti", !inside); }
    if (/^soti/.test(rk) || s && (s.soti || s.brand === "soti")) K.visit("soti"); if (s && s.home) K.visit("home");
    const st = s && (s.stationRef || s.station && s); if (st) { const c = st.centre || st.at; if (c) { const m = K.marks.find(q => q.icon === "station" && Math.hypot(q.x - c[0], q.z - c[1]) < 6); if (m) K.visit(m.id); } }
    for (const m of K.marks) { if (K.seen[m.id] || !m.r || m.id === "home" || Math.abs(m.x - p.x) > 700 || Math.abs(m.z - p.z) > 700) continue; if (m.land && window.country && country.found) { if (country.found[m.land]) K.visit(m.id); continue; } if (m.icon === "station" && !m.door && drive.car) continue; const q = m.door && m.icon !== "airport" ? m.door : null, d = q ? Math.hypot(q[0] - p.x, q[1] - p.z) : Math.hypot(m.x - p.x, m.z - p.z); if (q ? d < (inside ? 40 : 9) && !drive.car : d < m.r || m.near && Math.hypot(m.near[0][0] - p.x, m.near[0][1] - p.z) < m.near[1]) K.visit(m.id); }
    if (typeof air === "object" && air && air.at && air.at !== "konto") K.visit("trip:" + air.at);
  }
  const snap = window.snapshotSave, apply = window.applySave, sig = window.saveSig, fresh = window.newGameBackup;
  if (typeof snap === "function") window.snapshotSave = function () { const s = snap.apply(this, arguments); try { s.map = { seen: Object.keys(K.seen) }; } catch (e) { /* none */ } return s; };
  const repaint = () => K.marks.forEach(m => { m.to = m.paint = K.seen[m.id] ? 1 : 0; m.fresh = false; if (m.u) m.u.uPaint.value = m.paint; });
  if (typeof apply === "function") window.applySave = function (s) { const r = apply.apply(this, arguments); K.seen = {}; ((s && s.map && s.map.seen) || []).forEach(k => { K.seen[k] = 1; }); repaint(); return r; };
  if (typeof sig === "function") window.saveSig = function () { return sig.apply(this, arguments) + "|m" + Object.keys(K.seen).length; };
  if (typeof fresh === "function") window.newGameBackup = function () { const r = fresh.apply(this, arguments); K.seen = {}; repaint(); return r; };

  // ================================================================ the route =================================================================
  let route = null, routeFrom = null, routeAt = 0;
  function makeRoute() { const m = K.mat.route, thru = m.clone(); thru.uniforms = Object.assign({}, U, { uBias: { value: 30 }, uCol: m.uniforms.uCol, uSoft: { value: 0.34 } }); thru.depthTest = false; route = new T.Group(); for (const [q, o] of [[m, 7], [thru, 30]]) { const e = new T.Mesh(new T.BufferGeometry(), q); e.frustumCulled = false; e.renderOrder = o; route.add(e); } route.visible = false; K.scene.add(route); routeFrom = null; }
  function syncRoute() {
    const r = nav.route, now = performance.now(); if (!nav.waypoint || !r || !r.pts || r.pts.length < 2) { route.visible = false; routeFrom = null; return; } route.visible = true; if (r.pts === routeFrom || now - routeAt < 90 && routeFrom) return; routeFrom = r.pts; routeAt = now;
    const pts = []; let px = null; for (const q of r.pts) { if (!Number.isFinite(q[0]) || !Number.isFinite(q[1])) continue; if (px) { const d = Math.hypot(q[0] - px[0], q[1] - px[1]); if (d < 0.6) continue; const n = Math.min(40, Math.floor(d / 40)); for (let k = 1; k <= n; k++) { const x = mixN(px[0], q[0], k / (n + 1)), z = mixN(px[1], q[1], k / (n + 1)); pts.push([x, H(x, z) + 1, z]); } } pts.push([q[0], H(q[0], q[1]) + 1, q[1]]); px = q; }
    if (pts.length < 2) { route.visible = false; return; } const l = new Laid(0); l.line(pts, 5.2, 2.6, [255, 255, 255, 255]); const g = l.geometry(); route.children.forEach((c, i) => { if (!i) c.geometry.dispose(); c.geometry = g; });
  }

  // ================================================================ the camera ================================================================
  const view = { x: 0, z: 0, y: 0, across: 1000, yaw: 0, pitch: 0.9, flat: 1, w: 1, h: 1, shift: 0, m: new T.Matrix4() }, big = { x: 0, z: 0, across: 0, yaw: 0, pitch: 0, toYaw: 0, tilt: 0, init: false }, V = new T.Vector3();
  function look(w, h, x, z, across, yaw, pitch, fov, shift) {
    const c = K.cam, a = w / h, d = across / 2 / (Math.tan(fov * D2R / 2) * a), y = H(x, z) * U.uFlat.value; Object.assign(view, { x, z, y, across, yaw, pitch, w, h, d }); c.fov = fov; c.aspect = a; c.near = Math.max(1, d * 0.04); c.far = d * 9 + 9000;
    c.position.set(x + Math.sin(yaw) * Math.sin(pitch) * d, y + Math.cos(pitch) * d, z + Math.cos(yaw) * Math.sin(pitch) * d); const g = H(c.position.x, c.position.z) * U.uFlat.value + d * 0.03 + 20; if (c.position.y < g) c.position.y = g;
    c.up.set(-Math.sin(yaw), 0.001, -Math.cos(yaw)); c.lookAt(x, y, z); if (shift) c.setViewOffset(w, h, 0, shift * h, w, h); else c.clearViewOffset(); c.updateProjectionMatrix(); c.updateMatrixWorld(true); c.matrixWorldInverse.copy(c.matrixWorld).invert(); view.m.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
    U.uPx.value = 2 * Math.tan(fov * D2R / 2) / h; U.uMid.value.set(x, 0, z); U.uFade.value.set(d * 2.6 + 400, d * 4.6 + 1500);
  }
  const project = K.project = (x, y, z) => { V.set(x, y, z).applyMatrix4(view.m); return [(V.x * 0.5 + 0.5) * view.w, (0.5 - V.y * 0.5) * view.h, V.z]; }, onMap = (x, z) => project(x, H(x, z) * U.uFlat.value, z);
  const ray = new T.Vector3(); function pick(px, py) { const c = K.cam; ray.set(px / view.w * 2 - 1, 1 - py / view.h * 2, 0.5).unproject(c).sub(c.position).normalize(); let y = view.y, x = view.x, z = view.z; for (let k = 0; k < 7; k++) { if (ray.y > -0.02) ray.y = -0.02; const t = (y - c.position.y) / ray.y; x = c.position.x + ray.x * t; z = c.position.z + ray.z * t; const g = H(x, z) * U.uFlat.value; if (Math.abs(g - y) < 0.5) break; y = mixN(y, g, 0.8); } return [x, z]; }
  K.pick = pick;

  function sizeMarks(wpp, dt, mini) {
    const f = U.uFlat.value; for (const m of K.marks) {
      if (!m.mesh) continue; const on = view.across <= m.upto * 1.02 && (!mini || Math.hypot(m.x - view.x, m.z - view.z) < view.across * 2.2); m.near2 = on; m.vis = clampN((m.vis || 0) + (on ? dt * 4 : -dt * 4), 0, 1); m.mesh.visible = m.vis > 0.02; if (m.sh) m.sh.visible = m.mesh.visible; if (!m.mesh.visible) continue;
      const want = mini ? (m.id === "home" ? 1.5 : 1) : Math.max(1, m.px * (1 + (m.close || 0.25) * clampN((1800 - view.across) / 1400, 0, 1)) * wpp / m.span * clampN((big.flat - 0.25) / 0.35, 0, 1)), hov = m.hov = mixN(m.hov || 0, hover.f === m ? 1 : 0, 1 - Math.pow(0.0008, dt)), e = m.vis * m.vis * (3 - 2 * m.vis), s = want * (0.3 + 0.7 * e) * (1 + hov * 0.10); m.s = s; const y = m.y * f;
      if (m.paint < m.to) { m.paint = Math.min(1, m.paint + dt / 1.9); m.pop = Math.sin(m.paint * PI) * 0.10; } else m.pop = 0; m.u.uPaint.value = m.paint; m.u.uGlow.value = hov;
      for (const q of [m.mesh, m.sh]) if (q) { q.position.set(m.x, y, m.z); q.scale.set(s * (1 + m.pop * 0.5), s * (1 + m.pop) * Math.max(0.03, U.uRise.value), s * (1 + m.pop * 0.5)); } m.u.uBias.value = 6 + s * 4; if (m.sh) { m.sh.material.uniforms.uFoot.value = y; m.sh.material.uniforms.uBias.value = 8 + s * 3; }
    }
  }
  const hourNight = () => { const h = typeof gameMinutes === "function" ? gameMinutes() / 60 : 12; return clampN(h < 12 ? (6.3 - h) / 1.1 : (h - 17.6) / 1.4, 0, 1); };
  function lod() { const half = view.across > (lean() ? 2400 : 5200), ix = K.tileIdx[half ? 1 : 0]; if (K.lod !== half) { K.lod = half; K.tiles.forEach(t => t.geometry.setIndex(ix)); } const sh = view.across < 7000 && U.uRise.value > 0.3; if (K.shOn !== sh) { K.shOn = sh; K.chunks.forEach(c => { if (c.s) c.s.visible = sh; }); } }
  let sized = ""; function draw(w, h, dpr) { const k = w + "x" + h + "x" + dpr; if (sized !== k) { sized = k; K.r.setPixelRatio(dpr); K.r.setSize(w, h, false); } lod(); syncRoute(); K.r.render(K.scene, K.cam); }

  // ================================================================ drawn over it =============================================================
  const pales = {}, pale = k => pales[k] || (pales[k] = (im => { const c = document.createElement("canvas"); c.width = im.width; c.height = im.height; const g = c.getContext("2d"); g.drawImage(im, 0, 0); g.globalCompositeOperation = "saturation"; g.fillStyle = "#808080"; g.fillRect(0, 0, c.width, c.height); g.globalCompositeOperation = "source-atop"; g.fillStyle = "rgba(226,214,214,.52)"; g.fillRect(0, 0, c.width, c.height); g.globalCompositeOperation = "destination-in"; g.drawImage(im, 0, 0); c.body = "#b9aeb4"; return c; })(K.icon(k)));
  function token(g, f, x, y, s, a, tail, dim) {             // one clay icon, standing on a small foot; bare clay until he has been there
    const im = dim ? pale(f.icon) : K.icon(f.icon); g.save(); g.globalAlpha = a; g.translate(x, y); if (tail) { const t = s * 0.20; g.fillStyle = "rgba(38,22,72,.26)"; g.beginPath(); g.ellipse(0, 1, s * 0.20, s * 0.075, 0, 0, 7); g.fill(); g.fillStyle = im.body; g.beginPath(); g.moveTo(-t * 0.8, -t * 1.35); g.quadraticCurveTo(-t * 0.2, -t * 0.9, 0, 0); g.quadraticCurveTo(t * 0.2, -t * 0.9, t * 0.8, -t * 1.35); g.fill(); g.fillStyle = "rgba(38,22,72,.20)"; g.fill(); g.translate(0, -t - s / 2); } else { g.fillStyle = "rgba(38,22,72,.28)"; g.beginPath(); g.ellipse(0, s * 0.10, s * 0.46, s * 0.46, 0, 0, 7); g.fill(); }
    g.imageSmoothingQuality = "high"; g.drawImage(im, -s / 2, -s / 2, s, s); g.restore();
  }
  let under = null;                                       // while the page is painted: is a name behind the bars or the side card, where it would show through their words?
  function words(g, t, x, y, px, o) { o = o || {}; g.font = (o.w || 700) + " " + px + "px " + UI; g.textAlign = o.align || "center"; g.textBaseline = "middle"; if (under && under(x, y, g.measureText(t).width / 2, px / 2)) return; g.lineJoin = "round"; g.lineWidth = Math.max(3, px * 0.30); g.strokeStyle = o.halo || "rgba(255,252,244,.94)"; if (o.space && "letterSpacing" in g) g.letterSpacing = o.space + "px"; g.strokeText(t, x, y); g.fillStyle = o.ink || "#2b2457"; g.fillText(t, x, y); if ("letterSpacing" in g) g.letterSpacing = "0px"; }
  function pinAt(g, x, y, s, ring, t, text) {               // where you are going
    const r = 11 * s; g.save(); g.translate(x, y); g.fillStyle = "rgba(38,22,72,.3)"; g.beginPath(); g.ellipse(0, 1, 7 * s, 2.8 * s, 0, 0, 7); g.fill(); const b = Math.abs(Math.sin(t * 2.4)) * 3 * s; g.translate(0, -b); const gr = g.createLinearGradient(0, -34 * s, 0, 0); gr.addColorStop(0, "#ff86a6"); gr.addColorStop(1, "#ff3f74"); g.fillStyle = gr; g.strokeStyle = "#fff"; g.lineWidth = 2.6 * s; g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(-4 * s, -9 * s, -r, -14 * s, -r, -22 * s); g.arc(0, -22 * s, r, PI, 0); g.bezierCurveTo(r, -14 * s, 4 * s, -9 * s, 0, 0); g.closePath(); g.stroke(); g.fill(); g.fillStyle = "#fff"; g.beginPath(); g.arc(0, -22 * s, 4.4 * s, 0, 7); g.fill(); g.restore();
  }
  function arrow(g, x, z, yaw, s, pulse) {                  // you: a white arrow in a dark disc
    const p = onMap(x, z), q = onMap(x - Math.sin(yaw) * view.across * 0.02, z - Math.cos(yaw) * view.across * 0.02), a = Math.atan2(q[1] - p[1], q[0] - p[0]) + PI / 2; g.save(); g.translate(p[0], p[1]); if (pulse !== undefined) { const t = pulse % 1; g.strokeStyle = "rgba(255,255,255," + (0.8 * (1 - t)) + ")"; g.lineWidth = 2; g.beginPath(); g.arc(0, 0, (13 + t * 16) * s, 0, 7); g.stroke(); }
    g.fillStyle = "rgba(30,18,64,.30)"; g.beginPath(); g.arc(0, 2 * s, 13.5 * s, 0, 7); g.fill(); g.fillStyle = "#1b1740"; g.beginPath(); g.arc(0, 0, 13 * s, 0, 7); g.fill(); g.strokeStyle = "#fff"; g.lineWidth = 2 * s; g.stroke(); g.rotate(a); g.fillStyle = "#fff"; g.beginPath(); g.moveTo(0, -8.2 * s); g.lineTo(6 * s, 6 * s); g.quadraticCurveTo(0, 2.4 * s, -6 * s, 6 * s); g.closePath(); g.fill(); g.restore(); return p;
  }
  function story2d(g, small) { K.drawing = true; try { if (story.blips.length) story.blips.forEach(b => { const p = onMap(b.x, b.z); if (b.letter || !nav.waypoint || Math.hypot(nav.waypoint.x - b.x, nav.waypoint.z - b.z) > 3) { const s = small ? 24 : 38; token(g, { icon: "mission" }, p[0], p[1], s, 1, !small); if (b.label && !small) words(g, b.label, p[0], p[1] + 12, 13); } }); if (window.career && career.mapIcons) career.mapIcons(g, onMap, { labels: !small }); } catch (e) { fail("mission marks", e); } K.drawing = false; }
  function police(g, flash) {
    const dot = (x, z, a, b, r) => { const p = onMap(x, z); g.fillStyle = flash ? a : b; g.strokeStyle = "#fff"; g.lineWidth = 1.6; g.beginPath(); g.arc(p[0], p[1], r, 0, 7); g.fill(); g.stroke(); };
    if (wanted.stars) wanted.cops.forEach(c => { if (!c.live) return; const y = c.yawNow || 0; g.fillStyle = "rgba(80,140,255,.26)"; g.beginPath(); g.moveTo(...onMap(c.at.x, c.at.z).slice(0, 2)); for (let k = 0; k <= 6; k++) { const a = PI / 2 - COP_FOV + COP_FOV * 2 * k / 6, lx = Math.cos(a) * COP_SIGHT, lz = Math.sin(a) * COP_SIGHT, cs = Math.cos(-y), sn = Math.sin(-y); g.lineTo(...onMap(c.at.x + lx * cs - lz * sn, c.at.z + lx * sn + lz * cs).slice(0, 2)); } g.closePath(); g.fill(); dot(c.at.x, c.at.z, "#3f7fe0", "#ff4a4a", 5); });
    dispatch.units.forEach(u => { const q = u.free ? u.pos : u.car.at; if (q) { const c = DISPATCH_WHO[u.svc].blip; dot(q.x, q.z, c[0], c[1], 5); } });
  }

  // ---------------------------------------------------------------- the minimap ----------------------------------------------------------------
  const mini = { across: 300, pitch: 0, t: 0, x: 0, z: 0, yaw: 0, ready: false };
  function drawMini(dt) {
    const cv = document.getElementById("minimap"); if (!cv) return; const W = cv.clientWidth || 292, HH = cv.clientHeight || 174, zoom = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--k-zoom")) || 1, dpr = clampN((window.devicePixelRatio || 1) * zoom, 2, lean() ? 2 : 3), ink = clampN((window.devicePixelRatio || 1) * zoom, 2, 3);
    if (cv.width !== Math.round(W * ink)) { cv.width = Math.round(W * ink); cv.height = Math.round(HH * ink); }
    const inside = interior.active && interior.ret, at = inside ? interior.ret : flight.active ? flight.pos : drive.car ? drive.car.pos : player.pos, spd = drive.car ? Math.abs(drive.car.speed || 0) : 0, flat = 1 - rise(mini.across), ease = 1 - Math.pow(0.02, dt);
    U.uFlat.value = 1 - flat * 0.97; U.uRise.value = 1 - flat * 0.97; U.uNight.value = hourNight(); U.uDetail.value = lean() ? 0 : 1; const want = flight.active ? 2600 : drive.car ? mixN(330, 640, clampN((spd - 6) / 30, 0, 1)) : 290; mini.across = mini.ready ? mixN(mini.across, want, ease) : want; mini.ready = true; U.uTall.value.set(9, 0.13);
    const pitch = mixN(0.02, drive.car ? 0.98 : 0.90, 1 - flat); mini.pitch = mixN(mini.pitch || pitch, pitch, ease); look(W, HH, at.x, at.z, mini.across, yaw, mini.pitch, 34, -0.20); sizeMarks(mini.across / W, dt, true); draw(W, HH, dpr);
    const g = cv.getContext("2d"), t = performance.now() / 1000; g.setTransform(ink, 0, 0, ink, 0, 0); g.clearRect(0, 0, W, HH); const list = [], R = mini.across * 1.5;
    for (const f of K.main.concat(yours())) { if (f.mark && !(f.icon === "station" || f.icon === "plaza" || f.id === "home") || f.icon === "parking") continue; if (Math.abs(f.x - at.x) < R && Math.abs(f.z - at.z) < R) { const p = onMap(f.x, f.z); if (p[2] < 1 && p[0] > 12 && p[0] < W - 12 && p[1] > 26 && p[1] < HH - 2) list.push([f, p]); } }
    const nx = Math.sin(yaw), ny = -Math.cos(yaw), e = Math.min((W / 2 - 14) / Math.max(1e-4, Math.abs(nx)), (HH / 2 - 14) / Math.max(1e-4, Math.abs(ny))), qx = W / 2 + nx * e, qy = HH / 2 + ny * e; list.sort((a, b) => b[0].prio - a[0].prio); const put = [[qx, qy + 14]]; if (nav.waypoint) put.push([22, 34], [54, 34]); for (const [f, p] of list) { if (put.length > 11 || put.some(q => Math.abs(q[0] - p[0]) < 25 && Math.abs(q[1] - p[1]) < 23)) continue; put.push(p); } for (const [f, p] of list.filter(q => put.includes(q[1])).sort((a, b) => a[1][1] - b[1][1])) token(g, f, p[0], p[1], 27, 1, true);
    police(g, Math.floor(clock * 3.2) % 2 === 0); story2d(g, true); const m = 14, hold = p => [clampN(p[0], m, W - m), clampN(p[1], m + 10, HH - m)];
    if (nav.waypoint) { let p = onMap(nav.waypoint.x, nav.waypoint.z); if (p[2] > 1) p = [W - p[0], HH + 99]; const q = hold(p); if (Math.abs(q[0] - p[0]) + Math.abs(q[1] - p[1]) < 1) pinAt(g, p[0], p[1], 0.82, 0, t); else { g.fillStyle = "#ff4a7f"; g.strokeStyle = "#fff"; g.lineWidth = 2.4; g.beginPath(); g.arc(q[0], q[1], 6.5, 0, 7); g.fill(); g.stroke(); } }
    arrow(g, at.x, at.z, drive.car && !inside ? drive.car.yaw !== undefined ? drive.car.yaw : player.yaw : player.yaw + (player.mode === "walk" || inside ? 0 : 0), 0.86);
    // north, sliding round the rim, and how far there is to go
    g.fillStyle = "#1b1740"; g.beginPath(); g.arc(qx, qy, 9.5, 0, 7); g.fill(); g.fillStyle = "#fff"; g.font = "800 11px " + UI; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("N", qx, qy + 0.5);
    if (nav.waypoint && nav.route && nav.route.pts) { const pts = nav.route.pts; let d = 0; for (let k = 1; k < pts.length; k++) d += Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]); const s = d >= 1000 ? (d / 1000).toFixed(1) + " km" : Math.round(d / 10) * 10 + " m"; g.font = "800 13px " + UI; const w = g.measureText(s).width + 18; g.fillStyle = "rgba(27,23,64,.86)"; roundRect(g, 9, 9, w, 23, 11.5); g.fill(); g.fillStyle = "#fff"; g.textAlign = "left"; g.fillText(s, 18, 21); }
    if (wanted.stars) { g.strokeStyle = Math.floor(clock * 3.2) % 2 === 0 ? "rgba(255,62,72,.95)" : "rgba(52,110,255,.95)"; g.lineWidth = 7; roundRect(g, 1, 1, W - 2, HH - 2, 19); g.stroke(); }
  }

  // ---------------------------------------------------------------- the full map ---------------------------------------------------------------
  const hover = { f: null, at: 0, pin: null }; let last = 0, raf = 0, still = 0, seenAt = "", hits = [], mouse = null, wantLook = true;
  const zoomK = () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--k-zoom")) || 1, pitchFor = a => mixN(0.015, clampN(mixN(0.98, 0.62, clampN((Math.log(a) - Math.log(500)) / (Math.log(12000) - Math.log(500)), 0, 1)) + big.tilt, 0.05, 1.12), rise(a));
  function frameBig(now) {
    raf = 0; if (!nav.mapOpen || !K.ready) { hover.f = null; card(null); return; } raf = requestAnimationFrame(frameBig); const gap = legacy ? 62 : still > 90 ? 30 : 0; if (now - last < gap) return; const dt = Math.min(0.08, (now - last) / 1000 || 0.016); last = now; try { paintBig(dt); } catch (e) { fail("map frame", e); if (K.errors.length > 8) { K.dead = true; K.ready = false; document.body.classList.remove("map3d"); } }
  }
  // drawn at twice the screen or finer, within a budget of pixels; slower computers get there the moment the map stops moving
  const sharp = (W, HH) => { const d = window.devicePixelRatio || 1, full = Math.min(clampN(d, 2, 3), Math.sqrt((lean() ? 5.2e6 : 9.5e6) / (W * HH))), slow = lean() || typeof gfx === "object" && gfx.tier === "medium"; return Math.max(1, slow && still < 5 ? Math.min(full, 1.25) : full); };
  function paintBig(dt) {
    const host = document.getElementById("mapscreen"); place(); const W = host.clientWidth || innerWidth, HH = host.clientHeight || innerHeight; if (W < 10) return; insets(host); pad(dt);
    const across = mapAcross(); if (!big.init) { big.init = true; big.x = nav.mapCx; big.z = nav.mapCz; big.across = across * 1.5; big.yaw = big.toYaw; big.pitch = pitchFor(across); big.flat = mixN(0.03, 1, rise(across)); }
    const e = 1 - Math.pow(0.00003, dt), e2 = 1 - Math.pow(0.002, dt), was = [big.x, big.z, big.across, big.yaw, big.pitch, big.flat].join(); if (!drag) { big.x = mixN(big.x, nav.mapCx, e); big.z = mixN(big.z, nav.mapCz, e); } else { big.x = nav.mapCx; big.z = nav.mapCz; }
    big.across = Math.exp(mixN(Math.log(big.across), Math.log(across), e)); big.yaw = mixN(big.yaw, big.toYaw, e); big.pitch = mixN(big.pitch, pitchFor(big.across), e2); big.flat = mixN(big.flat, mixN(0.03, 1, rise(big.across)), e2); const r6 = v => Math.round(v * 1e4); const key = [r6(big.x / across), r6(big.z / across), r6(Math.log(big.across)) >> 3, r6(big.yaw) >> 2, r6(big.pitch) >> 2, r6(big.flat) >> 3, W, HH].join(); still = key === seenAt ? still + 1 : 0; seenAt = key;
    U.uFlat.value = U.uRise.value = big.flat; U.uTall.value.set(16, 0.5); U.uNight.value = 0; U.uDetail.value = 1; U.uTime.value += dt; look(W, HH, big.x, big.z, big.across, big.yaw, big.pitch, 30, 0); const wpp = big.across / W; sizeMarks(wpp, dt, false); draw(W, HH, sharp(W, HH)); paintOver(W, HH, dt);
  }
  const LABEL = f => f.mark ? (secret(f) ? "" : f.name) : f.name;
  function paintOver(W, HH, dt) { under = (x, y, w, h) => { const z = zoomK(), s = room.side; return y + h < room.top - 20 * z || y + h * 0.4 > HH - room.bot + 20 * z || !!s && x + w > s[0] && x - w < s[2] && y + h > s[1] && y - h < s[3]; }; try { paintNames(W, HH, dt); } finally { under = null; } }
  function paintNames(W, HH, dt) {
    const dpr = clampN(window.devicePixelRatio || 1, lean() ? 1.5 : 2, lean() ? 2 : 3); if (overlay.width !== Math.round(W * dpr) || overlay.height !== Math.round(HH * dpr)) { overlay.width = Math.round(W * dpr); overlay.height = Math.round(HH * dpr); } const g = ctxO, zk = clampN(zoomK(), 0.85, 1.5), A = view.across, t = performance.now() / 1000; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, HH); g.textBaseline = "middle";
    // the towns and wards, set into the page under everything else
    world.cities.forEach((c, i) => { if (A > 2600 && !(i && A > 15000)) { const b = c.bounds, p = i ? onMap((b.x0 + b.x1) / 2, b.z1 + 40) : onMap((b.x0 + b.x1) / 2 - 500, b.z1 - (b.z1 - b.z0) * 0.10); if (A > 5200 || i) words(g, c.name, p[0], p[1] + (i ? 16 * zk : 0), (i ? 16 : 34) * zk, { w: 800, ink: i ? "#33305f" : "#3b2f7a" }); } if (A < 6500) c.wards.forEach(w => { const p = onMap(w.centre[0], w.centre[1]); if (p[0] > -60 && p[0] < W + 60 && p[1] > 0 && p[1] < HH) { g.globalAlpha = clampN((6500 - A) / 900, 0, 1) * clampN((A - 500) / 500, 0.0, 0.9); words(g, w.name, p[0], p[1], 16 * zk, { w: 800, ink: "#5a4b9e", halo: "rgba(255,250,240,.7)" }); g.globalAlpha = 1; } }); });
    if (A < 2000) { const got = []; world.cities.forEach(c => { const b = c.bounds; if (view.x < b.x0 - 900 || view.x > b.x1 + 900 || view.z < b.z0 - 900 || view.z > b.z1 + 900) return; c.roads.forEach(r => { if (!r.name || r.cls !== "arterial") return; let best = null, bd = (A * 0.42) ** 2; for (let i = 1; i < r.pts.length; i++) { const q = r.pts[i], d = (q[0] - view.x) ** 2 + (q[2] - view.z) ** 2; if (d < bd) { bd = d; best = q; } } if (best) { const p = onMap(best[0], best[2]); if (!got.some(q => Math.hypot(q[0] - p[0], q[1] - p[1]) < 90)) { got.push(p); words(g, r.name, p[0], p[1], 12.5 * zk, { ink: "#b0643a" }); } } }); }); }
    // icons: the most useful first, and none on top of another
    const flatNow = big.flat < 0.42, stands = f => f.mark && !flatNow, list = [], push = f => { if (K.filter !== "all" && f.cat !== K.filter && hover.f !== f) return; const sc = K.filter === f.cat ? f.small ? 2.2 : 5 : 1; if (A > f.upto * sc && !(hover.f === f)) return; const y = (f.y === undefined ? H(f.x, f.z) : f.y) * U.uFlat.value, p = f.mark ? project(f.x, y + (f.tall || 0) * (f.s || 1) * U.uRise.value, f.z) : project(f.x, y + (f.lift || 0) * U.uRise.value, f.z), foot = f.mark ? project(f.x, y, f.z) : p; if (p[2] < 1 && p[0] > -40 && p[0] < W + 40 && foot[1] > -20 && p[1] < HH + 60) list.push([f, p, foot]); };
    K.main.forEach(push); yours().forEach(push); const sm = K.filter === "food" || K.filter === "shops" ? 1100 : 620; if (A < sm) { const R = A * 0.9; for (let i = Math.floor((view.x - R) / 200); i <= Math.floor((view.x + R) / 200); i++) for (let j = Math.floor((view.z - R) / 200); j <= Math.floor((view.z + R) / 200); j++) (K.cells.get(i + "," + j) || []).forEach(push); }
    list.sort((a, b) => (hover.f === b[0]) - (hover.f === a[0]) || b[0].prio - a[0].prio); const boxes = [], show = []; hits = [];
    const near = clampN((2600 - A) / 2200, 0, 1), S0 = (A > 9000 ? 34 : 42 + near * 12) * zk, free = (x, y, w, h) => !boxes.some(b => Math.abs(b[0] - x) < (b[2] + w) / 2 && Math.abs(b[1] - y) < (b[3] + h) / 2);
    for (const q of list) { const [f, p, foot] = q; if (stands(f)) { const hh = Math.max(18, foot[1] - p[1]), ww = Math.max(26, (f.size || 30) * (f.s || 1) / (A / W) * 0.72); if (!free(p[0], (p[1] + foot[1]) / 2, ww * 0.6, hh * 0.8) && !f.big && hover.f !== f) { f.lab = false; } else { boxes.push([foot[0], (p[1] + foot[1]) / 2, ww, hh]); f.lab = true; } hits.push({ f, x: foot[0], y: (p[1] + foot[1]) / 2, w: ww, h: hh, top: p[1], rank: f.lab ? 1 : 0.5 }); show.push(q); continue; } const s = f.small ? S0 * 0.84 : S0, cy = p[1] - s * 0.70, gap = f.small && K.filter === "all" ? 1.9 : 1, ok = free(p[0], cy, s * 0.98 * gap, s * 1.06 * gap) || hover.f === f; f.on = ok; if (ok) { boxes.push([p[0], cy, s, s * 1.1]); } show.push(q); }
    const live = new Set(); show.sort((a, b) => a[2][1] - b[2][1]); for (const [f, p] of show) { if (stands(f)) { f.a = 0; continue; } live.add(f); f.a = clampN((f.a || 0) + (f.on ? dt * 6 : -dt * 7), 0, 1); const s0 = f.small ? S0 * 0.84 : S0; if (!f.on && f.a < 0.05 || f.a < 0.02) { if (f.small) continue; g.fillStyle = (K.icons[f.icon] || K.icon(f.icon)).body; g.strokeStyle = "#fff"; g.lineWidth = 1.6; g.beginPath(); g.arc(p[0], p[1], 4.2 * zk, 0, 7); g.fill(); g.stroke(); hits.push({ f, x: p[0], y: p[1], w: 15, h: 15, top: p[1] - 6, rank: 0.8 }); continue; } const hv = f.hv = mixN(f.hv || 0, hover.f === f ? 1 : 0, 1 - Math.pow(0.0004, dt)), s = s0 * (0.55 + 0.45 * f.a) * (1 + hv * 0.22); token(g, f.mark && secret(f) ? { icon: "unknown" } : f, p[0], p[1], s, f.a, true, f.mark && !K.seen[f.id]); hits.push({ f, x: p[0], y: p[1] - s * 0.7, w: s, h: s * 1.2, top: p[1] - s * 1.25, rank: 2 }); }
    // landmark names, and the shop names once there is room for them
    for (const [f, p, foot] of show) { const n = LABEL(f); if (!n) continue; if (stands(f) ? !f.lab : !f.on || !f.mark && A > (f.small ? 330 : 900) || hover.f === f) continue; const px = (f.big ? 15 : f.mark ? 12.5 : 12) * zk, y = (stands(f) ? foot[1] : p[1]) + 12 * zk; g.font = "700 " + px + "px " + UI; const w = g.measureText(n).width; if (!free(foot[0], y, w, px) && !f.big) continue; boxes.push([foot[0], y, w + 8, px + 6]); words(g, n, foot[0], y, px, { w: f.big ? 800 : 700 }); }
    story2d(g, false); if (nav.waypoint) { const p = onMap(nav.waypoint.x, nav.waypoint.z); pinAt(g, p[0], p[1], 1.2 * zk, 0, t); } if (player.placed) { const q = interior.active && interior.ret ? interior.ret : flight.active ? flight.pos : drive.car ? drive.car.pos : player.pos; arrow(g, q.x, q.z, player.yaw, 1.05 * zk, t * 0.7); }
    const m = mouse && performance.now() - mouse.t < 60000 && !padUsed ? mouse : null; if (!m && padUsed) { g.strokeStyle = "#1b1740"; g.lineWidth = 3; g.beginPath(); g.arc(W / 2, HH / 2, 9, 0, 7); g.stroke(); g.strokeStyle = "#fff"; g.lineWidth = 1.4; g.stroke(); }
    if (!drag) find(m || (padUsed ? { x: W / 2, y: HH / 2 } : null)); card(hover.f, W, HH); furniture(A, W);
  }
  function find(m) { let best = null, bs = -1e9; if (m) for (const h of hits) { const dx = Math.abs(h.x - m.x) - h.w / 2, dy = Math.abs(h.y - m.y) - h.h / 2; if (dx > 5 || dy > 5) continue; const s = h.rank * 100 + (hover.f === h.f ? 30 : 0) - Math.hypot(h.x - m.x, h.y - m.y); if (s > bs) { bs = s; best = h; } } hover.hit = best; if ((best && best.f) !== hover.f) { hover.f = best ? best.f : null; hover.at = performance.now(); overlay.style.cursor = best ? "pointer" : ""; } }

  // ---- the card that says what a place is
  let cardEl = null, cardFor = null; const far1 = d => d >= 1000 ? (d / 1000).toFixed(1) + " km" : Math.round(d / 10) * 10 + " m";
  function describe(f) {
    const hid = secret(f), seen = !f.mark || K.seen[f.id], st = !f.mark && nearestStation(f.x, f.z), at = player.placed ? (interior.active && interior.ret || player.pos) : null, o = { icon: hid ? "unknown" : f.icon, name: hid ? "Undiscovered" : f.name, sort: hid ? "Somewhere worth finding" : f.sort, jp: f.jp || "", sells: hid ? "" : f.sells || "", text: hid ? "Nobody has told you about this place yet. " + f.how : f.text || "", own: f.own || "", where: f.where || wardOf(f.x, f.z), dist: at ? far1(Math.hypot(at.x - f.x, at.z - f.z)) : "", near: st && st[1] < 420 ? Math.max(1, Math.round(st[1] / 78)) + " min walk from " + st[0].name : "", todo: f.mark && !seen && !hid ? "Not visited yet. " + f.how : "", done: !!(f.mark && seen), go: hid ? "" : f.open || f.shop ? "in" : f.small ? "out" : "" };
    if (f.shop && f.shop.brand !== "police" && f.shop.brand !== "capsule" && f.own) o.text = f.text; return o;
  }
  K.describe = describe;
  function card(f, W, HH) {
    if (!cardEl) return; if (!f) { if (cardFor) { cardFor = null; cardEl.classList.remove("on"); } return; }
    if (cardFor !== f) { cardFor = f; const d = describe(f), q = (c, t) => { const e = cardEl.querySelector(c); e.textContent = t; e.hidden = !t; }; const ic = cardEl.querySelector(".mc-i"); const cv = ic.firstChild, g = cv.getContext("2d"); g.clearRect(0, 0, N, N); g.drawImage(K.icon(d.icon), 0, 0); cardEl.style.setProperty("--mc", DATA.icons[d.icon].body); q(".mc-n", d.name); q(".mc-k", d.sort + (d.jp ? " · " + d.jp : "")); q(".mc-s", d.sells); q(".mc-t", d.text); q(".mc-o", d.own); q(".mc-w", [d.where, d.near].filter(Boolean).join(" · ")); q(".mc-d", d.dist); const go = cardEl.querySelector(".mc-g"); go.hidden = !d.go; go.dataset.go = d.go; go.lastChild.textContent = d.go === "in" ? "You can go inside" : "Street front only"; q(".mc-v", d.todo || (d.done ? "Visited" : "")); cardEl.classList.toggle("todo", !!d.todo); cardEl.classList.add("on"); }
    const h = hover.hit; if (!h) return; const z = zoomK(), w = cardEl.offsetWidth * z, hh = cardEl.offsetHeight * z, top = room.top; let x = h.x + h.w / 2 + 14, y = clampN(h.y - hh * 0.4, top, Math.max(top, HH - hh - room.bot)); if (x + w > W - 16) x = h.x - h.w / 2 - 14 - w; cardEl.style.transform = "translate(" + Math.round(x / z) + "px," + Math.round(y / z) + "px)";
  }

  // ---- the page round it: filters, 2D and 3D, the compass, the scale, how much of Konto is painted
  let ui = null;
  function dom() {
    const scr = document.getElementById("mapscreen"); overlay = document.createElement("canvas"); overlay.id = "map3dover"; ctxO = overlay.getContext("2d"); scr.insertBefore(overlay, scr.firstChild);
    cardEl = document.createElement("div"); cardEl.id = "mapcard"; cardEl.innerHTML = "<div class='mc-h'><i class='mc-i'><canvas width='" + N + "' height='" + N + "'></canvas></i><div><b class='mc-n'></b><span class='mc-k'></span></div></div><p class='mc-s'></p><p class='mc-t'></p><p class='mc-o'></p><div class='mc-g'><i></i><span></span></div><div class='mc-f'><span class='mc-w'></span><span class='mc-d'></span></div><div class='mc-v'></div>"; scr.appendChild(cardEl);
    const tools = document.getElementById("maptools"); ui = { mode: document.createElement("div"), north: document.createElement("button"), chips: document.createElement("div"), count: document.createElement("div") };
    ui.mode.id = "mapmode"; ui.mode.setAttribute("role", "group"); ui.mode.setAttribute("aria-label", "Map style"); ui.mode.innerHTML = Object.keys(MODES).map(k => "<button type='button' data-m='" + k + "'>" + MODES[k] + "</button>").join(""); ui.mode.title = "Auto is flat from far out and stands up as you zoom in"; ui.mode.addEventListener("click", e => { const b = e.target.closest("button"); if (b) K.setMode(b.dataset.m); });
    ui.north.type = "button"; ui.north.id = "mapnorth"; ui.north.title = "Turn north up"; ui.north.setAttribute("aria-label", "Turn north up"); ui.north.innerHTML = "<svg viewBox='0 0 24 24' width='26' height='26' aria-hidden='true'><path d='M12 2.5 16.4 12H7.6z' fill='#ff5d73'/><path d='M12 21.5 7.6 12h8.8z' fill='currentColor' opacity='.55'/></svg>"; ui.north.addEventListener("click", () => { big.toYaw = Math.round(big.toYaw / (2 * PI)) * 2 * PI; big.tilt = 0; });
    if (tools) { tools.insertBefore(ui.north, tools.firstChild); tools.insertBefore(ui.mode, tools.firstChild); }
    ui.chips.id = "mapchips"; ui.chips.setAttribute("role", "group"); ui.chips.setAttribute("aria-label", "Show on the map"); for (const k in CATS) { const b = document.createElement("button"); b.type = "button"; b.dataset.k = k; b.textContent = CATS[k]; ui.chips.appendChild(b); } ui.chips.addEventListener("click", e => { const b = e.target.closest("button"); if (b) { K.filter = b.dataset.k; sync(); } });
    const menu = document.getElementById("mapmenu"); if (menu) menu.parentNode.insertBefore(ui.chips, menu); ui.count.id = "mapcount"; ui.count.innerHTML = "<div><b></b><span>landmarks in colour</span></div><i><u></u></i><p class='mapkey'><s class='in'></s>Go inside<s></s>Outside only</p>"; if (menu) menu.parentNode.appendChild(ui.count); sync(); input();
  }
  function sync() { if (!ui) return; ui.mode.querySelectorAll("button").forEach(b => { const on = b.dataset.m === K.mode; b.classList.toggle("on", on); b.setAttribute("aria-pressed", on); }); ui.chips.querySelectorAll("button").forEach(b => { const on = b.dataset.k === K.filter; b.classList.toggle("on", on); b.setAttribute("aria-pressed", on); }); }
  K.modeName = () => MODES[K.mode]; K.setMode = m => { if (!MODES[m]) { const k = Object.keys(MODES); m = k[(k.indexOf(K.mode) + 1) % k.length]; } K.mode = m; still = 0; try { localStorage.setItem("konto.mapmode", m); } catch (e) { /* for this visit */ } sync(); };
  const room = { top: 0, bot: 0, t: 0, side: null }; function insets(host) { const now = performance.now(); if (now - room.t < 400) return; room.t = now; const r = host.getBoundingClientRect(), a = document.getElementById("pausetabs"), b = document.getElementById("pausefoot"), z = zoomK(), q = (el, f) => { const e = el && el.getBoundingClientRect(); return e && e.height ? Math.max(0, f(e)) : 0; }; room.top = q(a, e => e.bottom - r.top) + 20 * z; room.bot = q(b, e => r.bottom - e.top) + 20 * z; const sd = document.getElementById("mapside"), sr = sd && sd.getBoundingClientRect(); room.side = sr && sr.width ? [sr.left - r.left, sr.top - r.top, sr.right - r.left, sr.bottom - r.top] : null; host.style.setProperty("--map-top", room.top / z + "px"); host.style.setProperty("--map-bot", room.bot / z + "px"); host.style.setProperty("--map-botpx", room.bot + "px"); }
  let counted = "", whereAt = 0;
  function furniture(A, W) {
    ui.north.firstChild.style.transform = "rotate(" + (big.yaw / D2R).toFixed(1) + "deg)"; const n = K.marks.filter(m => K.seen[m.id]).length, k = n + "/" + K.marks.length; if (k !== counted) { counted = k; ui.count.querySelector("b").textContent = n + " of " + K.marks.length; ui.count.querySelector("u").style.width = (n / Math.max(1, K.marks.length) * 100).toFixed(1) + "%"; }
    const now = performance.now(); if (now - whereAt < 160) return; whereAt = now; const sc = document.getElementById("mapscale"); if (sc) { const z = A / W * 100, p = Math.pow(10, Math.floor(Math.log10(z))), q = z / p, d = (q >= 5 ? 5 : q >= 2 ? 2 : 1) * p; sc.style.width = d / A * W + "px"; sc.textContent = d >= 1000 ? d / 1000 + " km" : d + " m"; }
    const wh = document.getElementById("mapwhere"); if (wh) { const p = placeAt(view.x, view.z); wh.firstChild.nodeValue = p.street || p.city; const s = wh.querySelector("small"); if (s) s.textContent = p.sub; }
  }

  // ---- mouse, touch and pad
  let drag = null, padUsed = false; const touches = new Map();
  function input() {
    const at = e => { const r = overlay.getBoundingClientRect(); return [(e.clientX - r.left) * view.w / r.width, (e.clientY - r.top) * view.h / r.height]; }, wake = () => { still = 0; padUsed = false; };
    overlay.addEventListener("contextmenu", e => e.preventDefault());
    overlay.addEventListener("pointerdown", e => { wake(); const p = at(e); touches.set(e.pointerId, p); try { overlay.setPointerCapture(e.pointerId); } catch (q) { /* fine */ } drag = { turn: e.button === 2 || e.button === 1 || e.shiftKey, x: p[0], y: p[1], moved: 0, f: hover.f, two: touches.size > 1 }; if (drag.two) { const [a, b] = [...touches.values()]; drag.gap = Math.hypot(a[0] - b[0], a[1] - b[1]); drag.zoom = nav.mapZoom; } });
    overlay.addEventListener("pointermove", e => {
      wake(); const p = at(e); mouse = { x: p[0], y: p[1], t: performance.now() }; if (!drag) return; touches.set(e.pointerId, p); if (drag.two && touches.size > 1) { const [a, b] = [...touches.values()]; window.setMapZoom(drag.zoom + Math.log(Math.hypot(a[0] - b[0], a[1] - b[1]) / drag.gap) / Math.log(1.42)); drag.moved = 99; return; }
      const dx = p[0] - drag.x, dy = p[1] - drag.y; drag.moved += Math.abs(dx) + Math.abs(dy); if (drag.turn) { big.toYaw -= dx * 0.006; big.tilt = clampN(big.tilt - dy * 0.004, -0.9, 0.5); } else if (drag.moved > 4) { const a = pick(drag.x, drag.y), b = pick(p[0], p[1]); nav.mapCx = clampN(nav.mapCx + a[0] - b[0], -800, WORLD_X + 800); nav.mapCz = clampN(nav.mapCz + a[1] - b[1], -800, WORLD_Z + 800); big.x = nav.mapCx; big.z = nav.mapCz; look(view.w, view.h, big.x, big.z, big.across, big.yaw, big.pitch, 30, 0); hover.f = null; } drag.x = p[0]; drag.y = p[1];
    });
    const up = e => { touches.delete(e.pointerId); if (!drag) return; const d = drag; drag = null; if (d.moved < 6 && !d.turn && !d.two) K.go(d.f || null, pick(d.x, d.y)); }; overlay.addEventListener("pointerup", up); overlay.addEventListener("pointercancel", e => { touches.delete(e.pointerId); drag = null; }); overlay.addEventListener("pointerleave", () => { if (!drag) mouse = null; });
    overlay.addEventListener("wheel", e => { e.preventDefault(); wake(); const p = at(e), a = pick(p[0], p[1]), was = mapAcross(); window.setMapZoom(nav.mapZoom - clampN(e.deltaY, -240, 240) * (e.deltaMode ? 0.12 : 0.0042)); const k = 1 - mapAcross() / was; nav.mapCx = clampN(nav.mapCx + (a[0] - nav.mapCx) * k, -800, WORLD_X + 800); nav.mapCz = clampN(nav.mapCz + (a[1] - nav.mapCz) * k, -800, WORLD_Z + 800); }, { passive: false });
    window.addEventListener("keydown", e => { if (!nav.mapOpen || !K.ready || /INPUT|TEXTAREA/.test(e.target && e.target.tagName)) return; if (e.code === "KeyV") K.setMode(); else if (e.code === "Comma") big.toYaw += 0.35; else if (e.code === "Period") big.toYaw -= 0.35; else if (e.code === "KeyN") { big.toYaw = 0; big.tilt = 0; } else return; still = 0; e.preventDefault(); e.stopImmediatePropagation(); }, true);
  }
  // choosing a place sets the way there: to its door if it has one, to the nearest road if not. Choosing it again takes the marker off.
  K.go = function (f, at) { const q = f ? f.door || [f.x, f.z] : snapToRoad(at[0], at[1]); if (f && nav.waypoint && Math.hypot(nav.waypoint.x - q[0], nav.waypoint.z - q[1]) < 4) { clearWaypoint(); nav.route = null; return; } nav.waypoint = { x: q[0], z: q[1] }; nav.route = null; try { updateRoute(); } catch (e) { fail("route", e); } };
  let padWas = 0; function pad(dt) { const gp = navigator.getGamepads && [...navigator.getGamepads()].find(q => q && q.connected); if (!gp) return; const dz = v => Math.abs(v || 0) < 0.18 ? 0 : v, x = dz(gp.axes[2]), y = dz(gp.axes[3]), b = gp.buttons[11] && gp.buttons[11].pressed; if (x || y || dz(gp.axes[0]) || dz(gp.axes[1])) { padUsed = true; still = 0; } big.toYaw -= x * dt * 1.9; big.tilt = clampN(big.tilt + y * dt * 0.9, -0.9, 0.5); if (b && !padWas) K.setMode(); padWas = b; }

  // ================================================================ into the game =============================================================
  // one canvas for both: it lives in the corner, and moves to the page while the map is open
  function place() { if (!K.r) return; const want = nav.mapOpen ? document.getElementById("mapscreen") : document.getElementById("minimapwrap"); if (want && canvas.parentNode !== want) { want.insertBefore(canvas, want.firstChild); sized = ""; K.lod = undefined; } }
  K.cover = () => K.ready && nav.mapOpen && !!raf;       // the page is all map: the street behind it need not be drawn
  const oldMini = window.drawMinimap, oldBig = window.drawBigMap, oldPan = window.mapPan, oldPois = window.mapPois, oldAct = window.mapAct, oldTick = window.tick;
  window.drawMinimap = function () { if (!K.ready) return oldMini.apply(this, arguments); };
  window.drawBigMap = function () { if (!K.ready) return oldBig.apply(this, arguments); still = 0; if (!raf && nav.mapOpen) { last = performance.now(); mouse = null; big.init = false; drag = null; touches.clear(); K.marks.forEach(m => { if (m.fresh) { m.paint = 0; m.fresh = false; m.to = 1; } }); raf = requestAnimationFrame(frameBig); } };
  window.mapPan = function (dx, dz) { if (!K.ready) return oldPan.apply(this, arguments); const a = mapAcross() * 0.5, c = Math.cos(big.yaw), s = Math.sin(big.yaw); nav.mapCx = clampN(nav.mapCx + (dx * c + dz * s) * a, -800, WORLD_X + 800); nav.mapCz = clampN(nav.mapCz + (-dx * s + dz * c) * a, -800, WORLD_Z + 800); };
  window.mapPois = function (across) { if (K.ready && K.feats && across === 1500 && nav.mapOpen) return K.search(); return oldPois.apply(this, arguments); };
  window.mapAct = function () { if (K.ready && hover.f) { K.go(hover.f); return; } const r = oldAct.apply(this, arguments); try { if (nav.waypoint) updateRoute(); } catch (e) { /* on the next tick */ } return r; };
  let beenT = 0, miniT = 0;
  window.tick = function (dt) {
    const r = oldTick.apply(this, arguments); try {
      const playing = player && player.placed && !title.on; if (!K.dead && typeof world === "object" && world && nav.ready) { if (jobWorld !== world && solids.length && (title.on || playing)) { job = null; start(); } if (job && !job.over) { const B = window.KONTO_PERF; work(title.on ? 10 : paused ? 14 : B && B.budget ? clampN(B.budget("map", 5), 1, 6) : 4); } }
      const d = dt || 0.016; if (K.ready && playing) { beenT += d; if (beenT > 0.5 && !paused) { beenT = 0; been(); } miniT += d; const every = lean() ? 1 / 18 : gfx.tier === "medium" ? 1 / 30 : 0; if (!nav.mapOpen && !paused && !cut.active && miniT >= every && document.body.dataset.minimap !== "off" && document.body.dataset.hud !== "off" && document.getElementById("minimap").offsetParent) { place(); U.uTime.value += miniT; drawMini(Math.min(0.1, miniT)); miniT = 0; } }
    } catch (e) { fail("frame", e); if (K.errors.length > 12) { K.dead = true; K.ready = false; document.body.classList.remove("map3d"); } } return r;
  };
  K.view = view; K.big = big; K.hover = hover; K.mini = drawMini; K.paint = paintBig; K.U = U; K.been = been;
  K.point = (x, y) => { mouse = { x, y, t: performance.now() }; padUsed = false; };
  K.report = () => ({ ready: K.ready, dead: K.dead, ms: K.built, buildings: K.blocksN, chunks: K.chunks && K.chunks.length, tris: K.r && K.r.info.render.triangles, calls: K.r && K.r.info.render.calls, geometries: K.r && K.r.info.memory.geometries, places: K.feats && K.feats.length, landmarks: K.marks.length, visited: Object.keys(K.seen).length, errors: K.errors });
})();
