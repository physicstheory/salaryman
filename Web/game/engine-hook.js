// The game's side of the bridge to the Shigoto engine (engine/shigoto.js).
//
// konto.html builds Tōkonto procedurally and draws it itself; this file starts the engine on the same renderer,
// scene and camera, and hands it what it needs:
//   - weather: rain, wet streets and puddles, lightning and thunder over the game's own sky (F4 cycles it,
//     and it changes on its own every few minutes)
//   - physics: the game's building solids and ground around Seiko become Rapier colliders, Seiko and the car he
//     drives become kinematic bodies, and loose props (cones, bins, crates) can be knocked about
//   - streaming: any authored level placed in the world (levels/...) streams in around him
// It loads after konto.html's own script and wraps tick() so the engine steps once per game frame. If the
// engine fails to start, the game carries on exactly as before.

(function () {
  if (!window.SHIGOTO) { console.warn("[Shigoto] engine not loaded; the game runs without it"); return; }
  const S = window.shigoto = { engine: null, bridge: null, scene: null, starting: false, failed: false };
  const STATES = ["clear", "cloudy", "drizzle", "rain", "storm", "fog"];
  const _focus = new THREE.Vector3();

  async function start() {
    S.starting = true;
    S.scene = scene;
    try {
      if (S.engine) { S.engine.dispose(); S.engine = null; }
      const engine = await SHIGOTO.createEngine({ THREE, renderer, scene, camera, options: { ownsSky: false, water: false,
        // integrated graphics (GPU guard on): street prop maps at 512 px, weak chips 256, so the denser streets stay inside the video-memory budget
        propTexMax: window.GPU_GUARD && GPU_GUARD.on ? (GPU_GUARD.kind === "weak" ? 256 : 512) : 0 } });
      const bridge = new SHIGOTO.HostBridge(engine, { tile: 60, radius: 120, maxProps: 60 });
      engine.systems.push(bridge);
      bridge.solids(solids);
      if (world && world.surfaceY) bridge.ground((x, z) => world.surfaceY(x, z, 999));
      // Seiko on foot, and whatever he is driving
      bridge.proxy("seiko", "capsule", [0.32, 1.75], () => (player.placed && player.mode === "walk" && !drive.car) ? { x: player.pos.x, y: player.pos.y + 0.9, z: player.pos.z, yaw: player.yaw } : null);
      bridge.proxy("car", "box", [1.8, 1.4, 4.4], () => {
        const c = drive.car; if (!c) return null;
        return { x: c.pos.x, y: c.pos.y + 0.75, z: c.pos.z, yaw: c.yaw };
      });
      engine.weather.groundAt = (x, z) => (player.placed ? player.pos.y : world.surfaceY(x, z, 999)) + 0.02;
      // the game's post chain (fx) draws the scene into a linear HDR target and tone maps at the end
      engine.weather.linearOut = () => typeof FX_LIN !== "undefined" && FX_LIN.on.value === 1;
      engine.weather.auto = true;
      // rain detail follows the game's graphics tier
      try { engine.weather.rainEngine.setQuality(typeof gfx !== "undefined" && gfx.tier ? gfx.tier : "high"); } catch (e) { /* default */ }
      engine.weather.set(savedWeather() || "clear", true);
      engine.surfaces.autoAdopt(scene, 2);
      engine.events.on("weather", w => { try { localStorage.setItem("shigoto.weather", w); } catch (e) { /* private mode */ } });
      engine.events.on("lightning", () => { try { say && engine.weather.state === "storm" && Math.random() < 0.15 && say("Thunder rolls over " + (typeof DEST !== "undefined" && DEST.active && typeof AIR_DESTS !== "undefined" ? AIR_DESTS[DEST.active.id].name : "Tōkonto") + ".", 3); } catch (e) { /* none */ } });
      S.engine = engine; S.bridge = bridge; S.scene = scene; S._lights = null;
      dressProps(engine);
      console.log("[Shigoto] engine " + SHIGOTO.VERSION + " running under the game");
    } catch (e) {
      S.failed = true;
      console.warn("[Shigoto] the engine did not start; the game runs without it", e);
    }
    S.starting = false;
  }
  // Start the engine for the current scene now and wait for it (the persistence load does this behind the loading screen, so the first frame
  // of play does not pay for it). Safe to call more than once.
  S.start = async function () {
    if (S.failed) return null;
    while (S.starting) await new Promise(r => setTimeout(r, 30));
    if (!S.engine || S.scene !== scene) await start();
    return S.engine;
  };
  // The game's own street furniture (vending machines, aircon units) is drawn as plain boxes until the engine runs;
  // konto.html tags those meshes with userData.propSwap and here they become the engine's detailed, PBR-textured props
  // (Engine/src/world/Props.js, textures in art/props/), instanced into the same parent so they stream with the city.
  function dressProps(engine) {
    const B = engine.streamer && engine.streamer.builder;
    if (!B || !B.instanceProps) return;
    if (typeof gfx === "object" && gfx && gfx.tier === "low") return;      // low tier keeps the cheap boxes
    const found = [];
    scene.traverse(o => { if (o.userData && o.userData.propSwap && !o.userData.propSwapped) found.push(o); });
    let n = 0;
    for (const o of found) {
      try {
        const sw = o.userData.propSwap, g = B.instanceProps(sw.type, sw.items);
        (o.parent || scene).add(g);
        if (sw.items.length > 400 && o.isInstancedMesh && o.count === sw.items.length && !sw.items[0].colour && !sw.also) { ringProps(o, g, sw.items); o.userData.propSwapped = g; n += sw.items.length; continue; }
        o.visible = false; (sw.also || []).forEach(m => { m.visible = false; });
        o.userData.propSwapped = g; n += sw.items.length;
      } catch (e) { console.warn("[Shigoto] could not swap in detailed " + (o.userData.propSwap || {}).type + " props", e); }
    }
    if (n) console.log("[Shigoto] " + n + " street props drawn with the engine's detailed models");
  }
  // A city has tens of thousands of these (46,000 aircon units in Tōkonto) and every one was drawn in full, every frame, twice with shadows:
  // some sixty million triangles. Now the detailed ones are the ones near the camera, the plain boxes carry on from there, and past
  // where a unit is a pixel or two there is nothing. Both are refilled when the camera has moved far enough to matter.
  const rings = [], NEAR_M = 80, FAR_M = 650, STEP_M = 12;
  function ringProps(box, g, items) {
    const n = items.length, src = m => m.instanceMatrix.array.slice(0, n * 16);
    const X = new Float32Array(n), Z = new Float32Array(n); items.forEach((it, i) => { X[i] = it.x; Z[i] = it.z; });
    // (all parts of a unit share the one matrix)
    rings.push({ box, parts: g.children.slice(), X, Z, n, boxM: src(box), partM: src(g.children[0]), at: null, scene });
    ringTick(true);
  }
  function ringTick(force) {
    if (!rings.length || typeof camera === "undefined" || !camera) return;
    const cx = camera.position.x, cz = camera.position.z;
    for (let k = rings.length - 1; k >= 0; k--) {
      const R = rings[k]; if (R.scene !== scene) { rings.splice(k, 1); continue; }
      if (!force && R.at && (cx - R.at[0]) ** 2 + (cz - R.at[1]) ** 2 < STEP_M * STEP_M) continue;
      R.at = [cx, cz]; const N2 = NEAR_M * NEAR_M, F2 = FAR_M * FAR_M, near = []; let nb = 0; const ba = R.box.instanceMatrix.array;
      for (let i = 0; i < R.n; i++) {
        const d2 = (R.X[i] - cx) ** 2 + (R.Z[i] - cz) ** 2; if (d2 > F2) continue;
        if (d2 < N2) near.push(i); else { const o = i * 16; for (let q = 0; q < 16; q++) ba[nb * 16 + q] = R.boxM[o + q]; nb++; }
      }
      const put = (im, c) => { im.count = c; im.visible = c > 0; const a = im.instanceMatrix; a.updateRange.offset = 0; a.updateRange.count = Math.max(16, c * 16); a.needsUpdate = true; };
      put(R.box, nb);
      for (const im of R.parts) { const a = im.instanceMatrix.array; near.forEach((i, j) => { const o = i * 16; for (let q = 0; q < 16; q++) a[j * 16 + q] = R.partM[o + q]; }); put(im, near.length); }
    }
  }
  S.propRings = () => rings.map(R => ({ all: R.n, near: R.parts[0].count, far: R.box.count }));
  S.dressProps = () => S.engine && dressProps(S.engine);
  function savedWeather() { try { return localStorage.getItem("shigoto.weather"); } catch (e) { return null; } }

  // The game's sun and sky lights, dimmed by cloud. The game sets them itself (often every frame), so remember what it
  // last wrote and scale that, rather than scaling our own previous result.
  const lightBase = new WeakMap();
  // The sun and sky lights are found once every few seconds, not by walking the whole scene every frame (with the world kept resident by
  // the persistence engine the scene is far bigger than the part that is drawn).
  function skyLights() {
    const t = performance.now();
    if (!S._lights || t - S._lightsAt > 3000) {
      S._lights = []; S._lightsAt = t;
      scene.traverse(o => { if (o.isDirectionalLight || o.isHemisphereLight) S._lights.push(o); });
    }
    return S._lights;
  }
  function dimLights(cloud, flash) {
    if (!isFinite(cloud)) cloud = 0;
    if (!isFinite(flash)) flash = 0;
    // Lightning lights up the street at night; in daylight a strike a few kilometres off barely shows. At full strength in the day it
    // tripled the sky light for a third of a second, which read as the whole screen flashing for no reason.
    const sunUp = typeof sunDir === "object" && sunDir ? sunDir.y : 0;
    flash *= 0.12 + 0.88 * (1 - Math.min(1, Math.max(0, (sunUp + 0.05) / 0.3)));
    const k = 1 - cloud * 0.62;
    skyLights().forEach(o => {
      let b = lightBase.get(o);
      if (!b || Math.abs(o.intensity - b.wrote) > 1e-6) {
        // the game's own value is the base, but never a NaN or a negative one: that would turn every lit thing black for good
        b = { base: isFinite(o.intensity) && o.intensity >= 0 ? o.intensity : (b ? b.base : 1), wrote: 0 }; lightBase.set(o, b);
      }
      b.wrote = o.intensity = b.base * (o.isDirectionalLight ? k : 1 - cloud * 0.3) + flash * (o.isHemisphereLight ? 1.5 : 0);
    });
    if (scene.fog && scene.fog.isFog) {
      let b = lightBase.get(scene.fog);
      if (!b || Math.abs(scene.fog.far - b.wrote) > 1e-3) { b = { base: scene.fog.far, wrote: 0 }; lightBase.set(scene.fog, b); }
      b.wrote = scene.fog.far = b.base / (1 + S.engine.weather.cur.fog * 400);
    } else if (scene.fog && scene.fog.isFogExp2) {
      let b = lightBase.get(scene.fog);
      if (!b || Math.abs(scene.fog.density - b.wrote) > 1e-7) { b = { base: scene.fog.density, wrote: 0 }; lightBase.set(scene.fog, b); }
      b.wrote = scene.fog.density = b.base + S.engine.weather.cur.fog;
    }
  }

  const gameTick = window.tick;
  window.tick = function (dt) {
    gameTick(dt);
    if (typeof scene === "undefined" || !scene || !world || S.failed) return;
    if (scene !== S.scene && !S.starting) { start(); return; }
    ringTick();
    const e = S.engine;
    if (!e || title.on) return;
    if (drive.car) _focus.copy(drive.car.pos); else if (player.placed) _focus.copy(player.pos); else _focus.copy(camera.position);
    // indoors (the shop rooms sit far outside the island): no rain in the room
    const inside = typeof isCameraSheltered === "function" ? isCameraSheltered() : typeof interior !== "undefined" && interior.active;
    e.weather.indoors = !!inside;
    const RE = e.weather.rainEngine;
    if (RE && typeof gfx !== "undefined" && gfx.tier && RE.quality !== gfx.tier && gfx.tier !== "potato") RE.setQuality(gfx.tier);
    if (typeof cut !== "undefined" && cut.active && typeof story !== "undefined" && story.step === "intro") {
      if (!paused && dt > 0) { e.env.update(dt,camPos); e.weather.update(dt,camPos); e.surfaces.update(dt); }
    } else e.update(paused ? 0 : dt, _focus);
    if (inside) { e.weather.rain.visible = false; e.weather.splash.visible = false; }
    dimLights(e.weather.cur.cloud, e.env.flash);
    // the people get wet in the rain too (darker clothes, glossy hair and skin), but not indoors
    if (SHIGOTO.characters) SHIGOTO.characters(THREE).setWet(inside ? 0 : e.surfaces.uniforms.shWet.value);
  };

  addEventListener("keydown", ev => {
    if (ev.code !== "F4" || !S.engine) return;
    const w = S.engine.weather, next = STATES[(STATES.indexOf(w.state) + 1) % STATES.length];
    w.set(next);
    try { say("Weather: " + next, 2.5); } catch (e) { /* none */ }
    ev.preventDefault();
  });

  // for the console and cheats: shigoto.weather("storm"), shigoto.cones(), shigoto.shove(), shigoto.characters()
  S.characters = () => SHIGOTO.characters ? SHIGOTO.characters(THREE).report() : null;
  S.weather = (w, now) => S.engine && S.engine.weather.set(w, now);
  S.rain = () => S.engine && S.engine.weather.rainEngine.report();
  S.cones = (type, n) => { if (!S.bridge) return; const a = drive.car ? drive.car.pos : player.pos, yaw = drive.car ? drive.car.yaw : player.yaw;
    return S.bridge.scatter(type || "cone", a.x + Math.sin(yaw) * 9, a.z + Math.cos(yaw) * 9, n || 10, 5); };
  S.shove = () => { if (!S.engine) return; const a = drive.car ? drive.car.pos : player.pos; S.engine.physics.blast([a.x, a.y, a.z], 12, 8); };
})();
