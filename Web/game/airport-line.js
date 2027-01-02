// ---- The Airport Line (東都空港線) ---------------------------------------------------------------------------------------------------------------
// The quick way to the airport. Every station in Tōkonto lists "Tōkonto Airport" among its trains; you get on like any other, see the white
// train come over the forecourt, and step off on the platform inside Terminal 1, on the departures floor. The platform there has the trains
// back. It is a tunnel line, so there is nothing to ride through: a shot of the train, and you are there, eighteen minutes later.
// Hooks: railDestinations, railTripStart and seamless.ride / toPlatform. The train you see outside is game/airport-grounds.js.
(function () {
  "use strict";
  const M = window.AirportCity; if (!M || !M.grounds || typeof railDestinations !== "function") return;
  const NAME = "Tōkonto Airport", FARE = 540, MINUTES = 18, L = M.line = { name: NAME, trips: 0 };
  const AIR = M.stationRef = { name: NAME, airport: true };
  const capital = () => world && world.cities && world.cities[0], shop = () => M.ap && world.airports.indexOf(M.ap) >= 0 && M.ap.shop;
  const inHall = () => interior.active && interior.room && interior.room.airCity && interior.room.airStation;
  // from the city: one more train on the board of every station in the capital
  function toAirport(st) { const s = shop(); if (!s) return null; const at = (st && st.centre) || [0, 0], far = Math.hypot(at[0] - s.door[0], at[1] - s.door[1]); return { li: 0, airport: "in", name: NAME, at: s.door.slice(), kind: "commuter", ahead: far, soti: 1e9, fare: FARE, from: { name: (st && st.name) || "", at: at.slice(), s: 0 }, to: { name: NAME, at: s.door.slice(), s: 0 } }; }
  // from the airport: the capital's own stations, the nearest to the middle of it first
  function toCity(most) {
    const c = capital(), s = shop(), seen = {}, so = typeof story === "object" && story.soti; if (!c || !s) return [];
    return shops.list.filter(q => q.station && q.stationRef && (c.stations || []).indexOf(q.stationRef) >= 0 && !seen[q.name] && (seen[q.name] = 1)).sort((a, b) => (b.central ? 1 : 0) - (a.central ? 1 : 0) || Math.hypot(a.door[0] - c.centre[0], a.door[1] - c.centre[1]) - Math.hypot(b.door[0] - c.centre[0], b.door[1] - c.centre[1])).slice(0, most || 7)
      .map(q => ({ li: 0, airport: "out", shop: q, name: q.name, at: q.door.slice(), kind: "commuter", ahead: Math.hypot(q.door[0] - s.door[0], q.door[1] - s.door[1]), soti: so ? Math.hypot(q.door[0] - so.at[0], q.door[1] - so.at[1]) : 1e9, fare: FARE, from: { name: NAME, at: s.door.slice(), s: 0 }, to: { name: q.name, at: q.door.slice(), s: 0 } }));
  }
  const wrap = (o, n, f) => { const was = o[n]; if (typeof was === "function") o[n] = f(was); };
  wrap(window, "railDestinations", was => function (origin, most) {
    if ((origin && origin.airport) || (!origin && inHall())) return toCity(most);
    const out = was.apply(this, arguments), st = origin || (typeof railHome === "function" && railHome()), c = capital(); if (!st || !c || (c.stations || []).indexOf(st) < 0) return out;
    const d = toAirport(st); if (d && !out.some(q => q.airport)) { out.splice(Math.min(out.length, 2), 0, d); if (most && out.length > most) out.pop(); } return out;
  });

  // ---- the ride --------------------------------------------------------------------------------------------------------------------------------------
  const W = (x, y, z) => { const p = fromRectLocal(x, z, M.ap.cx, M.ap.cz, M.ap.yaw); return [p[0], M.ap.y + y, p[1]]; };
  function pay(d) { const S = window.seamless; if (S && S.ticket && S.ticket.d.name === d.name) { S.ticket = null; return true; } if (wallet.ic && wallet.ic.bal >= d.fare) { wallet.ic.bal -= d.fare; return true; } if (purse.yen >= d.fare) { purse.yen -= d.fare; return true; } say("Not enough for the fare: " + yenText(d.fare) + ".", 4); return false; }
  // the station he walks into at the other end, off the train
  function stepOff(s, x, z, y) { placeSeiko(new THREE.Vector3(x, y, z)); player.pos.y = y; player.obj.position.copy(player.pos); player.obj.visible = true; player.placed = true; player.speed = 0; const S = seamless; S.fromPlatform = s; S.stepKind = "commuter"; let got = false; try { got = interiorEnter(s); } finally { S.stepKind = null; if (!got) S.fromPlatform = null; } return got; }
  L.go = function (d) {
    if (!d || !d.airport || !shop() || !window.seamless || L.busy) return false; if (!pay(d)) return false;
    const into = d.airport === "in", s = into ? shop() : d.shop, c = M.ctx; L.busy = true; L.trips++; seamless.rideFare = 0;
    if (interior.active) interiorLeave(true); const p = W(0, 0.1, 333); placeSeiko(new THREE.Vector3(p[0], p[1], p[2])); player.obj.visible = false; player.speed = 0;
    if (c && c.trainSet) c.trainSet(into ? -395 : 0, 1, into ? 1 : 2, into ? 15 : 0);
    const end = () => { L.busy = false; setGameTime(gameMinutes() + MINUTES); const q = into ? W(0, 0.1, 333) : [s.door[0], world.footY ? world.footY(s.door[0], s.door[1]) : player.pos.y, s.door[1]]; stepOff(s, q[0], q[2], q[1]); say(into ? NAME + " · Terminal 1. Check-in is straight ahead, past the gates." : s.name + ". " + yenText(d.fare) + " from the airport.", 5); };
    try {
      cutPlay(into ? [{ dur: 6.2, from: { pos: W(-262, 3.2, 350), look: W(-330, 7, 312) }, to: { pos: W(-236, 4.6, 352), look: W(-120, 15, 312) }, lines: [[0.5, "", "♪ まもなく、東都空港です。 The next stop is Tōkonto Airport."]] }]
        : [{ dur: 5.6, from: { pos: W(196, 3.4, 350), look: W(140, 10, 314) }, to: { pos: W(214, 4.4, 356), look: W(262, 7, 313) }, lines: [[0.5, "", "♪ 東都中央方面、発車いたします。 The train for " + d.name + " is leaving."]] }], end);
    } catch (e) { M.errors.push("line " + e); end(); }
    return true;
  };
  wrap(window, "railTripStart", was => function (d) { if (d && d.airport && !(interior.active && interior.room && interior.room.gates)) return L.go(d); return was.apply(this, arguments); });
  L.hook = function () {                       // (seamless loads after this file)
    const S = window.seamless; if (!S || L.hooked) return; L.hooked = true;
    wrap(S, "ride", was => function (d) { return d && d.airport ? L.go(d) : was.apply(this, arguments); });
    wrap(S, "toPlatform", was => function () {
      const R = interior.room, s = interior.shop; if (!R || !R.gates || !R.gates.paid) return was.apply(this, arguments);
      let d = S.ticket && S.ticket.d; if (!d) { try { d = railDestinations(s && s.stationRef)[0]; } catch (e) { d = null; } } return d && d.airport ? L.go(d) : was.apply(this, arguments);
    });
  };
  // and for story code or the console: AirportCity.line.to("in") / .to("Tōkonto Central")
  L.to = n => L.go(n === "in" ? toAirport(typeof railHome === "function" && railHome()) : toCity(40).find(d => d.name === n) || toCity(1)[0]);
  L.list = toCity;
})();
