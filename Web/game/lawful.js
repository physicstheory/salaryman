// Seiko is a law-abiding man (Duncan, 2027-01-02). He buys no weapons, he does not know how to steal a car, and he does not join the
// Kurogane-kai. What goes wrong with him happens at work: see conscience.js.
//
//   LAWFUL.on             true in the normal game. ?lawful=0 brings everything back: guns at Kanamono, hot-wiring, stolen boats, robberies and
//                         the whole Kurogane-kai path (yakuza.js). Nothing was deleted; each place asks this flag.
//   LAWFUL.tryCar(c, i)   he tries the door of somebody else's car: c is a car in the traffic, or a parked one. It is locked. That is all.
//   lockedDoorSound(kind) the sound of it: "car" (handle, latch, handle), "bike" (a chain), "boat" (a padlock), "plane" (a heavy latch)
//   LAWFUL.hire(boat)     boats at the piers are for hire by the day
//   LAWFUL.poolCar()      a SOTI pool car at the kerb, for a mission that needs a car when his own is somewhere else
// Loaded first, before the game's own script, so that its tables (stock, equipment wheel) can ask.
(function () {
  "use strict";
  const L = window.LAWFUL = { version: "1.0.0", on: !/[?&]lawful=0\b/.test(location.search), log: [] };

  // ---- the sound ---------------------------------------------------------------------------------------------------------------------------
  // Made, not recorded: short knocks of filtered noise over the ring of whatever was pulled. Each: [at, loud, noise Hz, ring Hz, ring seconds]
  const KNOCKS = {
    car:   [[0, 0.5, 1900, 310, 0.05], [0.055, 1, 900, 145, 0.09], [0.2, 0.45, 2100, 330, 0.05], [0.255, 0.9, 850, 138, 0.1], [0.42, 0.3, 2400, 360, 0.04]],
    bike:  [[0, 0.5, 3400, 1480, 0.07], [0.05, 0.4, 4100, 1910, 0.06], [0.11, 0.6, 2900, 1240, 0.09], [0.24, 0.35, 3800, 1730, 0.06], [0.29, 0.4, 3100, 1390, 0.08]],
    boat:  [[0, 0.6, 2600, 870, 0.1], [0.13, 0.9, 1500, 520, 0.12], [0.31, 0.5, 2700, 910, 0.1]],
    plane: [[0, 0.6, 1300, 210, 0.08], [0.09, 1, 520, 82, 0.2], [0.36, 0.7, 560, 88, 0.18]]
  };
  let noise = null;
  window.lockedDoorSound = function (kind) {
    L.lastSound = kind || "car";
    try {
      if (!sound.ready || !sound.ctx || !sound.master) return false;
      const ctx = sound.ctx, t0 = ctx.currentTime + 0.01, out = ctx.createGain(); out.gain.value = 0.55; out.connect(sound.master);
      if (!noise) { noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.25), ctx.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
      (KNOCKS[kind] || KNOCKS.car).forEach(k => {
        const t = t0 + k[0], src = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), g = ctx.createGain(); src.buffer = noise;
        bp.type = "bandpass"; bp.frequency.value = k[2] * (0.94 + Math.random() * 0.12); bp.Q.value = 1.1;
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(k[1], t + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);
        src.connect(bp); bp.connect(g); g.connect(out); src.start(t, Math.random() * 0.1, 0.08);
        const o = ctx.createOscillator(), r = ctx.createGain(); o.type = "triangle"; o.frequency.setValueAtTime(k[3], t); o.frequency.exponentialRampToValueAtTime(k[3] * 0.82, t + k[4]);
        r.gain.setValueAtTime(0.0001, t); r.gain.exponentialRampToValueAtTime(k[1] * 0.5, t + 0.003); r.gain.exponentialRampToValueAtTime(0.0001, t + k[4]);
        o.connect(r); r.connect(out); o.start(t); o.stop(t + k[4] + 0.02);
      });
      return true;
    } catch (e) { return false; }
  };

  // ---- somebody else's car -----------------------------------------------------------------------------------------------------------------
  const LINES = {
    car: ["(Locked. Of course it is. I wouldn't know what to do if it weren't.)", "(Locked. People learn how to do this somewhere. Not in Mizuho.)", "(It won't open. It isn't mine. Both of those are fine.)", "(Locked. What was I going to do, ask it nicely?)"],
    bike: ["(Chained. And I've never so much as picked a lunchbox lock.)", "(The lock holds. Good for whoever owns it.)"],
    driver: ["(There is somebody in there. He's looking at me. I'd look at me too.)", "(Central locking. The driver has seen my face now. Walk away.)"]
  };
  const turn = {};
  const next = k => { const a = LINES[k]; turn[k] = ((turn[k] === undefined ? -1 : turn[k]) + 1) % a.length; return a[turn[k]]; };
  L.tryCar = function (c, index) {
    if (!c || (L.until || 0) > clock) return false;
    const kind = CAR_KINDS[c.kind], at = c.at || c.pos, driven = !!c.at && !c.scenery, two = !!TWO_WHEELERS[kind.body];
    L.until = clock + 1.3;
    // he turns to the door and pulls the handle
    player.yaw = player.targetYaw = Math.atan2(at.x - player.pos.x, at.z - player.pos.z); player.speed = 0;
    if (player.clips && player.clips.trydoor) { player.forceClip = "trydoor"; L.clipOff = clock + 1.15; }
    window.lockedDoorSound(two ? "bike" : "car");
    try { rumble(0.25, 0.5, 90); } catch (e) { /* no pad */ }
    if (!(L.sayAt > clock)) { L.sayAt = clock + 5; UIKIT.toast({ app: "Seiko", title: two ? "Chained up" : "Locked", body: next(driven ? "driver" : two ? "bike" : "car"), secs: 4.5 }); }
    if (driven && window.barks && !(L.barkAt > clock)) { L.barkAt = clock + 9; barks.say("shove", { x: at.x, y: at.y + 1.1, z: at.z, female: false }, { line: "What's your problem?" }); }
    L.log.push({ t: Math.round(clock), kind: kind.name, driven: driven }); if (L.log.length > 20) L.log.shift();
    return true;
  };
  L.label = r => {
    const c = r.what === "steal" ? drive.parked[r.parked] : traffic.cars[r.car];
    return c && TWO_WHEELERS[CAR_KINDS[c.kind].body] ? "Try the bike" : "Try the door";
  };
  // is this one waiting for him (a taxi he flagged down, a Ryde he booked)? Anything else in the traffic is somebody's
  L.mine = c => !!(c && dispatch.units.some(u => (u.svc === "taxi" || u.svc === "ryde") && u.car === c));
  L.tick = function () { if (L.clipOff && clock > L.clipOff) { L.clipOff = 0; if (player.forceClip === "trydoor") player.forceClip = null; } };

  // ---- an airport barrier is a barrier -----------------------------------------------------------------------------------------------------
  L.barrier = function () {
    drive.car.speed *= -0.15; drive.shake = Math.max(drive.shake || 0, 0.35);
    if (L.gateAt > clock) return; L.gateAt = clock + 8;
    try { playCrash(4); rumble(0.6, 0.4, 160); } catch (e) { /* sound */ }
    say("Guard: “That's what the barrier is for, sir. Turn it around, please.”", 4.5);
  };

  // ---- boats for hire ----------------------------------------------------------------------------------------------------------------------
  L.BOAT_HIRE = { jetski: 6000, rib: 9000, skiff: 4500, runabout: 14000, gyosen: 18000 };
  L.hirePrice = o => L.BOAT_HIRE[o.kind] || 8000;
  L.hire = function (o, name) {
    const yen = L.hirePrice(o);
    if (purse.yen < yen) { window.lockedDoorSound("boat"); say("The " + name + " is padlocked to the pier. Hire is " + yenText(yen) + ", and he doesn't have it.", 4); return false; }
    purse.yen -= yen; notify("Wallet", "Harbour boat hire", yenText(yen) + " for the " + name + ", until you are done with it.", 6);
    return true;
  };

  // ---- a car for work ----------------------------------------------------------------------------------------------------------------------
  // (a mission that starts at the wheel used to expect him to take any car; now SOTI lends him one if his own is not about)
  L.poolCar = function () {
    if (!L.on || drive.car || drive.parked.some(p => !p.scenery && !p.rental && !TWO_WHEELERS[CAR_KINDS[p.kind].body] && Math.hypot(p.pos.x - player.pos.x, p.pos.z - player.pos.z) < 90)) return null;
    const ki = ["saloon", "sedan", "hatch"].map(n => CAR_KINDS.findIndex(k => k.name === n)).find(i => i >= 0 && traffic.pool[i]); if (ki === undefined) return null;
    const kind = CAR_KINDS[ki];
    let x = 0, z = 0, a = 0, ok = false;
    for (let d = 5; d < 40 && !ok; d += 3) for (let k = 0; k < 12 && !ok; k++) {
      a = player.yaw + k * Math.PI / 6; x = player.pos.x + Math.sin(a) * d; z = player.pos.z + Math.cos(a) * d;
      ok = [-0.45, 0, 0.45].every(q => !insideBuilding(x + Math.sin(a) * kind.L * q, z + Math.cos(a) * kind.L * q, kind.W * 0.6)) && world.sampleHeight(x, z) > 0.5 && !treeBlocks(x, z, 1.2, x, z, player.pos.y) && !carBlocks(x, z, 2.4) && !shopNear(x, z, 7) && !homeNear(x, z) && !parcelNear(x, z) && !onsenNear(x, z);          // at a door, the button would open the door
    }
    if (!ok) return null;
    const rec = { kind: ki, pos: new THREE.Vector3(x, world.surfaceY(x, z, player.pos.y) + 0.04, z), yaw: a, colour: [0.05, 0.055, 0.065], uv: [0, 0], spawned: true, pool: true };
    drive.parked.push(rec);
    notify("Messages", "SOTI motor pool", "There's a pool car at the kerb for you. The key is in it. Bring it back clean.", 7);
    return rec;
  };

  // ---- weapons -----------------------------------------------------------------------------------------------------------------------------
  // What an old save had is kept in the save, out of his hands, so that ?lawful=0 still finds it.
  L.ARMS = ["baton", "pistol", "smg", "shotgun"];
  L.stash = null;
  L.disarm = function (arms) {
    L.stash = arms || L.stash || null;
    L.ARMS.forEach(k => { wheel[k + "Owned"] = false; });
    if (L.ARMS.indexOf(wheel.equipped) >= 0) wheel.equipped = "none";
  };
  L.saveArms = now => {
    if (!L.on || !L.stash) return now;
    const o = L.stash.owned || {};
    return { ammo: L.stash.ammo || {}, owned: { baton: !!o.baton, pistol: !!o.pistol, smg: !!o.smg, shotgun: !!o.shotgun, umbrella: now.owned.umbrella }, equipped: now.equipped };
  };
  // Kanamono is the ironmonger its sign always said it was
  L.HARDWARE = [
    { name: "Hand tools", items: [
      { id: "hw_drivers", name: "Screwdriver set", price: 1980, plain: true, col: "#c8372d" }, { id: "hw_tape", name: "Tape measure", price: 780, plain: true, col: "#e8c234" },
      { id: "hw_spanner", name: "Adjustable spanner", price: 1450, plain: true, col: "#7c858e" }, { id: "hw_gloves", name: "Work gloves, pack of ten", price: 498, plain: true, col: "#e9e4d6" },
      { id: "hw_torch", name: "Pocket torch", price: 1280, plain: true, col: "#2e6ca8" }] },
    { name: "For the house", items: [
      { id: "umbrella", name: "Clear umbrella", price: 650 }, { id: "hw_bulb", name: "Light bulb", price: 360, plain: true, col: "#f2e6b8" },
      { id: "hw_shoji", name: "Shoji paper and paste", price: 890, plain: true, col: "#efe9da" }, { id: "hw_glue", name: "Wood glue", price: 420, plain: true, col: "#3f8a55" },
      { id: "hw_hooks", name: "Door hooks", price: 330, plain: true, col: "#b9823a" }] }
  ];
  console.log("[Lawful] " + L.version + (L.on ? " · no weapons, no theft, no Kurogane-kai (?lawful=0 brings them back)" : " · off"));
})();
