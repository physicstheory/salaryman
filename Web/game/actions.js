// What he can do right now, bottom right (2027-01-02). Duncan: "more like RDR2 and GTA VI, where it has the options in the bottom right when
// you hold L2". Hold Z (L2 / LT) and the list for whoever or whatever is in front of him slides in; each line is one button, pressed while
// the list is held. Let go and it is gone. Nothing that is not on the list can be pressed by accident.
//
//   somebody         Greet, bow, disrespect, offer food; once they are talking, the first two become things to ask and bow becomes goodbye
//   a food stall     what it sells and what it costs; bought food goes straight into his hand
//   nobody           eat or drink what is in the bag, bow
//   food in his hand "Take a bite" and "Put it away" stay up without holding anything
//
// Four slots, always the same buttons in the same order: E G B N on the keyboard, square/X, triangle/Y, cross/A, circle/B on a pad.
// Lines come from talk.js (T.rows), yatai.js (Y.offers) and eat.js. Off switch: none, the other three need it.
(function () {
  "use strict";
  const S = window.standing; if (!S || !S.onFoot) return;
  const A = window.ACTS = { version: "1.0.0", rows: [], pad: false, rt: false, pressed: null };
  const KEYS = ["KeyE", "KeyG", "KeyB", "KeyN"], BTN = ["X", "Y", "A", "B"];
  const row = A.row = (slot, label, fn, o) => Object.assign({ key: KEYS[slot], btn: BTN[slot], label: label, fn: fn }, o);
  const touch = () => document.body.classList.contains("touch"), gp = () => pad.index >= 0;
  const name = id => ITEM[id].name.replace(/,.*/, "").toLowerCase();

  // the stall he is standing at and looking at
  A.stall = function () {
    const o = window.yatai && yatai.here && yatai.here(); if (!o) return null;
    const dx = o.x - player.pos.x, dz = o.z - player.pos.z, d = Math.hypot(dx, dz) || 1; return (-dx * Math.sin(yaw) - dz * Math.cos(yaw)) / d > 0.35 ? o : null;
  };
  let spoke = null;
  function build() {
    if (!S.onFoot() || (window.career && career.menuState && career.menuState.on) || (typeof wheel === "object" && wheel.open)) return [];
    const meal = window.eat && eat.m, held = S.regardHeld, p = held && S.regard;
    if (p) { const rq = S.helpRows(p); return rq ? rq.map((r, i) => row(i, r[0], r[1])).concat(S.plainRows(row)) : S.talk ? S.talk.rows(p, row) : S.plainRows(row); }
    const o = A.stall();
    if (held && o) {
      if (spoke !== o) { spoke = o; yatai.hello(o); }
      const l = yatai.offers(o).map((q, i) => row(i, (q.it.cat === "drink" ? "Drink " : "Eat ") + name(q.it.id), () => yatai.buy(o, q.it, q.price, !eat.m), { note: yenText(q.price), dim: purse.yen < q.price })); l.head = o.kind.name; return l;
    }
    if (!o) spoke = null;
    if (meal) return [{ key: "KeyJ", btn: "RT", label: meal.f.drink ? "Take a sip" : "Take a bite", fn: eat.bite, note: (meal.n - meal.k) + " left" }, { key: "KeyX", btn: "B", label: "Put it away", fn: eat.away }];
    if (held) {
      const b = window.eat ? eat.best() : {}, l = [];
      if (b.food) l.push(row(0, "Eat " + name(b.food), () => consumeItem(b.food), { note: bag.counts[b.food] > 1 ? "×" + bag.counts[b.food] : "" }));
      if (b.drink) l.push(row(1, "Drink " + name(b.drink), () => consumeItem(b.drink), { note: bag.counts[b.drink] > 1 ? "×" + bag.counts[b.drink] : "" }));
      l.push(row(2, "Bow", () => S.greet("bow"))); return l;
    }
    const hold = { key: "KeyZ", btn: "LT", hold: true, fn: () => { S.keyRegard = true; } };
    if (o) return [Object.assign(hold, { label: "Buy food" })];
    if (S.talk && S.talk.hint()) return [Object.assign(hold, { label: "Talk" })];
    return [];
  }

  // ---- pressing -------------------------------------------------------------------------------------------------------------------------------
  function press(r) { if (!r || r.hold && !touch()) return false; if (!r.dim) { A.pressed = { label: r.label, t: 0.22 }; draw(); r.fn(); } return true; }
  A.key = function (code) { const r = A.rows.find(q => q.key === code && !q.hold); return r ? press(r) : false; };
  const was = {};
  function pads() {
    const g = gp() && navigator.getGamepads ? navigator.getGamepads()[pad.index] : null; if (!g) { A.pad = A.rt = false; return; }
    for (const b of ["X", "Y", "A", "B", "RT"]) { const q = g.buttons[PAD[b]], on = !!q && (b === "RT" ? q.value > 0.5 : q.pressed), edge = on && !was[b]; was[b] = on; if (edge) { const r = A.rows.find(k => k.btn === b && !k.hold); if (r) press(r); } }
    // the game's own use of these buttons (run, jump, get in) waits while the list has them
    A.pad = S.regardHeld && A.rows.length > 0; A.rt = !!(window.eat && eat.m);
    if (A.rt && was.RT && !S.regardHeld) eat.more = 0.2;                      // held down, he goes on eating
  }

  // ---- the list ----------------------------------------------------------------------------------------------------------------------------------
  const el = document.createElement("div"); el.id = "acts"; document.body.appendChild(el);
  el.addEventListener("pointerdown", e => { const b = e.target.closest("[data-i]"); if (!b) return; e.preventDefault(); e.stopPropagation(); const r = A.rows[+b.dataset.i]; if (r) press(r); });
  const glyph = r => gp() ? padLabel(r.btn) : window.SETTINGS_KEY ? SETTINGS_KEY(r.key) : r.key.slice(3);
  const esc = s => String(s).replace(/[&<>]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]);
  let sig = "";
  function draw() {
    const R = A.rows, hot = A.pressed && A.pressed.label, html = (R.head ? "<h4>" + esc(R.head) + "</h4>" : "") + R.map((r, i) => "<div data-i='" + i + "' class='" + (r.dim ? "dim " : "") + (r.hold ? "hold " : "") + (r.label === hot ? "hot" : "") + "'><span>" + esc(r.label) + "</span>" + (r.note ? "<em>" + esc(r.note) + "</em>" : "") + "<b>" + esc(glyph(r)) + "</b></div>").join("");
    if (html !== sig && R.length) { sig = html; el.innerHTML = html; }            // going away, it keeps its words while it fades
    el.classList.toggle("on", R.length > 0); el.classList.toggle("full", R.length > 0 && !R[0].hold);
  }
  const tickWas = window.tick;
  window.tick = function (dt) {
    const r = tickWas.apply(this, arguments);
    try { A.rows = paused || !player.placed ? [] : build(); if (A.pressed && (A.pressed.t -= dt) <= 0) A.pressed = null; pads(); draw(); } catch (e) { if (!A.err) { A.err = String(e && e.stack || e); console.warn("[actions]", e); } }
    return r;
  };
  console.log("[actions] " + A.version + " ready");
})();
