// ---- the interface kit -----------------------------------------------------------------------------------------------------
// One tray, bottom left, above the minimap, where the game talks to you the way a phone does. From the map upwards:
//
//   directions    the next turn and how far is left (konto.html navGuideUpdate)
//   objective     what the mission wants now (storyObjective)
//   shop tag      the place you are standing outside (realism-hook.js), floor gauges (career-office.js), the radio station
//   messages      texts, calls, money, warnings, saves: each slides in, stays a few seconds and folds away
//
// Everything that used to say() something in the middle of the screen arrives here as a card. Speech stays where speech belongs,
// at the bottom of the picture as a subtitle. Cards open and close by height, so the ones above glide instead of jumping.
//
// It also runs the moving highlight behind the title menu and the pause tabs, and writes the key hints for whatever is in your
// hands (keyboard or pad). The look itself is all in art/ui.css.
//
//   UIKIT.toast({ app, title, body, secs })   UIKIT.slot(element)   UIKIT.icon(name)
(function () {
  "use strict";
  const KIT = window.UIKIT = { version: "1.0.0" };
  const MAX = 4;

  // ---- icons: one hand, 24 x 24, round ends --------------------------------------------------------------------------------
  const I = {
    tie: '<path d="M9 3h6l-1.2 4h-3.6zM10.4 9h3.2l2 8.4L12 21.5l-3.6-4.1z" fill="currentColor" stroke-width="1.4"/>',
    chat: '<path d="M5 5h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-7l-4.5 3.6V17H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z"/>',
    phone: '<path d="M6.5 3.5h3l1.6 4.2-2 1.5a12 12 0 0 0 5.700 5.700l1.5-2 4.200 1.600v3a2 2 0 0 1-2.200 2A16 16 0 0 1 4.500 5.700a2 2 0 0 1 2-2.200z"/>',
    yen: '<path d="M6.500 4 12 11.500 17.500 4M12 11.500V20M7.500 12.500h9M7.500 16h9"/>',
    heart: '<path d="M12 20S3.500 15 3.500 9.200A4.700 4.700 0 0 1 12 6.500a4.700 4.700 0 0 1 8.500 2.700C20.500 15 12 20 12 20z"/>',
    shield: '<path d="M12 3.500 19 6v5.500c0 4.500-3 7.500-7 9-4-1.500-7-4.500-7-9V6z"/>',
    train: '<rect x="5.500" y="3.500" width="13" height="13.500" rx="3.500"/><path d="M5.500 11h13M9 14.200h.01M15 14.200h.01M8.500 17l-2 3.500M15.500 17l2 3.500"/>',
    car: '<path d="M4 16.500v-4l2-5.500a2 2 0 0 1 1.900-1.300h8.200A2 2 0 0 1 18 7l2 5.500v4a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1zM4.300 12h15.400M7.500 14.700h.01M16.500 14.700h.01M6.500 17.500v2M17.500 17.500v2"/>',
    plane: '<path d="M12 3c1 0 1.600 1 1.600 2.400v4L21 14v2l-7.400-2.300v4L16 19.500V21l-4-1.200L8 21v-1.500l2.400-1.800v-4L3 16v-2l7.400-4.600v-4C10.400 4 11 3 12 3z"/>',
    pin: '<path d="M12 21s-6.500-6-6.500-11a6.500 6.500 0 0 1 13 0c0 5-6.500 11-6.500 11z"/><circle cx="12" cy="10" r="2.300"/>',
    gear: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2.200"/><circle cx="9" cy="17" r="2.200"/>',
    box: '<path d="M4 8l8-4.500L20 8v8l-8 4.500L4 16zM4 8l8 4.500L20 8M12 12.500v8"/>',
    person: '<circle cx="12" cy="8.200" r="4"/><path d="M4.500 20.500c.8-4 3.800-6 7.500-6s6.700 2 7.500 6"/>',
    star: '<path d="m12 3.800 2.500 5.200 5.700.8-4.100 4 1 5.700-5.100-2.700-5.100 2.700 1-5.700-4.100-4 5.700-.8z"/>',
    check: '<path d="m5 12.500 4.500 4.500L19 7.500"/>',
    photo: '<rect x="3.500" y="6.500" width="17" height="13" rx="3"/><circle cx="12" cy="13" r="3.400"/><path d="m8.500 6.500 1.300-2h4.400l1.300 2"/>',
    warn: '<path d="M12 4.500 20.500 19h-17zM12 10.500v4M12 16.800h.01"/>',
    bag: '<path d="M5.500 8.500h13l1 11.500h-15zM8.800 8.500V7a3.200 3.200 0 0 1 6.400 0v1.500"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.600 5.600 7 7M17 17l1.400 1.400M5.600 18.400 7 17M17 7l1.400-1.400"/>',
    sound: '<path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM15.500 9a4.200 4.200 0 0 1 0 6M18 6.500a7.800 7.800 0 0 1 0 11"/>',
    film: '<rect x="3.500" y="6.500" width="12" height="11" rx="3"/><path d="m15.500 10.500 5-2.500v8l-5-2.500"/>',
    pad: '<path d="M8 7h8a5 5 0 0 1 4.900 4l.6 3.800a2.600 2.600 0 0 1-4.700 1.900L15.300 15H8.700l-1.500 1.700a2.600 2.600 0 0 1-4.700-1.900L3.100 11A5 5 0 0 1 8 7zM8.500 9.500v3M7 11h3M15.500 10h.01M17 12h.01"/>',
    keys: '<rect x="3" y="6.500" width="18" height="11" rx="3"/><path d="M7 10.300h.01M10.300 10.300h.01M13.700 10.300h.01M17 10.300h.01M8.500 14h7"/>',
    straight: '<path d="M12 20V5M6.500 10.500 12 5l5.500 5.500"/>',
    right: '<path d="M6.500 20v-7a4 4 0 0 1 4-4H19M14 4l5 5-5 5"/>',
    left: '<path d="M17.500 20v-7a4 4 0 0 0-4-4H5M10 4 5 9l5 5"/>',
    uright: '<path d="M6 20V9.500a5 5 0 0 1 10 0V16M11.800 12 16 16.200 20.200 12"/>',
    uleft: '<path d="M18 20V9.500a5 5 0 0 0-10 0V16M12.200 12 8 16.200 3.800 12"/>',
    flag: '<path d="M6 21V4M6 5h11.500l-2.500 4 2.500 4H6"/>',
    again: '<path d="M19.500 12a7.500 7.500 0 1 1-2.300-5.400M19.500 3.500V8H15"/>'
  };
  const icon = KIT.icon = n => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (I[n] || I.tie) + "</svg>";

  const APPS = {
    Messages: ["#35b36a", "chat"], Phone: ["#35b36a", "phone"], Contacts: ["#8d6bd1", "person"], MyGram: ["#d23f86", "photo"], Peek: ["#3a7be0", "chat"],
    Ryde: ["#24262c", "car"], Taxi: ["#e0a021", "car"], Garage: ["#56708c", "car"], Car: ["#56708c", "car"], Hayabin: ["#e07a2c", "box"],
    Wallet: ["#3a7be0", "yen"], Health: ["#e5564a", "heart"], Emergency: ["#d2322a", "warn"], Police: ["#2f5fb3", "shield"], NHRail: ["#2c8f78", "train"],
    Maps: ["#3a7be0", "pin"], Flight: ["#4a8fc4", "plane"], Settings: ["#6a6d76", "gear"], Shopping: ["#c9782e", "bag"], Photos: ["#8d6bd1", "photo"],
    Achievement: ["#d09a2a", "star"], Game: ["#e5392f", "tie"]
  };
  // which app would have sent this line
  const RULES = [
    [/police|wanted|arrest|officer|patrol|handcuff|community service|crime/i, "Police"],
    [/arrived|waypoint|destination|marker|route\b/i, "Maps"],
    [/graphics|resolution|quality|frame rate|settings|controller|brightness|kept for the menus|moved to/i, "Settings"],
    [/parachute|aircraft|runway|take ?off|altitude|airport|flight|boarding/i, "Flight"],
    [/train|platform|station|ticket|IC card|rail|last service/i, "NHRail"],
    [/¥|yen|wallet|refund|salary|paid\b/i, "Wallet"],
    [/stress|hospital|asleep|sleep|exhaust|health|hungry|feel better/i, "Health"],
    [/\bcar\b|engine|fuel|petrol|garage|drive|driving|parked|park up|headlights|tyre|boat|bike|taxi/i, "Garage"],
    [/photo|gallery|camera/i, "Photos"],
    [/bought|bag\b|basket|shop|store/i, "Shopping"]
  ];
  const appFor = t => { for (const r of RULES) if (r[0].test(t)) return r[1]; return "Game"; };

  // ---- the tray ------------------------------------------------------------------------------------------------------------
  const tray = document.createElement("div"); tray.id = "tray";
  const wrap = el => { const s = document.createElement("div"); s.className = "slot"; s.appendChild(el); return s; };
  const list = document.getElementById("notifs") || Object.assign(document.createElement("div"), { id: "notifs" });
  list.setAttribute("role", "status"); list.setAttribute("aria-live", "polite");
  // a fixed order, whoever turns up first: directions sit on the map, the objective on them, the passing things above
  const ORDER = ["navhud", "objective", "realtag", "cfloor", "radiotoast"];
  ORDER.forEach(id => { const s = document.createElement("div"); s.className = "slot"; s.dataset.for = id; tray.appendChild(s); });
  tray.appendChild(list);
  document.body.appendChild(tray);
  KIT.tray = tray;
  // put an element in its place in the tray; class "on" opens it
  KIT.slot = function (el) {
    const s = tray.querySelector('.slot[data-for="' + el.id + '"]');
    if (s) s.appendChild(el); else tray.insertBefore(wrap(el), list);
    return el;
  };
  KIT.slot(Object.assign(document.createElement("div"), { id: "objective" }));
  const radio = document.getElementById("radiotoast"); if (radio) KIT.slot(radio);

  // ---- messages ------------------------------------------------------------------------------------------------------------
  const BRAND = { Ryde: "ryde", MyGram: "mynet", Wallet: "card", Nihon: "rail", Noodle: "noodle" };
  const live = [];
  const shape = t => String(t).replace(/[\d.,:¥%]+/g, "#");
  function fold(c) {
    if (c.gone) return; c.gone = true;
    clearTimeout(c.t); live.splice(live.indexOf(c), 1);
    c.slot.classList.remove("open");
    setTimeout(() => c.slot.remove(), 520);
  }
  function arm(c, secs) { clearTimeout(c.t); c.t = setTimeout(() => fold(c), Math.max(1.5, secs || 5) * 1000); }
  KIT.toast = function (o) {
    const title = o.title ? String(o.title) : "", body = o.body ? String(o.body) : "", app = o.app || "Game", key = app + "|" + shape(title + "|" + body);
    // the same message again, or the same one with the numbers moved on, is one card that stays up
    const same = live.find(c => c.key === key);
    if (same) { same.b.textContent = title; same.s.textContent = body; arm(same, o.secs); return same.el; }
    const a = APPS[app] || ["#6a6d76", "tie"], el = document.createElement("div");
    el.className = "notif" + (title && body ? "" : " line");
    el.innerHTML = '<i style="--c:' + a[0] + '">' + icon(o.icon || a[1]) + "</i><div><b></b><span></span></div>";
    const b = el.querySelector("b"), s = el.querySelector("span");
    b.textContent = title; s.textContent = body;
    if (BRAND[app] && window.SalaryBrands) {
      const c = document.createElement("canvas"); c.width = c.height = 128;
      try { if (SalaryBrands.icon(c.getContext("2d"), 0, 0, 128, BRAND[app])) el.querySelector("i").replaceChildren(c); } catch (e) { /* the drawn icon stays */ }
    }
    const slot = wrap(el), c = { key: key, el: el, slot: slot, b: b, s: s };
    list.appendChild(slot); live.push(c);
    while (live.length > MAX) fold(live[0]);
    void slot.offsetWidth; slot.classList.add("open");
    arm(c, o.secs);
    return el;
  };
  // say() asks here first. Returns false for speech, which konto.html then shows as a subtitle.
  KIT.said = function (text, secs) {
    const t = String(text == null ? "" : text).trim(); if (!t) return true;
    if (/^“/.test(t) || /^[^“]{1,48}:\s*“/.test(t)) return false;
    KIT.toast({ app: appFor(t), body: t, secs: Math.max(3, secs || 4) });
    return true;
  };
  KIT.saved = function (text) { KIT.toast({ app: "Game", icon: "check", body: text, secs: 2 }); };

  // the arrow on the directions card, from the sign konto.html picks
  const ARROWS = { "↑": "straight", "↱": "right", "↰": "left", "↩": "uright", "↪": "uleft", "⚑": "flag", "↻": "again", "✈": "plane", "▣": "train" };
  KIT.arrow = function (el, sign) { if (el.dataset.sign === sign) return; el.dataset.sign = sign; el.innerHTML = icon(ARROWS[sign] || "straight"); el.style.transform = ""; };

  // ---- the highlight that slides behind the chosen row -----------------------------------------------------------------------
  function glide(box, bar) {
    if (!box) return;
    if (!bar) { bar = document.createElement("i"); box.insertBefore(bar, box.firstChild); }
    bar.classList.add("glide");
    let was = false;
    const go = () => {
      const s = box.querySelector(".sel:not([hidden])");
      if (!s || !s.offsetWidth) { bar.style.opacity = 0; was = false; return; }
      if (!was) bar.style.transition = "none";
      bar.style.cssText += ";opacity:1;left:0;top:0;width:" + s.offsetWidth + "px;height:" + s.offsetHeight + "px;transform:translate(" + s.offsetLeft + "px," + s.offsetTop + "px)";
      if (!was) { void bar.offsetWidth; bar.style.transition = ""; was = true; }
    };
    new MutationObserver(m => { if (m.some(r => r.target !== bar)) go(); }).observe(box, { subtree: true, attributes: true, attributeFilter: ["class", "hidden"] });
    new ResizeObserver(go).observe(box);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(go);
    go();
  }
  glide(document.getElementById("titlemenu"));
  glide(document.getElementById("pausetablist"), document.getElementById("pausebar"));

  // ---- key hints -----------------------------------------------------------------------------------------------------------
  const cap = (k, t) => "<span>" + k.split(" ").map(x => "<kbd>" + x + "</kbd>").join("") + t + "</span>";
  const padOn = () => { try { return typeof pad === "object" && pad.index >= 0; } catch (e) { return false; } };
  const P = b => { try { return padLabel(b); } catch (e) { return b; } };
  KIT.hints = function (tab) {
    const p = padOn(), pages = p ? cap(P("LB") + " " + P("RB"), "Pages") : cap("Q E", "Pages"), out = p ? cap(P("B"), "Back to the game") : cap("Esc", "Back to the game");
    if (tab === "map") return (p ? cap("Stick", "Move") + cap(P("LT") + " " + P("RT"), "Zoom") + cap(P("A"), "Set waypoint") + cap(P("Y"), "Clear") + cap(P("X"), "Transport")
      : cap("Drag", "Move") + cap("+ −", "Zoom") + cap("Enter", "Set waypoint") + cap("C", "Clear")) + pages + out;
    const pick = p ? cap("↑ ↓", "Choose") + cap(P("A"), "Select") : cap("↑ ↓", "Choose") + cap("Enter", "Select");
    if (tab === "settings") return cap("↑ ↓", "Choose") + cap("← →", "Change") + pages + out;
    return (tab === "game" || tab === "radio" ? pick : "") + pages + out;
  };
  let hinted = "";
  function hints() {
    const p = padOn(); document.body.classList.toggle("haspad", p);
    // the street prompt's key: F (or whatever it has been rebound to), or the pad's own button
    const k0 = document.querySelector("#prompt b");
    if (k0) { let k = "F"; try { k = p ? P("Y") : String((gameSet.keys && gameSet.keys.enter) || "KeyF").replace(/^(Key|Digit|Numpad)/, ""); } catch (e) { /* before the game is up */ } if (k0.textContent !== k) k0.textContent = k; }
    const t = document.getElementById("titlehint");
    if (t) {
      const add = document.getElementById("addhint"), k = p + "|" + (add ? add.textContent : "");
      if (t.dataset.k !== k) {
        t.dataset.k = k;
        let row = t.querySelector(".keys"); if (!row) { t.childNodes.forEach(n => { if (n !== add) n.textContent = ""; }); row = document.createElement("div"); row.className = "keys"; t.insertBefore(row, t.firstChild); }
        row.innerHTML = cap("↑ ↓", "Choose") + cap(p ? P("A") : "Enter", "Select");
      }
    }
    const f = document.getElementById("pausehintbar"), on = document.querySelector(".ptab.sel"), name = on && on.dataset.tab;
    if (f && name) { const h = KIT.hints(name); if (h !== hinted || !f.querySelector("kbd")) { hinted = h; f.innerHTML = h; } }
  }
  KIT.syncHints = hints;
  setInterval(hints, 1000); hints();

  // the same size to the eye on a laptop, a monitor and a television: everything is drawn for a 840 line window and grows from there
  const fit = () => { const k = Math.max(1, Math.min(2.4, innerHeight / 840, innerWidth / 1400)); document.documentElement.style.setProperty("--k-zoom", k.toFixed(3)); };
  fit(); window.addEventListener("resize", fit);

  // blur behind the menus is for machines that can spare it
  const weak = () => { try { return !!(window.GPU_GUARD && (GPU_GUARD.legacy || GPU_GUARD.on)); } catch (e) { return false; } };
  const mark = () => document.body.classList.toggle("noblur", weak());
  mark(); window.addEventListener("load", mark);
})();
