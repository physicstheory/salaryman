// ---- the menus: title, pause and settings ------------------------------------------------------------------------------------
// The pages are cards over the game itself, paused where you left it. Nothing else goes behind them: whatever you see there is set in
// the world. The look is art/menus.css; this file writes the pages from the game's own numbers. The map page is not touched here.
//
// Pages keep their ids and rows (PAUSE_ROWS, pauseRows), so keyboard, pad and the other modules work as before.
// Off switch: ?menus=0 (the plain list menus).
(function () {
  "use strict";
  if (/[?&]menus=0\b/.test(location.search) || !window.UIKIT) return;
  const M = window.MENUS = { version: "2.0.0" };
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const safe = (f, d) => { try { const v = f(); return v === undefined || v === null ? d : v; } catch (e) { return d; } };
  document.documentElement.classList.add("menus");

  // page: heading, line under it
  const PAGES = {
    game: ["Paused", "Tōkonto can wait a minute"], info: ["Guide", "Controls, the island and who made it"], stats: ["Stats", "How life in Tōkonto is going"],
    items: ["Briefcase", "Everything you are carrying"], phone: ["Phone", "Money, rides and deliveries"], radio: ["Radio", "What plays on the next drive"],
    settings: ["Settings", "Make it yours"]
  };
  const pages = typeof PAUSE_TABS === "object" ? PAUSE_TABS : ["map", "game", "info", "stats", "items", "phone", "radio", "settings"];

  const pauseEl = $("pause");
  document.querySelectorAll("#pausestrip .ppage").forEach(p => {
    const name = p.dataset.page, head = PAGES[name]; if (!head) return;
    const h = document.createElement("header"); h.className = "mhead"; h.innerHTML = "<h2>" + head[0] + "</h2><p>" + head[1] + "</p>";
    p.insertBefore(h, p.firstChild);
  });
  // the clock and the money, top right on every page
  const tabs = $("pausetabs");
  if (tabs) tabs.insertAdjacentHTML("beforeend", '<div id="mchips"><span id="mclock"></span><span id="mcash"></span></div>');
  function turn(name) {
    if (pauseEl) pauseEl.dataset.page = name;
    document.querySelectorAll("#pausestrip .ppage").forEach(p => p.classList.toggle("here", p.dataset.page === name));
  }
  M.turn = turn;

  // ---- the pages ---------------------------------------------------------------------------------------------------------------
  const ICON = (n, c) => '<i class="mi" style="--c:' + c + '">' + UIKIT.icon(n) + "</i>";
  const tile = (icon, col, label, value, cls) => '<div class="mtile ' + (cls || "") + '">' + ICON(icon, col) + '<span>' + label + "</span><b>" + value + "</b></div>";
  const ringOf = (v, col, label) => '<div class="mtile mring" style="--v:' + Math.round(clamp01(v) * 100) + ";--c:" + col + '"><svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="41" pathLength="100"/><circle class="v" cx="50" cy="50" r="41" pathLength="100"/></svg><b>' + Math.round(clamp01(v) * 100) + "<small>%</small></b><span>" + label + "</span></div>";
  const street = () => safe(() => nav.place.street, "") || "Tōkonto";
  const clockText = () => { const t = phoneTime(); return t.h + ":" + two(t.m); };
  // where the story is: the mission you are on, out of fifty
  const LAST = 50, mission = () => clamp(safe(() => story.m, 1) || 1, 1, LAST + 1);
  const missionName = () => safe(() => STORY_TITLES[mission()], "") || "Salary Man";
  const plain = h => { const d = document.createElement("template"); d.innerHTML = String(h || ""); return d.content.textContent; };

  const FILL = {
    game() {
      const m = mission(), ob = safe(() => story.obj && !story.obj.done ? story.obj : null, null), wantedNow = safe(() => wanted.stars, 0);
      const how = player.mode === "walk" ? "On foot" : drive.car ? CAR_KINDS[drive.car.kind].name : "Free camera";
      $("pgamelive").innerHTML =
        '<div class="mnow"><p>' + (m > LAST ? "The story is finished" : "Mission " + m + " of " + LAST) + "</p><h3>" + esc(missionName()) + "</h3>" + (ob ? "<p class='mdo'>" + UIKIT.icon("flag") + "<span>" + esc(plain(ob.text)) + "</span></p>" : "") +
        '<div class="mprog"><i style="width:' + Math.max(2, Math.min(100, (m - 1) / LAST * 100)) + '%"></i></div></div>' +
        '<div class="mgrid two">' + tile("pin", "#18b7b0", how, esc(street())) + tile("shield", wantedNow ? "#e5392f" : "#2f6bff", "Police", wantedNow ? wantedNow + (wantedNow === 1 ? " star" : " stars") : "Not wanted") + "</div>";
    },
    stats() {
      const rec = safe(() => record.arrests, 0), m = mission();
      $("pstats").innerHTML =
        '<div class="mtile mwide"><span>On you</span><b>' + yenText(purse.yen) + "</b></div>" + ringOf(vitals.health, "#5fe08d", "Health") + ringOf(vitals.stress, "#ffb347", "Stress") +
        (window.RISE ? safe(() => RISE.card(), "") : "") +
        '<div class="mtile mwide mstory"><span>Story' + (window.conscience && safe(() => story.m, 1) >= 2 ? '<em style="--c:' + conscience.colour() + '">State of mind: ' + esc(conscience.name()) + '</em>' : "") + '</span><b>' + esc(missionName()) + '</b><div class="mprog"><i style="width:' + Math.max(2, Math.min(100, (m - 1) / LAST * 100)) + '%"></i></div></div>' +
        tile("star", "#ff9f2e", "Awake for", hm(vitals.awake || 0)) + tile("pin", "#18b7b0", "Where", esc(street())) +
        tile("car", "#2f6bff", "Cars owned", garage.cars.length) + tile("bag", "#ff5fa2", "Things bought", shops.basket.length) + tile("photo", "#8a5cff", "Photographs", phone.gallery.length) +
        tile("shield", rec ? "#e5392f" : "#35b36a", "Criminal record", rec ? record.offences + " offence" + (record.offences === 1 ? "" : "s") + (record.owed ? ", " + record.owed + " h owed" : "") : "Clean");
    },
    items() {
      const box = $("pinv"), groups = WHEEL_CATS.map(c => ({ c: c, list: wheelList(c.id).filter(e => e.id !== "none") })).filter(g => g.list.length);
      box.innerHTML = groups.length ? groups.map(g => '<section class="mcatg" style="--c:' + g.c.colour + '"><h3>' + g.c.name + "</h3><div>" + g.list.map(e => '<div class="mitem"><canvas width="160" height="160"></canvas>' + (e.count > 1 ? "<em>" + e.count + "</em>" : "") + "<b>" + esc(e.name) + "</b></div>").join("") + "</div></section>").join("")
        : '<div class="mempty"><b>Nothing in it yet</b><p>Food, drinks, phones and games you buy turn up here. Any konbini is a good start.</p></div>';
      const cv = box.querySelectorAll("canvas"); let i = 0;
      groups.forEach(g => g.list.forEach(e => { const c = cv[i++]; try { wheelIcon(c.getContext("2d"), e, 80, 80, 62, false); } catch (err) { c.remove(); } }));
    },
    phone() {
      const pn = $("pphonename"); if (pn) pn.textContent = DEVICES[phone.device].name;
      const toll = wallet.toll, pay = (cls, name, v, note) => '<div class="mcard ' + cls + '"><span>' + name + "</span><b>" + v + "</b><small>" + note + "</small></div>";
      $("pphone").innerHTML =
        '<div class="mcards">' + pay("bank", "Wallet", yenText(purse.yen), "Cash and bank") + pay("rail", "IC card", wallet.ic ? yenText(wallet.ic.bal) : "Not added", "Trains, buses, konbini") +
        pay("toll", "NH Tolls", toll ? yenText(toll.bal) : "Not added", toll ? (toll.active ? "Active: gates open for you" : "Activate it in Wallet") : "Highway gates") + "</div>" +
        '<div class="mgrid two">' + tile("car", "#ff9f2e", "Ryde", phone.ryde ? esc(phone.ryde.cls) + ", " + Math.ceil(phone.ryde.eta) + " min away" : "No car booked") +
        tile("box", "#ff5fa2", "Deliveries", deliveries.length ? esc(deliveries.map(d => d.name).join(", ")) : "Nothing on the way") +
        tile("phone", "#8a5cff", "Sound", wheel.wearing ? esc(audioLabel(wheel.wearing)) : audioOwned() ? "Earphones in the bag" : "Phone speaker") + tile("photo", "#18b7b0", "Gallery", phone.gallery.length + (phone.gallery.length === 1 ? " photograph" : " photographs")) + "</div>";
    },
    // the guide and the radio keep konto.html's text
    info() {
      // three columns that fill up on their own: the controls, the places, and what to know
      const box = $("pinfo"), cols = [0, 1, 2].map(() => document.createElement("div"));
      Array.from(box.children).forEach(d => { const h = d.querySelector("h3"), n = h ? h.textContent : ""; cols[n === "Controls" ? 0 : n === "The island" || /^Developed/.test(n) ? 1 : 2].appendChild(d); });
      const dev = Array.from(cols[1].children).find(d => /^Developed/.test(d.textContent)); if (dev) cols[1].appendChild(dev);
      box.replaceChildren(...cols);
    }
  };
  function chips() { const c = $("mclock"), y = $("mcash"); if (c) c.textContent = safe(clockText, ""); if (y) y.textContent = safe(() => yenText(purse.yen), ""); }

  const fillWas = window.fillPause;
  if (typeof fillWas === "function") window.fillPause = function (name) {
    const mine = FILL[name];
    if (!mine || name === "info") fillWas.apply(this, arguments);
    // a page that cannot be written the new way is written the old way
    if (mine) try { mine(); } catch (e) { console.warn("[Menus] " + name + ":", e); if (name !== "info") fillWas.apply(this, arguments); }
    chips();
  };
  const tabWas = window.setPauseTab;
  if (typeof tabWas === "function") window.setPauseTab = function (i, instant) {
    const r = tabWas.apply(this, arguments);
    try { turn(PAUSE_TABS[pause.tab]); } catch (e) { console.warn("[Menus]", e); }
    return r;
  };
  turn("map");
})();
