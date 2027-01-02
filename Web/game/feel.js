// ---- Feel: what the hands notice ------------------------------------------------------------------------------------------------------
// The player's side of the game: how the camera follows, how the mouse and the sticks turn it, how Seiko picks up speed and stops, how a
// jump and a kerb read, and how a knock shakes the picture. konto.html asks this file for each of those (updateWalk, updateDrive, pollPad,
// initThree); everything here is frame-rate independent, so 30, 60 and 144 fps play the same.
//
//   mouse       click the game once and the mouse looks around with no button held (pointer lock). It lets go by itself whenever a menu,
//               the phone, a shop or a cutscene needs the cursor, and takes hold again afterwards. Settings > Controls > Mouse look.
//   camera      turning is instant; only the following is soft. It follows with a fixed trail (not one that grows on a slow frame, which
//               read as judder), slides in and out of walls instead of stepping, looks up at the towers, and eases when something else had it.
//   on foot     Seiko has weight: a fast start, a short stop, a turn that carries; he slides along walls at any angle.
//   sticks      a round dead zone, and a look that starts fine and speeds up while it is held.
//
// Console: FEEL.state().
(function () {
  "use strict";
  const V3 = THREE.Vector3, F = window.FEEL = { version: "1.0.0" };
  const expo = (tau, dt) => 1 - Math.exp(-dt / tau);
  const D = { mouseLook: "free", playShake: true, camZoom: 1 };
  for (const k in D) if (gameSet[k] === undefined) gameSet[k] = D[k];

  // ---- looking ---------------------------------------------------------------------------------------------------------------------------
  // lookIdle: seconds since the player last turned the camera himself. The car and the walking camera only swing round once it has been a while.
  F.lookIdle = 9;
  F.turn = function (dx, dy) {                       // mouse pixels
    const k = (gameSet.lookSens || 1) * (gun.aim > 0.5 ? 0.55 : 1);
    yaw -= dx * 0.0024 * k;
    pitch = clamp(pitch - dy * 0.0021 * k * (gameSet.invertY ? -1 : 1), -1.45, 1.1);
    if (Math.abs(dx) + Math.abs(dy) > 1) F.lookIdle = 0;
  };
  // A stick read as a circle, not two sliders: the dead zone is round and a diagonal is as quick as a straight push.
  F.stick = function (x, y, dead, power) {
    const m = Math.hypot(x, y); if (m < dead) return [0, 0];
    const s = Math.pow(Math.min(1, (m - dead) / (0.96 - dead)), power) / m;
    return [x * s, y * s];
  };
  let held = 0;
  F.padLook = function (x, y, dt) {
    const s = F.stick(x, y, 0.12, 1.7), m = Math.hypot(s[0], s[1]);
    held = m > 0.85 ? Math.min(1, held + dt / 0.45) : Math.max(0, held - dt / 0.12);
    if (m > 0.02) F.lookIdle = 0;
    const k = (1 + 0.55 * held) * (gun.aim > 0.5 ? 0.5 : 1);
    return [s[0] * k, s[1] * (1 + 0.15 * held) * (gun.aim > 0.5 ? 0.5 : 1)];
  };

  // ---- the mouse, held ------------------------------------------------------------------------------------------------------------------
  let canvas = null, had = false, wantBack = false, letGo = false, covered = false, coverT = 0, escAt = -1e9, wx = 0, wy = 0;
  F.locked = () => !!canvas && document.pointerLockElement === canvas;
  // is this a moment when the mouse belongs to the camera?
  function playing() {
    if (title.on || paused || nav.mapOpen || cut.active || phone.open || shops.inside || home.inside || !player.placed) return false;
    if (heist.stage || ski.menu || ski.mode === "run" || service.active || ex.open || ife.open || onsens.active || rob.stage === "till") return false;
    if (interior.active && (interior.card || interior.pod || interior.lift || interior.modal)) return false;
    return !document.body.classList.contains("careerdesk") && !covered;
  }
  // Panels other files put up (karaoke, a mission's results) are found by looking at what is in the middle of the screen: something you
  // could click, a fair size, and there for a moment. A message going by, or a screen fading out, does not take the mouse away.
  let coverSeen = 0;
  function lookForCover(now) {
    const el = document.elementFromPoint(innerWidth / 2, innerHeight / 2); let on = !!el && el !== canvas && !el.contains(canvas);
    if (on) {
      let top = el; while (top.parentElement && top.parentElement !== document.body && !top.parentElement.contains(canvas)) top = top.parentElement;
      const r = top.getBoundingClientRect();
      F.coverEl = (top.id || top.className || top.tagName) + "";
      on = r.width * r.height > innerWidth * innerHeight * 0.08 && +getComputedStyle(top).opacity > 0.5;
    }
    coverSeen = on ? coverSeen + 1 : 0; covered = now ? on : coverSeen >= 3;
  }
  let asking = 0;
  function take() {
    if (!canvas || !canvas.requestPointerLock || F.locked() || performance.now() - asking < 4000) return;      // one request at a time
    asking = performance.now();
    // refused: the browser wants a click first, and the next one takes it
    try { const p = canvas.requestPointerLock(); if (p && p.then) p.then(() => { asking = 0; }, () => { asking = 0; }); } catch (e) { asking = 0; }
  }
  F.attachMouse = function (el) {
    canvas = el;
    el.addEventListener("pointerdown", e => {
      if (e.pointerType === "touch" || gameSet.mouseLook !== "free") return;
      lookForCover(true); if (playing()) { wantBack = true; take(); }
    });
    document.addEventListener("mousemove", e => {
      if (!F.locked()) return;
      // some Windows mice report one huge jump when the lock is taken; no hand moves that far in a frame
      const mx = Math.abs(e.movementX) > 500 ? 0 : e.movementX, my = Math.abs(e.movementY) > 500 ? 0 : e.movementY;
      if (wheel.open) { wx = clamp(wx + mx / 70, -1, 1); wy = clamp(wy + my / 70, -1, 1); wheelPoint(wx, wy); return; }
      wx = wy = 0;
      if (playing()) F.turn(mx, my);
    });
    document.addEventListener("pointerlockchange", () => {
      if (F.locked()) { letGo = false; had = true; return; }
      if (!had) return;                               // a request that came to nothing
      had = false;
      if (letGo) { letGo = false; return; }
      // The browser keeps the Escape that frees the mouse to itself, so the press that should have paused the game never arrives.
      wantBack = true;
      if (document.hasFocus() && playing()) { escAt = performance.now(); setPaused(true); }
    });
    window.addEventListener("keydown", e => {
      if (e.code === "Escape" && performance.now() - escAt < 300) { e.stopImmediatePropagation(); e.preventDefault(); return; }
      if (wantBack && gameSet.mouseLook === "free" && !F.locked() && e.code !== "Escape") setTimeout(() => { if (playing()) take(); }, 0);
    }, true);
    // keys held when the window loses focus never send their release: he used to walk on by himself until the key was pressed again
    window.addEventListener("blur", () => { for (const k in keys) keys[k] = false; gun.aimIn = gun.fireIn = false; });
  };
  F.frame = function (dt) {
    F.lookIdle += dt;
    if (!canvas || !(wantBack || F.locked())) return;
    coverT -= dt; if (coverT <= 0) { coverT = 0.2; lookForCover(); }
    const want = gameSet.mouseLook === "free" && playing();
    if (F.locked() && !want) { letGo = true; wantBack = true; document.exitPointerLock(); }
    else if (!F.locked() && want && wantBack && document.hasFocus() && navigator.userActivation && navigator.userActivation.isActive) take();
  };
  F.zoom = function (d) { gameSet.camZoom = clamp((gameSet.camZoom || 1) * (d > 0 ? 1.1 : 0.91), 0.7, 1.6); clearTimeout(F.zoomT); F.zoomT = setTimeout(saveSettings, 800); };

  // ---- the camera that follows ------------------------------------------------------------------------------------------------------------
  const rig = { last: new V3(1e9, 0, 0), at: new V3(1e9, 0, 0), lag: new V3(), off: new V3(), dist: 0, swing: 0, side: 0, bob: 0, bobV: 0 };
  const _dir = new V3(), _way = new V3(), _piv = new V3(), _out = new V3(), _tgt = new V3();
  // The trail behind something moving at v: worked out exactly, so it is the same length at every frame rate.
  const trail = (lag, v, tau, dt) => { const e = Math.exp(-dt / tau); return lag * e - v * tau * (1 - e); };
  F.near = function (v) { if (Math.abs(camera.near - v) > v * 0.06) { camera.near = v; camera.updateProjectionMatrix(); } };
  // What is nearer than the near plane is not drawn. Walking along a shop that plane cut through the windows beside him and showed the inside
  // of the building, so it comes in until all of it (its corners, edges and middle) is clear of every wall and shopfront.
  const _c = new V3(), _r = new V3(), _u = new V3(), _f = new V3();
  F.clearNear = function (n) {
    if (typeof wallAt !== "function") return n;
    camera.updateMatrixWorld(); camera.matrixWorld.extractBasis(_r, _u, _f);
    const ty = Math.tan(camera.fov * Math.PI / 360), tx = ty * camera.aspect, o = camera.position;
    for (; n > 0.13; n *= 0.7) {
      let hit = false;
      for (let i = -1; i <= 1 && !hit; i++) for (let j = -1; j <= 1 && !hit; j++) { _c.copy(o).addScaledVector(_f, -n).addScaledVector(_r, i * tx * n).addScaledVector(_u, j * ty * n); hit = wallAt(_c.x, _c.z, 0.03, _c.y); }
      if (!hit) return n;
    }
    return 0.12;
  };
  // tgt: what to look at; o: dist, tau (trail seconds), maxTrail, side (over the right shoulder), minDist, refY (which deck it stands on)
  F.follow = function (dt, tgt, o) {
    dt = Math.max(dt, 1e-4);
    const dx = tgt.x - rig.at.x, dy = tgt.y - rig.at.y, dz = tgt.z - rig.at.z;
    const cutTo = Math.hypot(dx, dy, dz) > 90 * dt + 1.5;          // a door, a teleport: do not fly there
    if (cutTo) { rig.lag.set(0, 0, 0); rig.dist = 0; }
    else {
      rig.lag.x = trail(rig.lag.x, dx / dt, o.tau, dt); rig.lag.z = trail(rig.lag.z, dz / dt, o.tau, dt);
      const h = Math.hypot(rig.lag.x, rig.lag.z); if (h > o.maxTrail) { rig.lag.x *= o.maxTrail / h; rig.lag.z *= o.maxTrail / h; }
      rig.lag.y = clamp(trail(rig.lag.y, dy / dt, 0.09, dt), -0.5, 0.5);      // kerbs, steps and bumps are taken by the camera's knees
    }
    rig.at.copy(tgt);
    // the dip of a landing, on a spring
    rig.bobV += (-rig.bob * 190 - rig.bobV * 20) * Math.min(dt, 0.033); rig.bob += rig.bobV * Math.min(dt, 0.033);
    _dir.set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
    _piv.copy(tgt).add(rig.lag); _piv.y += rig.bob;
    // over the right shoulder, unless a wall is there: then straight behind him, or over the left
    const px = _piv.x, pz = _piv.z, over = s => { _piv.x = px + Math.cos(yaw) * s; _piv.z = pz - Math.sin(yaw) * s; }; let side = o.side || 0;
    if (side && !interior.active) for (const s of [side, side * 0.4, -side * 0.4, -side]) { over(s); if (!wallAt(_piv.x, _piv.z, 0.28, _piv.y)) { side = s; break; } }
    rig.side = cutTo || interior.active ? side : rig.side + (side - rig.side) * expo(0.1, dt); over(rig.side);
    // Beside a wall it swings out round him, as little as it takes, rather than squeezing in between him and the glass.
    _way.copy(_dir);
    if (!interior.active && o.dist > 2.6) {
      const at = a => _way.set(_dir.x * Math.cos(a) + _dir.z * Math.sin(a), _dir.y, _dir.z * Math.cos(a) - _dir.x * Math.sin(a)), get = a => cameraReach(_piv, at(a), o.dist);
      let want = 0, most = get(0) + 0.3;
      if (most < o.dist * 0.9) for (const a of [0.14, 0.28, 0.45, 0.65]) { const l = get(a), r = get(-a); if (Math.max(l, r) > most) { most = Math.max(l, r); want = l > r ? a : -a; } if (most > o.dist * 0.85) break; }
      rig.swing = cutTo ? want : rig.swing + (want - rig.swing) * expo(0.16, dt);
      at(Math.abs(rig.swing) < 0.002 ? 0 : rig.swing);
    } else rig.swing = 0;
    // Backed against a wall there is no room behind him: the camera comes in as far as the wall lets it and rises to look over him, where it
    // used to keep its distance and go through the wall.
    const free = interior.active ? Math.max(o.minDist || 0, cameraReach(_piv, _way, o.dist)) : Math.max(0.3, cameraReach(_piv, _way, o.dist)), room = o.minDist || 1.1;
    // in off a wall at once, or the camera is inside it while it eases; back out gently
    rig.dist = !rig.dist || free < rig.dist ? free : rig.dist + (free - rig.dist) * expo(0.28, dt);
    _out.copy(_piv).addScaledVector(_way, -rig.dist);
    if (!interior.active && rig.dist < room) { const y = _out.y; for (let up = (room - rig.dist) * 0.55; up > 0.05; up *= 0.6) { _out.y = y + up; if (!wallAt(_out.x, _out.z, 0.15, _out.y)) break; _out.y = y; } }
    const ground = world.surfaceY(clamp(_out.x, 0, WORLD_X), clamp(_out.z, 0, WORLD_Z), o.refY);
    if (interior.active) { _out.y = Math.min(_out.y, interior.floorY + ((interior.room && interior.room.curY) || 0) + 3.1); interiorClampCam(_out); }
    else _out.y = Math.max(_out.y, ground + 0.5);
    // Somebody else moved the camera since last frame (a car door, the end of a scene, a fall): glide over from where they left it.
    if (camPos.distanceToSquared(rig.last) > 1e-6) { rig.off.copy(camPos).sub(_out); if (cutTo && rig.off.length() > 9 || rig.off.length() > 16) rig.off.set(0, 0, 0); }
    rig.off.multiplyScalar(Math.exp(-dt / 0.14)); if (rig.off.lengthSq() < 1e-5) rig.off.set(0, 0, 0);
    camPos.copy(_out).add(rig.off); rig.last.copy(camPos);
    camera.position.copy(camPos);
    camera.lookAt(_tgt.copy(camPos).add(_dir).addScaledVector(rig.off, -1 / Math.max(1, rig.dist)));
    if (!interior.active) F.near(F.clearNear(clamp(rig.dist * 0.35, 0.2, 2)));
    return rig.dist;
  };
  F.dip = v => { rig.bobV -= v; };

  // A knock: a few smooth waves a hand could make, rather than a new random place every frame, which looked like a fault in the picture.
  const wave = (t, a, b, c) => (Math.sin(t * a) + Math.sin(t * b + 1.7) * 0.7 + Math.sin(t * c + 4.1) * 0.45) / 2.15;
  F.shake = function (k, dt) {
    if (!(k > 0.005) || gameSet.playShake === false) return;
    k = Math.min(1, k); const t = clock;
    camera.position.x += wave(t, 47, 71, 29) * k * 0.14; camera.position.y += wave(t, 53, 37, 83) * k * 0.13;
    camera.rotateZ(wave(t, 41, 59, 23) * k * 0.018); camera.rotateX(wave(t, 61, 43, 31) * k * 0.008);
  };

  F.walkCam = function (dt) {
    const a = gun.aim > 0.02 ? gun.aim : 0, run = clamp01(player.speed / 5.4);
    // with no mouse on it, the camera drifts round after him as he goes, so a street corner needs one thumb
    if (F.lookIdle > 0.9 && !F.locked() && !a && player.speed > 0.6 && player.strafe) yaw -= player.strafe * (0.35 + 0.75 * run) * Math.min(1, (F.lookIdle - 0.9) * 2) * dt;
    F.wide = lerp(F.wide || 0, run, expo(0.4, dt));
    const z = gameSet.camZoom || 1, dist = interior.active ? Math.min(3.4, 3.2 * z) : lerp(4.1, 5.3, F.wide) * z;
    // facing someone or a food stall (Z / L2), it comes in over his shoulder and round far enough that he does not stand in front of them
    const who = window.standing && standing.onFoot && (standing.regard || (standing.talk && standing.talk.partner()) || (standing.regardHeld && window.ACTS && ACTS.stall())), near = who && Math.hypot(who.x - player.pos.x, who.z - player.pos.z) < 5 && !a;
    F.face = lerp(F.face || 0, near ? 1 : 0, expo(0.22, dt)); const q = F.face;
    if (near && F.lookIdle > 0.5 && player.speed < 0.4) { let d = Math.atan2(player.pos.x - who.x, player.pos.z - who.z) + 0.42 - yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); yaw += d * expo(0.3, dt); pitch += (-0.07 - pitch) * expo(0.5, dt); if (!player.forceClip) player.targetYaw = Math.atan2(who.x - player.pos.x, who.z - player.pos.z); }
    _tgt.set(player.pos.x, player.pos.y + 1.5 + 0.1 * a, player.pos.z);
    F.follow(dt, _tgt.clone(), { dist: lerp(lerp(dist, 2.5, q), 1.45, a), tau: 0.055, maxTrail: 0.5, side: lerp(interior.active ? 0.18 : 0.3, 0.62, Math.max(a, q * 0.8)) });
    F.shake(drive.shake || 0, dt); drive.shake = (drive.shake || 0) * Math.pow(0.02, dt);
  };
  F.driveCam = function (dt, c, kind, two) {
    const v = Math.abs(c.speed || 0), size = clamp(kind.L / 4.5, 0.85, 2.3);
    // behind the car again once he has stopped looking about, and a little into the corner
    if (F.lookIdle > 0.8 && v > 2) {
      const ease = Math.min(1, (F.lookIdle - 0.8) * 1.6) * clamp01(v / 7);
      let d = c.yaw + Math.PI + (two ? 0 : clamp((c.steerRate || 0) * 0.14, -0.16, 0.16)) - yaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      yaw += d * expo(0.34, dt) * ease;
      pitch += (-0.17 - pitch) * expo(1.1, dt) * ease;
    }
    F.carWide = lerp(F.carWide || 0, clamp01(v / 30), expo(0.5, dt));
    _tgt.set(c.pos.x, c.pos.y + Math.max(1.2, (kind.H || 1.5) * 0.85), c.pos.z);
    F.follow(dt, _tgt.clone(), { dist: lerp(6.3, 8.0, F.carWide) * size * (gameSet.camZoom || 1), tau: 0.06, maxTrail: 2.2, minDist: 2.6 * size, refY: c.pos.y + 2.5 });
  };

  // ---- on foot --------------------------------------------------------------------------------------------------------------------------
  F.WALK = 1.9; F.RUN = 5.4; F.RUN_IN = 4.0;
  const vel = { x: 0, z: 0 };
  // wishX, wishZ: where he is asked to go, length 0..1. Returns this frame's step. player.speed stays the number the rest of the game reads
  // and writes (a gun held up, a scene that stops him), so a change made to it outside is taken as his speed.
  F.step = function (dt, wishX, wishZ, top) {
    let s = Math.hypot(vel.x, vel.z);
    if (Math.abs(player.speed - s) > 0.02) {
      if (s > 0.01) { vel.x *= player.speed / s; vel.z *= player.speed / s; }
      else { vel.x = Math.sin(player.yaw) * player.speed; vel.z = Math.cos(player.yaw) * player.speed; }
      s = player.speed;
    }
    const tx = wishX * top - vel.x, tz = wishZ * top - vel.z, gap = Math.hypot(tx, tz), moving = wishX || wishZ;
    const rate = player.jump > 0 ? 5 : moving ? 13 + s * 1.6 : 16 + s * 2.2;      // m/s2; in the air he mostly keeps what he had
    const k = gap > 0 ? Math.min(1, rate * dt / gap) : 0;
    const ox = vel.x, oz = vel.z;
    vel.x += tx * k; vel.z += tz * k;
    player.speed = Math.hypot(vel.x, vel.z);
    return [(ox + vel.x) * 0.5 * dt, (oz + vel.z) * 0.5 * dt];
  };
  const ANGLES = [0.26, 0.55, 0.85, 1.15, 1.4];
  // The step itself. Against a wall he goes along it, whichever way the wall runs, and a wall met square on stops him (he used to run on the spot).
  F.walk = function (dt, dx, dz) {
    const d = Math.hypot(dx, dz); if (d < 1e-6 || tryStep(dx, dz, 0.45)) return;
    const a = Math.atan2(dx, dz), x0 = player.pos.x, z0 = player.pos.z;
    if (player.jump > 0) { if (!tryStep(dx, 0, 0.45)) tryStep(0, dz, 0.45); }        // (a jump at a roof's edge is a leap: one try, game/skydive-hook.js)
    else {
      let side = 0, lo = 0;
      const go = (q, s) => tryStep(Math.sin(a + s * q) * d * Math.cos(q), Math.cos(a + s * q) * d * Math.cos(q), 0.45);
      for (const q of ANGLES) {
        for (const s of F.side < 0 ? [-1, 1] : [1, -1]) if (go(q, s)) {
          side = s; let hi = q;                                                       // then the slightest turn that clears it, so the pace is even
          for (let i = 0; i < 4; i++) { const m = (lo + hi) / 2, px = player.pos.x, pz = player.pos.z; player.pos.x = x0; player.pos.z = z0; if (go(m, s)) hi = m; else { lo = m; player.pos.x = px; player.pos.z = pz; } }
          break;
        }
        if (side) break; lo = q;
      }
      if (side) F.side = side;                                                        // the same way round next frame, or he dithers in a corner
    }
    vel.x = (player.pos.x - x0) / dt; vel.z = (player.pos.z - z0) / dt; player.speed = Math.hypot(vel.x, vel.z);
  };

  // jumping: pressed a moment early, it still counts
  const JUMP_T = 0.5, JUMP_H = 0.52;
  let asked = -9, airborne = false;
  F.jump = function () { if (player.jump > 0) asked = clock; else if (player.down <= 0) { player.jump = JUMP_T; airborne = true; } };
  F.jumpY = function (dt) {
    if (player.jump > 0) {
      player.jump = Math.max(0, player.jump - dt);
      const t = 1 - player.jump / JUMP_T; if (player.jump > 0) return 4 * JUMP_H * t * (1 - t);
    }
    if (airborne) { airborne = false; F.dip(0.55); if (pad.index >= 0) rumble(0.12, 0.2, 60); if (clock - asked < 0.16) F.jump(); asked = -9; }
    return 0;
  };
  // a kerb or a step is climbed over a few frames, not in one; on a slope, which climbs a little every frame, he is exactly on the ground
  let y0 = null, rise = 0;
  F.stepY = function (dt) {
    const y = player.pos.y, jump = y0 === null ? 0 : y - y0;
    if (Math.abs(jump) > 0.7) rise = 0; else if (Math.abs(jump) > 0.035 + player.speed * dt * 0.6) rise = clamp(rise - jump, -0.3, 0.3);
    y0 = y; rise *= Math.exp(-dt / 0.055);
    return rise;
  };

  F.state = () => ({ locked: F.locked(), playing: playing(), covered, coverEl: F.coverEl, lookIdle: +F.lookIdle.toFixed(2), dist: +rig.dist.toFixed(2), lag: rig.lag.length(), off: rig.off.length(), vel: [vel.x, vel.z], near: camera.near });
  if (typeof renderer === "object" && renderer) F.attachMouse(renderer.domElement);
  console.log("[Feel] " + F.version + " ready");
})();
