// The crowd: hundreds of people on the streets of Tōkonto. (Duncan, 2027-01-02: "make the city feel bustling and dense".)
//
// A person from the cast is a skeleton, four meshes and nine thousand triangles, so the street never had more than about thirty. Here only the
// few nearest are that. Everybody else is the same person boiled down: the very figure pplFigure makes (their face, clothes, coat, bag) with
// its corners gathered on to a grid, its colours read back off the card as it would be drawn, and its walk kept as a small picture of bone
// positions, so that one draw call puts one person's look in as many places as it is needed, each in their own step. As you come near one of
// them the real figure takes over in the same place, in the same step, wearing the same clothes; as you leave it goes back.
//
//   how many   by the street: every few metres of footway wants so many people, by what stands beside it (shops, offices, flats, houses), how
//              near a station it is, the hour and the weather
//   where      they keep to the footways and crossings (pedNet, as everyone does), on the left as people do here, in ones, twos and threes,
//              round each other and round you, toward the busier streets; they stop to look at a window or a phone, and go in and out of doors
//   coming     nobody appears or vanishes in front of you: people come out of doors, or round the edge of what is drawn
//
// API: CROWD.count(x, z, r) how many people are about, CROWD.report(). Off: ?crowd=0. Test: node Game/tools/crowd-test.mjs
"use strict";
(function () {
  const CR = window.CROWD = { version: "1.0.0", on: !/[?&]crowd=0\b/.test(location.search), list: [], looks: [], full: 0, k: 1, stats: { looks: 0, lookMs: 0, met: 0, doors: 0, far: 0 } };
  if (!CR.on || typeof THREE === "undefined" || typeof pplFigure !== "function") { CR.on = false; CR.tick = () => {}; CR.count = () => 0; CR.adopt = () => false; CR.hide = () => {}; CR.alarm = () => {}; return; }
  const V3 = THREE.Vector3, clamp1 = v => v < 0 ? 0 : v > 1 ? 1 : v, rand = (a, b) => a + Math.random() * (b - a), TAU = Math.PI * 2;
  const TIER = { low: { n: 70, R: 110, full: 4, looks: 10, mid: 22 }, medium: { n: 220, R: 170, full: 9, looks: 24, mid: 40 }, high: { n: 460, R: 220, full: 22, looks: 40, mid: 55 }, ultra: { n: 680, R: 280, full: 24, looks: 56, mid: 75 } };
  const set_ = () => {
    const t = Object.assign({}, TIER[gfx.tier] || TIER.low), M = typeof pcMode === "function" && pcMode();
    if (M && M.tier === "low" || (typeof perf === "object" && perf.potato)) { t.n = Math.min(t.n, 60); t.full = 4; t.looks = 10; t.R = 110; t.mid = 20; }
    if (window.GPU_GUARD && GPU_GUARD.legacy) { t.n = Math.min(t.n, 80); t.full = Math.min(t.full, 5); t.looks = Math.min(t.looks, 12); }
    if (typeof traffic === "object" && traffic.lean) t.n = Math.round(t.n * 0.6);
    return t;
  };

  // ================================================================ a look, boiled down
  // ---- its colours: each corner of the mesh drawn as one dot with the figure's own material, and the dots read back
  let rt = null, bakeScene = null, bakeCam = null; const DOT = 128;
  const twins = new Map();                    // material -> the same one, drawing dots
  function dotted(m) {
    if (twins.has(m)) return twins.get(m);
    const b = m.clone(); b.skinning = false; b.morphTargets = false; b.transparent = false; b.blending = THREE.NoBlending; b.depthTest = false; b.depthWrite = false; b.fog = false; b.toneMapped = false; b.side = THREE.DoubleSide; b.extensions = Object.assign({}, m.extensions);
    b.defines = Object.assign({}, m.defines, { CLAY_OFF: "" });
    b.onBeforeCompile = (sh, r) => {
      if (m.onBeforeCompile) m.onBeforeCompile(sh, r);
      const v = sh.vertexShader, k = v.lastIndexOf("}"); sh.vertexShader = v.slice(0, k) + "\n gl_Position = vec4( ( mod( float( gl_VertexID ), " + DOT + ".0 ) + 0.5 ) / " + DOT + ".0 * 2.0 - 1.0, ( floor( float( gl_VertexID ) / " + DOT + ".0 ) + 0.5 ) / " + DOT + ".0 * 2.0 - 1.0, 0.0, 1.0 ); gl_PointSize = 1.0;\n}";
      const f = sh.fragmentShader, j = f.lastIndexOf("}"); sh.fragmentShader = f.slice(0, j) + "\n gl_FragColor = vec4( sqrt( clamp( diffuseColor.rgb, 0.0, 1.0 ) ), diffuseColor.a );\n}";
    };
    const key = m.customProgramCacheKey ? m.customProgramCacheKey() : ""; b.customProgramCacheKey = () => key + "|dots"; twins.set(m, b); return b;
  }
  function coloursOf(mesh) {
    const n = mesh.geometry.attributes.position.count, out = new Uint8Array(DOT * DOT * 4); if (n > DOT * DOT) return null;
    if (!rt) { rt = new THREE.WebGLRenderTarget(DOT, DOT, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false, stencilBuffer: false }); bakeScene = new THREE.Scene(); bakeCam = new THREE.PerspectiveCamera(50, 1, 0.1, 50); bakeCam.position.z = 5; }
    const m = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material, b = dotted(m), g = new THREE.BufferGeometry(); Object.keys(mesh.geometry.attributes).forEach(k => g.setAttribute(k, mesh.geometry.attributes[k]));       // no index: one dot a corner
    const P = new THREE.Points(g, b); P.frustumCulled = false; bakeScene.add(P);
    const was = renderer.getRenderTarget(), auto = renderer.autoClear, sh = renderer.shadowMap.autoUpdate, xr = renderer.toneMapping, col = renderer.getClearColor(new THREE.Color()).clone(), al = renderer.getClearAlpha();
    try {
      renderer.shadowMap.autoUpdate = false; renderer.toneMapping = THREE.NoToneMapping; renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 0); renderer.autoClear = true; renderer.render(bakeScene, bakeCam); renderer.readRenderTargetPixels(rt, 0, 0, DOT, DOT, out);
    } finally { renderer.setRenderTarget(was); renderer.autoClear = auto; renderer.shadowMap.autoUpdate = sh; renderer.toneMapping = xr; renderer.setClearColor(col, al); bakeScene.remove(P); b.dispose(); twins.delete(m); }
    return out;
  }
  // ---- its shape: corners gathered on to a grid, each keeping the bones of the corner nearest its middle
  function boil(parts, cell) {
    let part = 0;          // (each piece of clothing on its own grid, so a skirt stays outside the legs under it)
    const cells = new Map(), verts = new Map(), P = [], N = [], C = [], J = [], W = [], idx = [], seen = new Set();
    for (const q of parts) {
      part++; const n = q.n, ck = new Array(n);
      for (let i = 0; i < n; i++) { const k = part + ":" + Math.round(q.p[i * 3] / cell) + "," + Math.round(q.p[i * 3 + 1] / cell) + "," + Math.round(q.p[i * 3 + 2] / cell); let c = cells.get(k); if (!c) cells.set(k, c = { id: cells.size, p: [0, 0, 0], nn: [0, 0, 0], n: 0, best: 1e9 }); for (let a = 0; a < 3; a++) { c.p[a] += q.p[i * 3 + a]; c.nn[a] += q.nr[i * 3 + a]; } c.n++; ck[i] = c; }
      q.ck = ck;
    }
    cells.forEach(c => { for (let a = 0; a < 3; a++) c.p[a] /= c.n; });
    for (const q of parts) for (let i = 0; i < q.n; i++) { const c = q.ck[i], d = (q.p[i * 3] - c.p[0]) ** 2 + (q.p[i * 3 + 1] - c.p[1]) ** 2 + (q.p[i * 3 + 2] - c.p[2]) ** 2; if (d < c.best) { c.best = d; c.j = [q.j[i * 4], q.j[i * 4 + 1], q.j[i * 4 + 2], q.j[i * 4 + 3]]; c.w = [q.w[i * 4], q.w[i * 4 + 1], q.w[i * 4 + 2], q.w[i * 4 + 3]]; } }
    for (const q of parts) for (let t = 0; t < q.ix.length; t += 3) {
      const a = q.ix[t], b = q.ix[t + 1], c = q.ix[t + 2], A = q.ck[a], B = q.ck[b], D = q.ck[c]; if (A === B || B === D || A === D) continue;
      if (q.c[a * 4 + 3] + q.c[b * 4 + 3] + q.c[c * 4 + 3] < 330) continue;            // cut away: lashes, the clear part of a card of hair
      const key = [A.id, B.id, D.id].sort((x, y) => x - y).join(); if (seen.has(key)) continue; seen.add(key);
      let r = 0, g = 0, bl = 0; for (const v of [a, b, c]) { r += q.c[v * 4]; g += q.c[v * 4 + 1]; bl += q.c[v * 4 + 2]; } r /= 765; g /= 765; bl /= 765;
      const cls = Math.round(r * 9) + "." + Math.round(g * 9) + "." + Math.round(bl * 9);
      for (const o of [A, B, D]) { const kk = o.id + "|" + cls; let v = verts.get(kk); if (v === undefined) { v = P.length / 3; verts.set(kk, v); const l = Math.hypot(o.nn[0], o.nn[1], o.nn[2]) || 1; P.push(o.p[0], o.p[1], o.p[2]); N.push(o.nn[0] / l, o.nn[1] / l, o.nn[2] / l); C.push(r * r, g * g, bl * bl); J.push(...o.j); W.push(...o.w); } idx.push(v); }
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3)); geo.setAttribute("color", new THREE.Float32BufferAttribute(C, 3)); geo.setAttribute("aBone", new THREE.Float32BufferAttribute(J, 4)); geo.setAttribute("aHold", new THREE.Float32BufferAttribute(W, 4)); geo.setIndex(idx); return geo;
  }
  const ready = o => { let ok = true; o.traverse(k => { if (!k.isMesh) return; (Array.isArray(k.material) ? k.material : [k.material]).forEach(m => { if (m && m.map && !(m.map.image && (m.map.image.width || m.map.image.videoWidth))) ok = false; }); }); return ok; };
  const CLIPS = [["walk", 30, 72], ["idle", 10, 48], ["phone", 8, 16], ["run", 30, 40]];
  function boneHook(m, bones) {
    const prev = m.onBeforeCompile, key = m.customProgramCacheKey ? m.customProgramCacheKey.call(m) : "";
    m.onBeforeCompile = (sh, r) => {
      if (prev) prev.call(m, sh, r); sh.uniforms.uBones = { value: bones };
      const calc = "mat4 cB = mat4( 0.0 ); { int cY = int( aRow + 0.5 ); for ( int q = 0; q < 4; q ++ ) { float w = aHold[ q ]; if ( w < 0.01 ) continue; int cX = int( aBone[ q ] + 0.5 ) * 3; vec4 a = texelFetch( uBones, ivec2( cX, cY ), 0 ), b = texelFetch( uBones, ivec2( cX + 1, cY ), 0 ), c = texelFetch( uBones, ivec2( cX + 2, cY ), 0 ); cB += w * mat4( a.x, b.x, c.x, 0.0, a.y, b.y, c.y, 0.0, a.z, b.z, c.z, 0.0, a.w, b.w, c.w, 1.0 ); } }\n";
      let v = sh.vertexShader.replace("#include <common>", "#include <common>\nuniform highp sampler2D uBones; attribute vec4 aBone; attribute vec4 aHold; attribute float aRow;");
      if (v.indexOf("#include <beginnormal_vertex>") >= 0 && !m.isMeshDepthMaterial) v = v.replace("#include <beginnormal_vertex>", calc + "vec3 objectNormal = mat3( cB ) * normal;").replace("#include <begin_vertex>", "vec3 transformed = ( cB * vec4( position, 1.0 ) ).xyz;");
      else v = v.replace("#include <begin_vertex>", calc + "vec3 transformed = ( cB * vec4( position, 1.0 ) ).xyz;");
      sh.vertexShader = v;
    };
    m.customProgramCacheKey = () => key + "|crowd"; return m;
  }
  // one frame's worth of work at a time: the figure; its colours and shape; its walk
  function* makeLook(style) {
    const lib = pplLib.ready; if (!lib.length) return null;
    const e = lib[(Math.random() * lib.length) | 0], seed = (Math.random() * 4294967295) >>> 0, h = 0.9 + Math.random() * 0.14, o = { seed: seed, street: true }, fig = pplFigure(e, h, o); if (!fig) return null;
    const look = { e: e, seed: seed, h: h, o: o, style: style, pool: [], used: 0, rows: {}, female: fig.female, brolly: fig.look && fig.look.brolly ? fig.look.brolly.col || "#22262e" : null };
    yield; for (let n = 0; n < 400 && !ready(fig.holder); n++) yield "wait";
    const H = fig.holder, pal = [], palKey = new Map(), parts = []; H.position.set(0, 0, 0); H.rotation.set(0, 0, 0); H.updateMatrixWorld(true);
    const meshes = []; H.traverse(k => { if (k.isSkinnedMesh && k.visible) meshes.push(k); });
    for (const k of meshes) {
      const g = k.geometry, pos = g.attributes.position, nor = g.attributes.normal, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, col = coloursOf(k); if (!col || !si) continue;
      const n = pos.count, bm = k.bindMatrix, nm = new THREE.Matrix3().getNormalMatrix(bm), a = new V3(), q = { n: n, p: new Float32Array(n * 3), nr: new Float32Array(n * 3), j: new Uint16Array(n * 4), w: new Float32Array(n * 4), c: col, ix: g.index ? g.index.array : Array.from({ length: n }, (_, i) => i) };
      const map = k.skeleton.bones.map((b, i) => { const inv = k.skeleton.boneInverses[i], key = b.uuid + "|" + inv.elements.map(v => v.toFixed(3)).join(); if (!palKey.has(key)) { palKey.set(key, pal.length); pal.push([b, inv]); } return palKey.get(key); });
      for (let i = 0; i < n; i++) {
        a.fromBufferAttribute(pos, i).applyMatrix4(bm); q.p[i * 3] = a.x; q.p[i * 3 + 1] = a.y; q.p[i * 3 + 2] = a.z; a.fromBufferAttribute(nor, i).applyMatrix3(nm).normalize(); q.nr[i * 3] = a.x; q.nr[i * 3 + 1] = a.y; q.nr[i * 3 + 2] = a.z;
        q.j[i * 4] = map[si.getX(i)]; q.j[i * 4 + 1] = map[si.getY(i)]; q.j[i * 4 + 2] = map[si.getZ(i)]; q.j[i * 4 + 3] = map[si.getW(i)]; const s = sw.getX(i) + sw.getY(i) + sw.getZ(i) + sw.getW(i) || 1; q.w[i * 4] = sw.getX(i) / s; q.w[i * 4 + 1] = sw.getY(i) / s; q.w[i * 4 + 2] = sw.getZ(i) / s; q.w[i * 4 + 3] = sw.getW(i) / s;
      }
      parts.push(q); yield;
    }
    if (!parts.length) return null;
    const unit = e.fit || 1; look.mid = boil(parts, 0.030 / unit); yield; look.far = boil(parts, 0.072 / unit); yield;
    // the walk: where every bone is, frame by frame
    const actOf = n => n === "idle" && fig.acts.breathe || fig.acts[n], stride = fig.stride || 1;
    const clips = CLIPS.filter(c => actOf(c[0])).map(c => { const clip = actOf(c[0]).getClip(), d = Math.min(clip.duration, 5), n = Math.max(1, Math.min(c[2], Math.round(d * c[1]))); return { name: c[0], d: d, n: n, v: clip.naturalSpeed ? clip.naturalSpeed * stride : 0 }; });
    const wide = pal.length * 3, rows = clips.reduce((a, c) => a + c.n, 0), data = new Float32Array(wide * rows * 4), M = new THREE.Matrix4(); let y = 0;
    for (const c of clips) {
      const act = actOf(c.name); fig.mixer.stopAllAction(); act.reset(); act.enabled = true; act.setEffectiveWeight(1); act.setEffectiveTimeScale(1); act.play(); look.rows[c.name] = { at: y, n: c.n, d: c.d, v: c.v };
      for (let f = 0; f < c.n; f++, y++) {
        act.time = c.d * f / c.n; fig.mixer.update(0); H.updateMatrixWorld(true);
        for (let b = 0; b < pal.length; b++) { M.multiplyMatrices(pal[b][0].matrixWorld, pal[b][1]); const m = M.elements, t = (y * wide + b * 3) * 4; for (let r = 0; r < 3; r++) { data[t + r * 4] = m[r]; data[t + r * 4 + 1] = m[4 + r]; data[t + r * 4 + 2] = m[8 + r]; data[t + r * 4 + 3] = m[12 + r]; } }
        if (f % 12 === 11) yield;
      }
    }
    fig.mixer.stopAllAction(); fig.clip = ""; fig.cur = null;
    const tex = look.tex = new THREE.DataTexture(data, wide, rows, THREE.RGBAFormat, THREE.FloatType); tex.minFilter = tex.magFilter = THREE.NearestFilter; tex.generateMipmaps = false; tex.needsUpdate = true;
    look.mat = new THREE.MeshStandardMaterial({ name: "crowd", vertexColors: true, roughness: 0.86, metalness: 0, side: THREE.DoubleSide, envMap: gfx.env || null, envMapIntensity: 0.3 }); look.mat.defines = Object.assign(look.mat.defines || {}, { CLAY_OFF: "" }); look.mat.userData.pbrDone = true; look.mat.userData.shDry = true;
    boneHook(look.mat, tex); look.depth = boneHook(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }), tex);
    look.pool.push(fig); return look;
  }
  function meshOf(look, lod, n) {
    const k = lod + "Mesh"; let o = look[k]; if (o && o.parent === scene && o.instanceMatrix.count >= n) return o;
    const cap = Math.max(16, Math.ceil(n * 1.5)), g = look[lod].clone(); const row = new THREE.InstancedBufferAttribute(new Float32Array(cap), 1); row.setUsage(THREE.DynamicDrawUsage); g.setAttribute("aRow", row);
    const q = new THREE.InstancedMesh(g, look.mat, cap); q.name = "crowd"; q.count = 0; q.frustumCulled = false; q.instanceMatrix.setUsage(THREE.DynamicDrawUsage); q.customDepthMaterial = look.depth; q.castShadow = lod === "mid" && gfx.tier !== "low"; q.receiveShadow = lod === "mid"; q.userData.crowd = true;
    if (o) { scene.remove(o); o.geometry.dispose(); } scene.add(q); return (look[k] = q);
  }
  function dropLook(L) { ["mid", "far"].forEach(k => { const o = L[k + "Mesh"]; if (o) { scene.remove(o); o.geometry.dispose(); } L[k].dispose(); }); L.tex.dispose(); L.mat.dispose(); L.depth.dispose(); L.pool.forEach(f => { f.mixer.stopAllAction(); if (window.NPC_LOOK && NPC_LOOK.undress) NPC_LOOK.undress(f); }); L.pool.length = 0; CR.looks.splice(CR.looks.indexOf(L), 1); }
  // what the street is wearing: the place, how warm it is, whether it rains
  function weatherOf() { try { const c = NPC_LOOK.climate(player.pos.x, player.pos.z); return { style: c.style && c.style.name || c.style || "", t: Math.round(c.temp / 7), wet: c.rain > 0.12 }; } catch (e) { return { style: "", t: 0, wet: false }; } }
  let making = null, makingT = 0, wear = "", wet = false, wearT = 0;
  function looksTick(dt, T) {
    wearT -= dt; if (wearT <= 0) { wearT = 2; const w = weatherOf(); wear = w.style + "|" + w.t + "|" + (w.wet ? "wet" : "dry"); wet = w.wet; }
    const fit = CR.looks.filter(L => L.style === wear).length;
    if (!making && (CR.looks.length < T.looks || fit < T.looks)) {
      if (CR.looks.length >= T.looks + 6 || (CR.looks.length >= T.looks && fit < T.looks)) { const old = CR.looks.find(L => L.style !== wear && !L.used); if (old) dropLook(old); else if (CR.looks.length >= T.looks + 6) return; }
      if (CR.looks.length < T.looks + 6) { making = makeLook(wear); makingT = 0; }
    }
    if (!making) return;
    const t0 = performance.now(), ms = CR.hurry ? 60 : window.KONTO_PERF && KONTO_PERF.on ? Math.max(1, KONTO_PERF.budget("crowd-looks", CR.looks.length < 12 ? 6 : 3)) : 3;
    try { for (;;) { const r = making.next(); if (r.done) { making = null; if (r.value) { CR.looks.push(r.value); CR.stats.looks++; } break; } if (r.value === "wait" || performance.now() - t0 > ms) break; } }
    catch (err) { making = null; CR.bad = (CR.bad || 0) + 1; console.warn("[Konto] crowd: a look could not be made:", err); if (CR.bad > 5) CR.on = false; }
    CR.stats.lookMs += performance.now() - t0;
  }

  // ================================================================ how busy each bit of pavement is
  const BUSY = { shop: [1.5, "shop"], office: [1.1, "work"], tower: [1.4, "work"], landmark: [1.1, "shop"], civic: [0.55, "work"], campus: [0.5, "work"], midrise: [0.8, "home"], flats: [0.45, "home"], houses: [0.13, "home"], park: [0.3, "shop"], shrine: [0.3, "shop"], parking: [0.2, "work"], factory: [0.12, "work"], shed: [0.1, "work"], wharf: [0.12, "work"] };
  const HOURS = { shop: [.12, .06, .04, .03, .04, .1, .22, .42, .6, .65, .82, .95, 1.1, 1.05, 1, 1, 1.05, 1.15, 1.25, 1.25, 1.1, .85, .55, .28], work: [.06, .04, .03, .03, .05, .12, .35, .9, 1.25, .8, .6, .75, 1.25, .95, .6, .6, .7, 1.05, 1.25, 1, .7, .5, .3, .14], home: [.1, .05, .04, .04, .07, .2, .5, .95, .85, .55, .5, .5, .6, .55, .5, .6, .75, .9, 1, .95, .75, .5, .32, .18] };
  const hour = kind => { const m = gameMinutes() / 60, h = HOURS[kind], i = Math.floor(m) % 24; return h[i] + (h[(i + 1) % 24] - h[i]) * (m - Math.floor(m)); };
  let plots = null, plotsFor = null, W = null, WK = null, Y = null, RL = null, RR = null, DX = null, DZ = null, DK = null, netN = -1, hubs = [];
  const KINDS = ["shop", "work", "home"];
  function ground() {
    if (plotsFor !== world) {
      plotsFor = world; plots = new Map(); hubs = [];
      world.cities.forEach((c, ci) => { c.plots.forEach(p => { if (!p.centre || !BUSY[p.kind]) return; const r = Math.hypot(p.size[0], p.size[1]) / 2 + 14, k0 = Math.floor((p.centre[0] - r) / 60), k1 = Math.floor((p.centre[0] + r) / 60), j0 = Math.floor((p.centre[1] - r) / 60), j1 = Math.floor((p.centre[1] + r) / 60); for (let i = k0; i <= k1; i++) for (let j = j0; j <= j1; j++) { const k = i + "," + j; (plots.get(k) || plots.set(k, []).get(k)).push(p); } });
        if (c.scramble) hubs.push([c.scramble.at[0], c.scramble.at[1], 170, 1.5]); });
      commuteStations().forEach(s => hubs.push([s.x, s.z, 130, s.capital ? 0.9 : 0.35]));
    }
    if (netN !== pedNet.x.length) { const n = netN = pedNet.x.length; W = new Float32Array(n).fill(-1); WK = new Uint8Array(n); Y = new Float32Array(n).fill(NaN); RL = new Float32Array(n).fill(-1); RR = new Float32Array(n); DX = new Float32Array(n); DZ = new Float32Array(n); DK = new Int8Array(n); CR.list.slice().forEach(gone); }
  }
  function busy(id) {
    if (W[id] >= 0) return W[id] * hourNow[WK[id]];
    const x = pedNet.x[id], z = pedNet.z[id]; let w = 0.03, kd = 2;
    for (const p of plots.get(Math.floor(x / 60) + "," + Math.floor(z / 60)) || []) { const q = toRectLocal(x, z, p.centre[0], p.centre[1], p.yaw || 0), d = Math.max(Math.abs(q[0]) - p.size[0] / 2, Math.abs(q[1]) - p.size[1] / 2); if (d > 14) continue; const b = BUSY[p.kind], v = b[0] * (d < 8 ? 1 : 0.5); if (v > w) { w = v; kd = KINDS.indexOf(b[1]); } }
    for (const h of hubs) { const d = Math.hypot(h[0] - x, h[1] - z); if (d < h[2]) { w += h[3] * (1 - d / h[2]); if (d < h[2] * 0.6) kd = 0; } }
    W[id] = w; WK[id] = kd; return w * hourNow[kd];
  }
  const hourNow = [1, 1, 1];
  const nodeY = id => { if (Y[id] !== Y[id]) Y[id] = world.footY(pedNet.x[id], pedNet.z[id]); return Y[id]; };
  // how much pavement there is either side of the line people walk, going from a to b: [left, right] in metres
  const _room = [0, 0];
  function roomAt(id) {
    if (RL[id] >= 0) return; const A = pedNet.adj[id]; RL[id] = RR[id] = 0.3; if (!A.length || A.length > 3) return;
    const e = A.find(t => t[1] < 0); if (!e) return; const x = pedNet.x[id], z = pedNet.z[id], dx = pedNet.x[e[0]] - x, dz = pedNet.z[e[0]] - z, l = Math.hypot(dx, dz) || 1, nx = dz / l, nz = -dx / l;
    for (const s of [1, -1]) { let r = 0.2; for (let o = 0.5; o <= 1.9; o += 0.35) { if (!xingWalkable(x + nx * s * (o + 0.25), z + nz * s * (o + 0.25))) break; r = o; } if (s > 0) RL[id] = r; else RR[id] = r; } DX[id] = nx; DZ[id] = nz;
  }
  function room(a, b) { roomAt(a); const dx = pedNet.x[b] - pedNet.x[a], dz = pedNet.z[b] - pedNet.z[a], same = DX[a] * dz - DZ[a] * dx >= 0; _room[0] = same ? RL[a] : RR[a]; _room[1] = same ? RR[a] : RL[a]; return _room; }
  // a door beside this bit of pavement: how far to it and which way; kept once found (0 not looked for, 1 yes, -1 none)
  const doors = new Map();
  function doorAt(id) {
    if (DK[id]) return DK[id] > 0 ? doors.get(id) : null; DK[id] = -1; if (id % 3) return null;
    const x = pedNet.x[id], z = pedNet.z[id]; let best = null, bd = 9;
    for (const p of plots.get(Math.floor(x / 60) + "," + Math.floor(z / 60)) || []) { if (!/shop|office|tower|midrise|flats|civic|campus/.test(p.kind)) continue; const dx = p.centre[0] - x, dz = p.centre[1] - z, l = Math.hypot(dx, dz) || 1; for (let d = 0.8; d < bd; d += 0.4) { const X = x + dx / l * d, Z = z + dz / l * d; if (xingRoadAt(X, Z, 0)) break; if (insideBuilding(X, Z, 0)) { bd = d; best = [x + dx / l * (d + 0.5), z + dz / l * (d + 0.5)]; break; } } }
    if (best) { DK[id] = 1; doors.set(id, best); } return best;
  }

  // ================================================================ the people
  function next(p) {
    const R = p.route; let n = R[p.ri];
    if (n === undefined) {
      const A = pedNet.adj[p.na], X = pedNet.x, Z = pedNet.z; if (!A.length) return -1; const hx = X[p.na] - X[p.prev], hz = Z[p.na] - Z[p.prev], hl = Math.hypot(hx, hz) || 1; let bs = -1e9; n = -1;
      for (const e of A) { if (e[0] === p.prev && A.length > 1) continue; const dx = X[e[0]] - X[p.na], dz = Z[e[0]] - Z[p.na], dl = Math.hypot(dx, dz) || 1, sc = (dx * hx + dz * hz) / (dl * hl) + Math.random() * (e[1] >= 0 ? 1.1 : 0.9) - (e[1] >= 0 ? 0.35 : 0) + Math.min(0.5, busy(e[0]) * 0.35); if (sc > bs) { bs = sc; n = e[0]; } }
      if (n < 0) n = p.prev; R[p.ri] = n;
    }
    p.ri++; keepTo(p, p.na, n); return n;
  }
  // which part of the pavement: the left of it, as people do, though not everyone
  function keepTo(p, a, b) { const r = room(a, b); p.latWant = Math.max(-r[0], Math.min(r[1], -r[0] * p.way + r[1] * (1 - p.way) + (p.beside || 0))); }
  function person(id, look, o) {
    const p = Object.assign({ crowd: true, look_: look, x: pedNet.x[id], z: pedNet.z[id], y: 0, yaw: 0, h: look.h, lat: 0, latWant: 0, way: clamp1(0.5 + (Math.random() + Math.random() - 0.7) * 0.75), beside: 0, sp: rand(1.1, 1.65), state: "walk", t: 0, hp: 100, moving: true, idleIn: rand(25, 120), ph: Math.random(), route: [], ri: 0, next: next, na: id, prev: id, nu: 0, crossing: null, said: 0, brol: Math.random() < 0.72 }, o || {});
    if (p.nb === undefined) { const e = pedNet.adj[id].filter(t => t[1] < 0); p.nb = (e.length ? e : pedNet.adj[id])[(Math.random() * (e.length || pedNet.adj[id].length)) | 0][0]; p.nu = Math.random() * 0.98; }
    if (p.nu > 0) p.crossing = pedNetEdgeX(p.na, p.nb) || null;
    keepTo(p, p.na, p.nb); p.lat = p.latWant; const X = pedNet.x, Z = pedNet.z, L = Math.hypot(X[p.nb] - X[p.na], Z[p.nb] - Z[p.na]) || 0.01, ux = (X[p.nb] - X[p.na]) / L, uz = (Z[p.nb] - Z[p.na]) / L;
    p.x = X[p.na] + (X[p.nb] - X[p.na]) * p.nu - uz * p.lat; p.z = Z[p.na] + (Z[p.nb] - Z[p.na]) * p.nu + ux * p.lat; if (!p.crossing && xingRoadAt(p.x, p.z, 0)) { p.x += uz * p.lat; p.z -= ux * p.lat; p.lat = 0; } p.yaw = Math.atan2(ux, uz); p.y = nodeY(p.na); look.used++; CR.list.push(p); return p;
  }
  function gone(p) { if (p.out_) return; p.out_ = true; if (p.look_) p.look_.used--; const i = CR.list.indexOf(p); if (i >= 0) CR.list.splice(i, 1); }
  const lookFor = () => { const L = CR.looks; if (!L.length) return null; let best = null, bs = 1e9; for (let k = 0; k < 5; k++) { const q = L[(Math.random() * L.length) | 0], s = q.used + (q.style === wear ? 0 : 6) + Math.random(); if (s < bs) { bs = s; best = q; } } return best; };
  // one, two or three people who belong together
  function party(id, door, most) {
    const r = Math.random(), n = door || most < 1.5 ? 1 : r < 0.62 ? 1 : r < 0.92 ? 2 : 3, L = lookFor(); if (!L) return 0;
    const a = person(id, L, door ? { nu: 0 } : {}); if (!pedNet.adj[id].length) { gone(a); return 0; }
    if (door) { a.door = { x: door[0], z: door[1], k: 1, out: true, far: Math.hypot(door[0] - a.x, door[1] - a.z) }; a.x = door[0]; a.z = door[1]; }
    if (n > 1) { a.idleIn = 1e9; a.sp = Math.min(a.sp, 1.3); a.beside = -0.38; for (let k = 1; k < n; k++) { const M = lookFor(); person(id, M, { nb: a.nb, nu: a.nu, route: a.route, sp: a.sp, way: a.way, beside: k === 1 ? 0.38 : 0.02, idleIn: 1e9 }); } keepTo(a, a.na, a.nb); }
    return n;
  }
  const CELL = 48, want = new Map(), have = new Map(), key = (x, z) => Math.floor(x / CELL) * 65536 + Math.floor(z / CELL);
  let near = [], mapT = 0, mapAt = null, total = 0, scale = 1, cold = true;
  // how many each block wants now
  function survey(at, T) {
    ground(); KINDS.forEach((k, i) => { hourNow[i] = hour(k) * (wet ? 0.72 : 1); }); near = pedNetNear(at.x, at.z, T.R, id => pedNet.adj[id].length > 0); want.clear(); total = 0;
    for (const q of near) { const w = busy(q[1]) * (q[0] < 55 ? 2.6 : q[0] < 100 ? 1.7 : 0.85), k = key(pedNet.x[q[1]], pedNet.z[q[1]]); let c = want.get(k); if (!c) want.set(k, c = { w: 0, ids: [] }); c.w += w; c.ids.push(q[1]); total += w; }
    scale = Math.min(1.1, T.n / Math.max(1, total)) * CR.k * Math.min(1, CR.looks.length / 12);
  }
  const seen = (x, z, d) => { if (d < 14) return true; camera.getWorldDirection(_d); const c = camera.position, dx = x - c.x, dz = z - c.z, l = Math.hypot(dx, dz) || 1; return (dx * _d.x + dz * _d.z) / l > 0.3; };
  const _d = new V3();
  function fill(at, T, all) {
    have.clear(); for (const p of CR.list) { const k = key(p.x, p.z); have.set(k, (have.get(k) || 0) + 1); }
    // no more than there is room for: behind you, where the street has more than it wants, some are let go
    if (!all && CR.list.length > T.n * 1.08) { let go = 6; for (const p of CR.list.slice()) { if (go <= 0) break; if (p.met || p.d < 45 || seen(p.x, p.z, p.d)) continue; const k = key(p.x, p.z), c = want.get(k); if (!c || have.get(k) > c.w * scale) { have.set(k, have.get(k) - 1); gone(p); go--; } } if (CR.list.length > T.n * 1.15) return; }
    const short = []; want.forEach((c, k) => { const d = c.w * scale - (have.get(k) || 0); if (d > 0.5) short.push([d, c]); }); if (!short.length) return;
    short.sort((a, b) => b[0] - a[0]); let made = 0; const most = all ? 2000 : 5;
    for (const q of short) {
      let d = q[0], tries = all ? 60 : 4;
      while (d > 0.5 && tries-- > 0 && made < most) {
        // the busier the spot the likelier
        const ids = q[1].ids; let id = ids[(Math.random() * ids.length) | 0]; const other = ids[(Math.random() * ids.length) | 0]; if (busy(other) > busy(id) * (0.6 + Math.random())) id = other;
        const x = pedNet.x[id], z = pedNet.z[id], r = Math.hypot(x - at.x, z - at.z); let n = 0;
        if (all ? r > 7 : r > T.R * 0.8 || (r > 22 && !seen(x, z, r))) {
          const from = CR.list.length; n = party(id, null, d);
          if (!all && r <= T.R * 0.8 && CR.list.slice(from).some(p => seen(p.x, p.z, Math.hypot(p.x - at.x, p.z - at.z)))) { CR.list.slice(from).forEach(gone); n = 0; }        // (a few steps along from there, and in view after all)
        } else if (r > 9) { const D = doorAt(id); if (D) { n = party(id, D); CR.stats.doors++; } }
        d -= n; made += n;
      }
      if (made >= most) break;
    }
  }
  // one step of one person who is only drawn
  function step(p, dt, at, T, d) {
    p.t += dt;
    if (p.door) {                                       // in or out of a door
      const D = p.door, tx = D.out ? pedNet.x[p.na] : D.x, tz = D.out ? pedNet.z[p.na] : D.z, dx = tx - p.x, dz = tz - p.z, l = Math.hypot(dx, dz), s = p.sp * dt; p.moving = true;
      if (l <= s + 0.05) { if (D.out) { p.door = null; p.lat = 0; p.nu = 0; } else gone(p); return; }
      p.x += dx / l * s; p.z += dz / l * s; turn(p, Math.atan2(dx, dz), dt); p.ph += s; return;
    }
    if (p.state === "idle") { p.moving = false; if (p.t > p.idleFor) { p.state = "walk"; p.t = 0; p.idleIn = rand(30, 140); } else { if (p.face !== undefined) turn(p, p.face, dt); p.ph += dt; return; } }
    if (p.state === "run") { if (p.t > p.runFor) { p.state = "walk"; p.sp = p.sp0; p.t = 0; } }
    else if (p.state !== "walk") { p.state = "walk"; }
    p.idleIn -= dt; const was = p.na;
    if (p.idleIn <= 0 && !p.crossing && !p.waitX && p.nu > 0.3) {
      // a look at the phone, or at a window: turned to the wall, out of the way
      p.state = "idle"; p.t = 0; p.idleFor = rand(4, 16); p.phone = Math.random() < 0.5; const D = doorAt(p.na); p.face = D && !p.phone ? Math.atan2(D[0] - p.x, D[1] - p.z) : undefined; return;
    }
    if (p.latWant !== p.lat) { const q = p.latWant - p.lat, m = 0.55 * dt; p.lat += q > m ? m : q < -m ? -m : q; }
    const x0 = p.x, z0 = p.z; p.moving = pedNetStep(p, dt); p.ph += p.moving ? Math.min(0.2, Math.hypot(p.x - x0, p.z - z0)) : dt;
    if (p.na !== was && p.idleIn < 1e8 && p.state === "walk" && Math.random() < 0.012) { const D = doorAt(p.na); if (D) p.door = { x: D[0], z: D[1] }; }
    const ya = nodeY(p.na), yb = nodeY(p.nb); p.y = p.crossing ? Math.min(ya, yb) - 0.13 * Math.min(1, Math.min(p.nu, 1 - p.nu) * 14) : ya + (yb - ya) * p.nu;
  }
  const turn = (p, want_, dt) => { const d = Math.atan2(Math.sin(want_ - p.yaw), Math.cos(want_ - p.yaw)); p.yaw += d * Math.min(1, dt * 6); };
  // round each other: whoever has someone close ahead moves over, or falls in behind
  function elbow(at) {
    const L = CR.list.filter(p => p.d < 70 && p.moving && !p.crossing && !p.door), all = L.concat(peds.list.filter(p => !p.crowd)); if (player.mode === "walk" && !drive.car) all.push({ x: player.pos.x, z: player.pos.z, me: true }); all.sort((a, b) => a.x - b.x);
    for (let i = 0; i < all.length; i++) {
      const p = all[i]; if (!p.crowd) continue; const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw);
      for (let s = -1; s <= 1; s += 2) for (let j = i + s; j >= 0 && j < all.length && Math.abs(all[j].x - p.x) < 2.2; j += s) {
        const q = all[j]; if (q.route === p.route) continue; const dx = q.x - p.x, dz = q.z - p.z, f = dx * fx + dz * fz; if (f < 0.1 || f > 2.2) continue; const a = dx * fz - dz * fx; if (Math.abs(a) > 0.62) continue;
        const r = room(p.na, p.nb); p.latWant = Math.max(-r[0], Math.min(r[1], p.lat + (a >= 0 ? 0.5 : -0.5))); break;              // (a > 0: they are to the left)
      }
    }
  }

  // ---- the real figure, for those near enough to see it ------------------------------------------------------------------------------------------------
  function meet(p) {
    const L = p.look_, t0 = performance.now(), fig = L.pool.pop() || pplFigure(L.e, L.h, L.o); if (!fig) return false;
    ["holder", "body", "mixer", "acts", "hand", "real", "female", "look", "briefcase"].forEach(k => { p[k] = fig[k]; }); p.fig = fig; p.clip = ""; p.cur = null; p.icon = null; p.met = true; p.skip = 0;
    if (p.state === "run") { p.state = "flee"; p.sp = p.sp0 || p.sp; p.fx = p.x - Math.sin(p.yaw) * 5; p.fz = p.z - Math.cos(p.yaw) * 5; }
    if (p.state === "idle") { p.idleFor = Math.max(1, p.idleFor || 2); } if (p.idleIn > 1e8) p.idleIn = 1e9;
    const clip = p.state === "idle" ? (p.phone ? "phone" : "idle") : p.state === "flee" ? "run" : p.moving ? "walk" : "idle"; p.mixer.stopAllAction(); p.y = world.footY(p.x, p.z); p.holder.position.set(p.x, p.y, p.z); p.holder.rotation.set(0, p.yaw, 0); p.holder.visible = true; scene.add(p.holder);
    pedPlay(p, clip, 0, clip === "walk" ? p.sp / WALK_SPEED : 1); const r = L.rows[clip]; if (p.cur && r) p.cur.time = frameOf(p, r, clip) / r.n * r.d; p.mixer.update(0);
    peds.list.push(p); CR.full++; CR.stats.met++; CR.stats.meetMs = Math.max(CR.stats.meetMs || 0, performance.now() - t0); return true;
  }
  function part(p) {
    if (p.look && p.look.up && window.NPC_LOOK) NPC_LOOK.umbrella(p, null);
    const i = peds.list.indexOf(p); if (i >= 0) peds.list.splice(i, 1); if (gun && gun.lock === p) gun.lock = null; scene.remove(p.holder); p.mixer.stopAllAction(); if (p.icon) p.icon.visible = false;
    const f = p.fig; f.clip = ""; f.cur = null; p.look_.pool.push(f); ["holder", "body", "mixer", "acts", "hand", "look", "fig", "cur", "clip", "briefcase"].forEach(k => { p[k] = undefined; }); p.met = false; CR.full--;
    if (p.state !== "idle") { p.state = "walk"; if (p.nb === undefined || p.nb < 0 || !pedNet.adj[p.na]) { gone(p); return; } } else p.idleFor = p.idleFor || 3;
    if (!p.route) { p.route = []; p.ri = 0; } p.next = next;
  }
  const CALM = { walk: 1, idle: 1 };
  const removeWas = window.pedRemove; window.pedRemove = function (p) { if (p && p.crowd && p.met) { p.met = false; CR.full--; gone(p); } return removeWas.apply(this, arguments); };
  // somebody the game made has gone out of reach: they walk on as one of the crowd
  CR.adopt = function (p) {
    if (!CR.on || p.crowd || p.state === "dead" || p.state === "down" || !pedNet.ready || netN !== pedNet.x.length || p.na === undefined || !(p.nb >= 0) || p.nb === p.na || !CR.looks.length) return false;
    const L = CR.looks.filter(q => q.female === p.female), q = L.length ? L[(Math.random() * L.length) | 0] : lookFor(), o = person(p.na, q, { nb: p.nb, nu: p.nu || 0, sp: Math.min(1.7, p.sp || 1.4) }); o.prev = p.prev === undefined ? p.na : p.prev; o.x = p.x; o.z = p.z; o.y = p.y; o.yaw = p.yaw; o.crossing = p.crossing || null; return true;
  };
  CR.alarm = function (at, R) { for (const p of CR.list) { if (p.met || p.door || Math.hypot(p.x - at.x, p.z - at.z) > R) continue; if (p.state !== "run") p.sp0 = p.sp; p.state = "run"; p.sp = rand(3.6, 4.6); p.t = 0; p.runFor = rand(8, 14); p.route = []; p.ri = 0; } };
  const alarmWas = window.pedAlarm; window.pedAlarm = function (at, R) { const r = alarmWas.apply(this, arguments); try { CR.alarm(at, R); } catch (e) { /* nobody about */ } return r; };
  CR.count = (x, z, r) => { let n = 0; for (const p of CR.list) if (!p.met && Math.abs(p.x - x) < r && Math.hypot(p.x - x, p.z - z) < r) n++; return n; };

  // ---- drawing -----------------------------------------------------------------------------------------------------------------------------------------------
  function frameOf(p, r, clip) { const t = clip === "walk" || clip === "run" ? p.ph / (r.v || WALK_SPEED) / (clip === "run" ? 2.6 : 1) : p.ph; return ((t / r.d + p.h * 7.3) % 1 + 1) % 1 * r.n; }
  const _m = new THREE.Matrix4(); let umb = null;
  function umbrellas() {
    if (umb && umb.parent === scene) return umb; const g = new THREE.SphereGeometry(0.52, 12, 4, 0, TAU, 0, 0.95); g.scale(1, 0.62, 1); g.translate(0, 0.52, 0);
    umb = new THREE.InstancedMesh(g, pbrMat("fabric", 0xffffff, { side: THREE.DoubleSide }), 400); umb.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(1200).fill(1), 3); umb.frustumCulled = false; umb.castShadow = false; umb.name = "crowd-umbrellas"; umb.count = 0; umb.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(umb); return umb;
  }
  const BCOL = ["#1b1e26", "#24324f", "#e9edf0", "#5a1f28", "#30443a", "#c9d6de", "#3a3a40"].map(c => new THREE.Color(c).convertSRGBToLinear());
  function draw(T) {
    const c = camera.position; camera.getWorldDirection(_d); const fx = _d.x, fy = _d.y, fz = _d.z, half = Math.cos(Math.min(1.5, (camera.fov || 60) * Math.PI / 360 * Math.hypot(1, camera.aspect || 1.7) + 0.12)); let drawn = 0;
    for (const L of CR.looks) { L.nm = L.nf = 0; } const U = wet ? umbrellas() : umb; if (U) U.count = 0;
    for (const p of CR.list) { if (p.met) continue; const d = p.cd = Math.hypot(p.x - c.x, p.y - c.y, p.z - c.z); p.show = d < 7 || ((p.x - c.x) * fx + (p.y + 0.9 - c.y) * fy + (p.z - c.z) * fz) / d > half; if (!p.show) continue; if (d < T.mid) p.look_.nm++; else p.look_.nf++; }
    for (const L of CR.looks) { if (L.nm) meshOf(L, "mid", L.nm).count = 0; else if (L.midMesh) L.midMesh.count = 0; if (L.nf) meshOf(L, "far", L.nf).count = 0; else if (L.farMesh) L.farMesh.count = 0; }
    for (const p of CR.list) {
      if (p.met || !p.show) continue; const L = p.look_, o = p.cd < T.mid ? L.midMesh : L.farMesh, i = o.count++, s = Math.sin(p.yaw), k = Math.cos(p.yaw), E = o.instanceMatrix.array, q = i * 16;
      E[q] = k; E[q + 1] = 0; E[q + 2] = -s; E[q + 3] = 0; E[q + 4] = 0; E[q + 5] = 1; E[q + 6] = 0; E[q + 7] = 0; E[q + 8] = s; E[q + 9] = 0; E[q + 10] = k; E[q + 11] = 0; E[q + 12] = p.x; E[q + 13] = p.y; E[q + 14] = p.z; E[q + 15] = 1;
      const clip = p.state === "run" ? "run" : p.state === "idle" && p.phone ? "phone" : p.moving ? "walk" : "idle", r = L.rows[clip] || L.rows.walk; o.geometry.attributes.aRow.array[i] = r.at + Math.min(r.n - 1, Math.floor(frameOf(p, r, clip))); drawn++;
      if (U && wet && p.brol && U.count < 400) { _m.makeRotationY(p.yaw); _m.setPosition(p.x + s * 0.12 - k * 0.1, p.y + 1.42 * p.h, p.z + k * 0.12 + s * 0.1); U.setMatrixAt(U.count, _m); U.setColorAt(U.count++, BCOL[Math.floor(p.way * 97) % BCOL.length]); }
    }
    for (const L of CR.looks) for (const o of [L.midMesh, L.farMesh]) { if (!o) continue; o.visible = o.count > 0; if (o.count) { o.instanceMatrix.updateRange.count = o.count * 16; o.instanceMatrix.needsUpdate = true; const a = o.geometry.attributes.aRow; a.updateRange.count = o.count; a.needsUpdate = true; } }
    if (U) { U.visible = U.count > 0; if (U.count) { U.instanceMatrix.needsUpdate = true; U.instanceColor.needsUpdate = true; } } CR.drawn = drawn;
  }
  function hide() { for (const L of CR.looks) for (const o of [L.midMesh, L.farMesh]) if (o) o.visible = false; if (umb) umb.visible = false; }

  // ---- every frame, from pedsTick ------------------------------------------------------------------------------------------------------------------------------
  let turnNo = 0, elbowT = 0, fillT = 0;
  CR.tick = function (dt, at, speed) {
    if (!CR.on || !pedNet.ready || !pplLib.ready.length || !renderer.capabilities.isWebGL2) return;
    const T = set_(), jump = !mapAt || Math.hypot(at.x - mapAt.x, at.z - mapAt.z); CR.T = T;
    looksTick(dt, T); if (CR.looks.length < 3) return;
    mapT -= dt; if (mapT <= 0 || jump === true || jump > 30) { if (jump === true || jump > 150) cold = true; survey(at, T); mapAt = { x: at.x, z: at.z }; mapT = 4; }
    for (const p of CR.list.slice()) { const d = p.d = Math.hypot(p.x - at.x, p.z - at.z); if (!p.met && d > T.R + 25) gone(p); }
    if (cold) { cold = false; fill(at, T, true); CR.list.forEach(p => { p.d = Math.hypot(p.x - at.x, p.z - at.z); }); } else { fillT -= dt; if (fillT <= 0) { fillT = 0.12; fill(at, T, false); } }
    turnNo++; let k = 0;
    for (const p of CR.list.slice()) { if (p.met || p.out_) continue; k++; const n = p.d < 90 ? 1 : 3; if ((k + turnNo) % n && n > 1) { p.dt = (p.dt || 0) + dt; continue; } const q = Math.min(0.5, dt + (p.dt || 0)); p.dt = 0; step(p, q, at, T, p.d); }
    elbowT -= dt; if (elbowT <= 0) { elbowT = 0.2; elbow(at); }
    // who is real: the nearest, no more than the card can take, one change a frame (and anyone about to be hit by your car at once)
    const reach = speed > 8 ? 34 : 26; let best = null, last = null;
    for (const p of CR.list) {
      if (p.met) { if (CALM[p.state] && p.d > 9 && (p.d > reach + 9 || CR.full >= T.full) && (!last || p.d > last.d)) last = p; }
      else if (!p.door && p.d < reach) { if (speed > 3 && p.d < 7) { p.state = p.state === "run" ? "run" : p.state; meet(p); } else if (!best || p.d < best.d) best = p; }
    }
    if (best && CR.full < T.full) meet(best); else if (best && last && last.d > best.d + 4) { part(last); meet(best); last = null; }
    if (last && (last.d > reach + 9 || CR.full > T.full)) part(last);
    draw(T);
  };
  CR.hide = hide; CR.busy = busy;
  CR.settle = function (n) { CR.hurry = true; try { const at = player.pos; for (let i = 0; i < (n || 400); i++) { looksTick(0.02, set_()); if (!making && CR.looks.length >= set_().looks) break; } } finally { CR.hurry = false; } cold = true; return CR.looks.length; };
  CR.report = () => ({ on: CR.on, people: CR.list.length, drawn: CR.drawn, real: CR.full, street: peds.list.length, looks: CR.looks.length, wants: Math.round(total * scale), all: Math.round(total), tris: CR.looks.slice(0, 6).map(L => [L.mid.index.count / 3, L.far.index.count / 3]), stats: CR.stats, wear: wear, idle: CR.list.filter(p => p.state === "idle").length, waiting: CR.list.filter(p => p.waitX).length });
  // a few looks before you first step out, behind the loading screen
  (window.PERSIST_EXTRA = window.PERSIST_EXTRA || []).push(P => { P.stage("crowd", 0.4, async ctx => { for (let i = 0; i < 400 && CR.looks.length < Math.min(12, set_().looks); i++) { if (!pplLib.ready.length) break; looksTick(0.05, set_()); await ctx.breathe(); } return { looks: CR.looks.length }; }, { label: "Filling the streets" }); });
})();
