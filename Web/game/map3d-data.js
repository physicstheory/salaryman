// ---- The map: what is on it (2027-01-01) ------------------------------------------------------------------------------------------------
// Everything game/map3d.js needs to know about the places themselves: the clay icons (drawn here as shapes, pressed into clay there), what each
// chain and each kind of small shop sells, a line or two about it, and the words for the landmarks. No drawing of the map happens in this file.
(function () {
  "use strict";
  const D = window.KONTO_MAP_DATA = {};

  // ---- icons -----------------------------------------------------------------------------------------------------------------------------
  // An icon is a body colour and a list of layers, laid on one after another like cut clay. A layer is [colour, height, draw], drawn in a square
  // from -1 to 1 with y down. P is a small pen: circles, rounded boxes, polygons, thick lines and letters, all filled.
  const I = D.icons = {};
  const cream = "#fff3dc", ink = "#2b2440", white = "#ffffff";
  const poly = (...a) => P => P.poly(a), many = (...f) => P => f.forEach(q => q(P));
  const C = (x, y, r, s) => P => P.circle(x, y, r, s), R = (x, y, w, h, r, a) => P => P.box(x, y, w, h, r === undefined ? 0.1 : r, a), L = (w, ...a) => P => P.line(a, w), T = (t, x, y, s) => P => P.text(t, x, y, s), A = (x, y, r, w, a0, a1) => P => P.arc(x, y, r, w, a0, a1);
  const icon = (k, body, ...layers) => { I[k] = { body, layers }; };

  // the chains, in their own colours
  icon("eleven", "#0e8a52", ["#ff8a2a", 0.10, R(0, 0.46, 1.5, 0.20, 0.08)], ["#e5392f", 0.10, R(0, 0.68, 1.3, 0.15, 0.07)], [white, 0.20, many(poly([-0.52, -0.36], [-0.20, -0.66], [-0.10, -0.66], [-0.10, 0.28], [-0.34, 0.28], [-0.34, -0.28], [-0.52, -0.16]), poly([0.12, -0.36], [0.44, -0.66], [0.54, -0.66], [0.54, 0.28], [0.30, 0.28], [0.30, -0.28], [0.12, -0.16]))]);
  icon("petmart", "#f7f7f2", ["#16a35a", 0.08, R(0, -0.72, 1.2, 0.12, 0.06)], ["#1f7ae0", 0.22, many(C(0, 0.22, 0.34, 0.8), C(-0.44, -0.10, 0.15), C(-0.17, -0.34, 0.16), C(0.17, -0.34, 0.16), C(0.44, -0.10, 0.15))]);
  icon("dokoto", "#e2242f", ["#ffd21c", 0.14, C(0, 0, 0.66)], [ink, 0.16, C(0, 0, 0.50)], ["#5a7af0", 0.12, C(0, 0, 0.30)], [white, 0.08, C(-0.11, -0.12, 0.09)]);
  icon("arms", "#3b4058", window.LAWFUL && LAWFUL.on ? ["#f0bf5a", 0.20, many(R(-0.02, 0.18, 0.20, 0.98, 0.08), R(-0.04, -0.38, 0.92, 0.30, 0.09))] : ["#f0bf5a", 0.20, many(R(-0.04, -0.20, 1.16, 0.28, 0.08), R(-0.36, 0.20, 0.28, 0.66, 0.09, -0.24), A(0.0, 0.06, 0.17, 0.09, 0, Math.PI))]);
  icon("ramen", "#d9322b", ["#ffd76a", 0.10, many(L(0.09, [-0.06, -0.10], [0.30, -0.76]), L(0.09, [0.16, -0.10], [0.54, -0.70]))], [cream, 0.24, P => P.bowl(0, 0.02, 0.70, 0.62)], ["#1e6ed8", 0.06, R(0, 0.16, 1.04, 0.10, 0.04)], ["#ffc24a", 0.14, many(C(-0.34, -0.06, 0.15), R(0.04, -0.06, 0.36, 0.16, 0.08), C(0.40, -0.04, 0.12))]);
  icon("sushi", "#2fb7a8", [white, 0.18, R(0, 0.26, 1.24, 0.44, 0.20)], ["#ff7d54", 0.22, R(0, -0.08, 1.38, 0.46, 0.22)], ["#ffd2bd", 0.06, many(L(0.07, [-0.42, -0.24], [-0.28, 0.08]), L(0.07, [-0.06, -0.26], [0.08, 0.08]), L(0.07, [0.30, -0.24], [0.44, 0.06]))]);
  icon("sushiya", "#2c2436", ["#c9964a", 0.10, R(0, 0.52, 1.36, 0.14, 0.05)], [white, 0.16, R(0, 0.24, 1.0, 0.38, 0.17)], ["#e0413c", 0.20, R(0, -0.06, 1.12, 0.38, 0.18)], ["#f0c55e", 0.10, C(0.50, -0.50, 0.15)]);
  icon("police", "#2450b8", ["#ffd76a", 0.20, P => P.star(0, -0.02, 0.70, 0.32, 5)], [white, 0.10, C(0, 0, 0.18)]);
  icon("pharmacy", "#21a866", [white, 0.24, many(R(0, 0, 0.40, 1.26, 0.10), R(0, 0, 1.26, 0.40, 0.10))]);
  icon("books", "#8a5a34", ["#f2c14e", 0.18, R(-0.36, 0.02, 0.34, 1.10, 0.07)], ["#e8574a", 0.18, R(0.02, 0.10, 0.30, 0.94, 0.07)], ["#4aa3df", 0.18, R(0.42, 0.06, 0.30, 1.04, 0.07, 0.20)], [cream, 0.06, many(R(-0.36, -0.28, 0.34, 0.09, 0.02), R(0.02, -0.14, 0.30, 0.08, 0.02))]);
  icon("clothes", "#2d4a86", [white, 0.20, poly([-0.22, -0.60], [-0.66, -0.34], [-0.50, 0.00], [-0.34, -0.10], [-0.34, 0.62], [0.34, 0.62], [0.34, -0.10], [0.50, 0.00], [0.66, -0.34], [0.22, -0.60], [0, -0.40])], ["#e5392f", 0.12, poly([-0.09, -0.36], [0.09, -0.36], [0.14, 0.24], [0, 0.42], [-0.14, 0.24])]);
  icon("plaza", "#8a4fd0", ["#ffd21c", 0.20, R(0, 0.20, 1.14, 0.84, 0.14)], ["#ffe680", 0.12, A(0, -0.20, 0.28, 0.12, Math.PI, 0)], [ink, 0.05, many(C(-0.28, -0.02, 0.07), C(0.28, -0.02, 0.07))]);
  icon("capsule", "#3a3f78", ["#8fdcff", 0.16, R(0.02, 0.18, 1.30, 0.36, 0.12)], [white, 0.18, R(-0.40, -0.08, 0.42, 0.28, 0.12)], ["#ffe08a", 0.14, P => P.moon(0.36, -0.44, 0.24)]);
  icon("kustoms", "#26242e", ["#ffc93a", 0.20, many(L(0.24, [-0.42, 0.46], [0.18, -0.14]), P => P.ring(0.34, -0.32, 0.34, 0.20))], ["#26242e", 0.02, poly([0.34, -0.38], [0.78, -0.62], [0.56, -0.84])]);
  icon("airport", "#1f86d8", [white, 0.20, P => P.plane(0, 0, 0.80)]);
  icon("flyschool", "#123a63", ["#e0902a", 0.12, R(0, 0.56, 1.24, 0.16, 0.06)], [white, 0.20, P => P.plane(0, -0.14, 0.58)]);
  icon("station", "#10a06a", [white, 0.20, R(0, -0.10, 0.94, 1.10, 0.22)], ["#2b6fe0", 0.08, R(0, -0.26, 0.70, 0.40, 0.08)], ["#ffc93a", 0.10, many(C(-0.26, 0.22, 0.09), C(0.26, 0.22, 0.09))], [white, 0.12, many(L(0.11, [-0.30, 0.52], [-0.48, 0.78]), L(0.11, [0.30, 0.52], [0.48, 0.78]))]);
  // yours, and the country's
  icon("home", "#ff6f61", [cream, 0.18, R(0, 0.26, 0.90, 0.70, 0.07)], ["#5a4fd6", 0.22, poly([-0.78, 0.02], [0, -0.72], [0.78, 0.02], [0.62, 0.14], [-0.62, 0.14])], ["#ffb347", 0.10, R(0, 0.38, 0.24, 0.46, 0.06)]);
  icon("garage", "#f0a73a", [ink, 0.14, R(0, 0.12, 1.14, 0.96, 0.10)], [white, 0.10, many(R(0, -0.10, 0.90, 0.12, 0.04), R(0, 0.12, 0.90, 0.12, 0.04), R(0, 0.34, 0.90, 0.12, 0.04))]);
  icon("car", "#f0a73a", [white, 0.18, many(R(0, 0.14, 1.34, 0.40, 0.16), poly([-0.44, 0.0], [-0.26, -0.38], [0.30, -0.38], [0.50, 0.0]))], [ink, 0.12, many(C(-0.36, 0.36, 0.18), C(0.36, 0.36, 0.18))]);
  icon("parking", "#2f6bff", [white, 0.24, many(R(-0.24, 0, 0.24, 1.24, 0.06), P => P.ring(0.06, -0.26, 0.37, 0.15))]);
  icon("onsen", "#e0503e", [white, 0.18, many(P => P.bowl(0, 0.16, 0.66, 0.44), L(0.12, [-0.32, -0.08], [-0.40, -0.28], [-0.26, -0.44], [-0.34, -0.66]), L(0.12, [0, -0.08], [-0.08, -0.32], [0.08, -0.50], [0, -0.76]), L(0.12, [0.32, -0.08], [0.24, -0.28], [0.40, -0.44], [0.32, -0.66]))]);
  icon("ski", "#4aa8f0", [white, 0.22, poly([-0.78, 0.56], [-0.18, -0.58], [0.10, -0.12], [0.28, -0.36], [0.78, 0.56])], ["#2b5fd0", 0.08, poly([-0.52, 0.56], [-0.16, -0.10], [0.06, 0.16], [0.28, -0.02], [0.54, 0.56])]);
  icon("bike", "#39b36b", [white, 0.16, many(P => P.ring(-0.40, 0.24, 0.32, 0.10), P => P.ring(0.40, 0.24, 0.32, 0.10), L(0.10, [-0.40, 0.24], [-0.14, -0.22], [0.26, -0.22], [0.02, 0.24], [-0.40, 0.24]), L(0.10, [0.40, 0.24], [0.22, -0.40], [0.42, -0.44]))]);
  icon("holiday", "#1fb6b6", ["#8a5a34", 0.14, L(0.16, [-0.04, 0.62], [0.04, 0.10], [0.16, -0.24])], ["#3fcf6a", 0.20, P => P.palm(0.16, -0.28, 0.60)], ["#ffd76a", 0.12, P => P.ellipse(0, 0.64, 0.62, 0.15)]);
  icon("shrine", "#f4ead6", ["#e5392f", 0.22, many(R(0, -0.52, 1.50, 0.20, 0.06), R(0, -0.18, 1.14, 0.14, 0.04), R(-0.38, 0.16, 0.18, 1.14, 0.06), R(0.38, 0.16, 0.18, 1.14, 0.06))]);
  icon("lighthouse", "#2f8ee0", [white, 0.20, poly([-0.20, -0.36], [0.20, -0.36], [0.32, 0.72], [-0.32, 0.72])], ["#e5392f", 0.10, many(R(0, 0.02, 0.48, 0.18, 0.03), R(0, 0.44, 0.58, 0.18, 0.03), poly([-0.26, -0.62], [0, -0.84], [0.26, -0.62]))], ["#ffd76a", 0.14, R(0, -0.48, 0.36, 0.22, 0.05)]);
  icon("windfarm", "#58b8e8", [white, 0.20, many(L(0.13, [0, -0.14], [0, 0.78]), L(0.16, [0, -0.16], [0, -0.80]), L(0.16, [0, -0.16], [0.56, 0.18]), L(0.16, [0, -0.16], [-0.56, 0.18]), C(0, -0.16, 0.13))]);
  icon("mast", "#7a6cf0", [white, 0.18, many(L(0.11, [0, -0.50], [-0.36, 0.72]), L(0.11, [0, -0.50], [0.36, 0.72]), L(0.10, [-0.20, 0.16], [0.20, 0.16]))], ["#ffd76a", 0.14, many(C(0, -0.54, 0.13), A(0, -0.54, 0.36, 0.09, -0.9, 0.9), A(0, -0.54, 0.36, 0.09, 2.25, 4.03))]);
  icon("lookout", "#ff9f43", [white, 0.20, many(C(-0.34, 0.20, 0.34), C(0.34, 0.20, 0.34), R(-0.32, -0.28, 0.32, 0.50, 0.10), R(0.32, -0.28, 0.32, 0.50, 0.10), R(0, -0.02, 0.30, 0.22, 0.04))], ["#4a5ad0", 0.10, many(C(-0.34, 0.20, 0.18), C(0.34, 0.20, 0.18))]);
  icon("farm", "#7ac04a", ["#ffd76a", 0.18, many(L(0.10, [0, 0.72], [0, -0.60]), P => { for (let i = 0; i < 4; i++) { P.ellipse(-0.17, -0.44 + i * 0.24, 0.17, 0.10, 0.7); P.ellipse(0.17, -0.44 + i * 0.24, 0.17, 0.10, -0.7); } }, C(0, -0.68, 0.10))]);
  icon("camp", "#2f9e7a", ["#ff9f43", 0.22, poly([0, -0.58], [0.76, 0.52], [-0.76, 0.52])], [ink, 0.05, poly([0, -0.10], [0.28, 0.52], [-0.28, 0.52])]);
  icon("rest", "#e88a3a", [white, 0.20, many(R(-0.10, 0.18, 0.80, 0.62, 0.14), P => P.ring(0.36, 0.14, 0.22, 0.10))], ["#fff0c8", 0.10, many(L(0.09, [-0.28, -0.24], [-0.34, -0.42], [-0.22, -0.62]), L(0.09, [0.04, -0.24], [-0.02, -0.42], [0.10, -0.62]))]);
  icon("landmark", "#7a5cf0", ["#ffd76a", 0.22, P => P.star(0, 0, 0.74, 0.34, 5)]);
  icon("unknown", "#b9b3c9", [white, 0.20, many(A(0, -0.24, 0.26, 0.17, -Math.PI, Math.PI * 0.42), L(0.17, [0.10, -0.02], [0, 0.14], [0, 0.26]), C(0, 0.56, 0.12))]);
  icon("mission", "#ffb347", [ink, 0.16, P => P.star(0, 0, 0.66, 0.30, 5)]);

  // the small shops, by trade
  const t = (k, body, ...l) => icon("t_" + k, body, ...l);
  t("bakery", "#e0954a", ["#ffe0a8", 0.24, many(C(-0.34, -0.08, 0.32), C(0.02, -0.16, 0.36), C(0.38, -0.08, 0.32), R(0, 0.24, 1.14, 0.56, 0.14))], ["#c8742a", 0.05, many(L(0.07, [-0.30, 0.02], [-0.18, 0.32]), L(0.07, [0.04, 0.0], [0.16, 0.32]))]);
  t("florist", "#6cc07a", ["#ff7da3", 0.20, P => { for (let i = 0; i < 5; i++) P.circle(Math.cos(i * 1.2566 - 1.57) * 0.36, Math.sin(i * 1.2566 - 1.57) * 0.36, 0.28); }], ["#ffd76a", 0.18, C(0, 0, 0.22)]);
  t("kissaten", "#8a5638", [cream, 0.22, many(R(-0.12, 0.14, 0.86, 0.70, 0.20), P => P.ring(0.40, 0.10, 0.24, 0.10))], ["#5a2e1e", 0.05, P => P.ellipse(-0.12, -0.14, 0.34, 0.08)], [cream, 0.08, L(0.08, [-0.12, -0.32], [-0.20, -0.50], [-0.06, -0.70])]);
  t("barber", "#f2f0ea", ["#2f6bff", 0.20, R(0, 0, 0.52, 1.36, 0.20)], [white, 0.08, many(L(0.15, [-0.22, -0.20], [0.22, -0.46]), L(0.15, [-0.22, 0.50], [0.22, 0.24]))], ["#e5392f", 0.08, L(0.15, [-0.22, 0.16], [0.22, -0.10])]);
  t("optician", "#5ab0d8", [ink, 0.20, many(P => P.ring(-0.40, 0.04, 0.34, 0.10), P => P.ring(0.40, 0.04, 0.34, 0.10), L(0.10, [-0.10, 0.0], [0.10, 0.0]))], ["#d8f4ff", 0.06, many(C(-0.40, 0.04, 0.26), C(0.40, 0.04, 0.26))]);
  t("tea", "#5f8f45", [cream, 0.20, poly([-0.44, -0.16], [0.44, -0.16], [0.34, 0.60], [-0.34, 0.60])], ["#9fd05a", 0.18, many(P => P.ellipse(-0.18, -0.46, 0.28, 0.13, 0.7), P => P.ellipse(0.20, -0.50, 0.28, 0.13, -0.7))]);
  t("stationery", "#4a90e0", ["#ffc93a", 0.22, R(0, 0, 0.34, 1.16, 0.05, 0.78)], [cream, 0.10, poly([-0.52, 0.28], [-0.28, 0.52], [-0.64, 0.64])], ["#ff7d7d", 0.12, R(0.42, -0.42, 0.34, 0.22, 0.05, 0.78)]);
  t("fishmonger", "#2a8fc8", [white, 0.22, many(P => P.ellipse(-0.10, 0, 0.58, 0.32), poly([0.34, 0], [0.76, -0.34], [0.76, 0.34]))], [ink, 0.06, C(-0.40, -0.08, 0.08)]);
  t("greengrocer", "#58b04a", ["#f0503e", 0.24, many(C(-0.20, 0.12, 0.44), C(0.20, 0.12, 0.44))], ["#2f7a3a", 0.14, many(L(0.10, [0, -0.20], [0.06, -0.56]), P => P.ellipse(0.28, -0.48, 0.24, 0.12, -0.4))]);
  t("ceramics", "#4f7fa8", [cream, 0.22, many(R(0, -0.52, 0.44, 0.22, 0.08), P => P.ellipse(0, 0.10, 0.50, 0.50), R(0, 0.56, 0.46, 0.16, 0.05))], ["#2f5fd0", 0.05, R(0, 0.06, 0.90, 0.13, 0.05)]);
  t("records", "#e8557a", [ink, 0.16, C(0, 0, 0.72)], ["#ffc93a", 0.10, C(0, 0, 0.27)], [ink, 0.04, C(0, 0, 0.07)]);
  t("bicycles", "#f0803c", ...I.bike.layers);
  t("toys", "#ffc93a", ["#e5392f", 0.22, C(0, 0.06, 0.64)], [cream, 0.10, P => P.ellipse(0, 0.04, 0.42, 0.34)], [ink, 0.05, many(C(-0.17, 0.0, 0.09), C(0.17, 0.0, 0.09), L(0.07, [-0.12, 0.22], [0.12, 0.22]))]);
  t("izakaya", "#4a2a20", ["#f0442e", 0.24, P => P.ellipse(0, 0.02, 0.50, 0.58)], [ink, 0.12, many(R(0, -0.60, 0.46, 0.15, 0.04), R(0, 0.62, 0.46, 0.15, 0.04))], [cream, 0.06, many(R(0, -0.10, 0.50, 0.09, 0.03), R(0, 0.14, 0.50, 0.09, 0.03), R(0, 0.02, 0.09, 0.50, 0.03))]);
  t("soba", "#4a5a8a", ["#c8a070", 0.18, R(0, 0.24, 1.30, 0.50, 0.08)], [cream, 0.16, many(A(-0.28, 0.04, 0.24, 0.10, Math.PI, 0), A(0.24, 0.04, 0.24, 0.10, Math.PI, 0), A(0, -0.04, 0.24, 0.10, Math.PI, 0))], ["#8a4a2a", 0.08, L(0.08, [-0.54, -0.52], [0.60, -0.36])]);
  t("curry", "#f0a030", [white, 0.18, P => P.ellipse(0, 0.10, 0.76, 0.48)], ["#a8541e", 0.14, P => P.ellipse(0.22, 0.12, 0.46, 0.34)], ["#ff8a3a", 0.10, many(C(0.14, 0.02, 0.11), C(0.40, 0.18, 0.11))]);
  t("wagashi", "#8fbf6a", ["#a8703a", 0.08, L(0.10, [0, 0.82], [0, -0.80])], ["#ff9fc0", 0.24, C(0, -0.44, 0.27)], [white, 0.24, C(0, 0.04, 0.27)], ["#7fbf5a", 0.24, C(0, 0.52, 0.27)]);
  t("sake", "#3a5a8a", [white, 0.22, many(R(-0.14, -0.50, 0.24, 0.40, 0.06), P => P.ellipse(-0.14, 0.20, 0.34, 0.46))], [cream, 0.18, poly([0.28, 0.24], [0.70, 0.24], [0.62, 0.64], [0.36, 0.64])], ["#e5392f", 0.06, C(-0.14, 0.18, 0.14)]);
  t("kimono", "#7a3f8f", ["#ffb0c8", 0.20, many(R(0, 0.10, 0.64, 1.20, 0.05), R(0, -0.24, 1.40, 0.44, 0.06))], ["#ffd76a", 0.12, R(0, 0.06, 0.66, 0.24, 0.04)], ["#7a3f8f", 0.05, many(L(0.07, [-0.14, -0.48], [0.04, -0.14]), L(0.07, [0.14, -0.48], [-0.04, -0.14]))]);
  t("tailor", "#46566a", ["#e5392f", 0.20, R(0, 0.10, 0.44, 0.70, 0.04)], [cream, 0.18, many(R(0, -0.34, 0.76, 0.20, 0.06), R(0, 0.52, 0.76, 0.20, 0.06))], [white, 0.12, L(0.07, [0.56, -0.62], [0.56, 0.66])]);
  t("boutique", "#f08fa8", [ink, 0.20, many(poly([-0.20, -0.56], [0.20, -0.56], [0.16, -0.06], [0.56, 0.62], [-0.56, 0.62], [-0.16, -0.06]))], ["#ffd76a", 0.10, R(0, -0.04, 0.36, 0.11, 0.03)]);
  t("shoes", "#b07a4a", [ink, 0.22, poly([-0.66, -0.30], [-0.20, -0.30], [0.08, 0.06], [0.58, 0.14], [0.72, 0.38], [-0.66, 0.38])], [cream, 0.10, R(0.02, 0.44, 1.40, 0.13, 0.05)]);
  t("watches", "#3a4a6a", ["#f0c55e", 0.18, C(0, 0, 0.64)], [white, 0.08, C(0, 0, 0.50)], [ink, 0.08, many(L(0.09, [0, 0], [0, -0.34]), L(0.09, [0, 0], [0.24, 0.12]))]);
  t("camera", "#d8483a", [ink, 0.18, many(R(0, 0.10, 1.34, 0.86, 0.16), R(-0.10, -0.36, 0.48, 0.24, 0.06))], ["#9fd8ff", 0.14, C(0, 0.10, 0.32)], [ink, 0.05, C(0, 0.10, 0.17)]);
  t("butcher", "#f6e8de", ["#e0503e", 0.22, P => P.ellipse(0, 0.04, 0.70, 0.50, -0.3)], [white, 0.10, many(C(0.24, -0.06, 0.16), A(0, 0.04, 0.46, 0.08, 0.6, 2.6))]);
  t("bento", "#3f8f5a", [ink, 0.14, R(0, 0, 1.36, 1.06, 0.14)], [white, 0.14, R(-0.32, 0, 0.56, 0.80, 0.08)], ["#e5392f", 0.10, C(-0.32, 0, 0.14)], ["#ffc93a", 0.14, R(0.32, -0.22, 0.52, 0.34, 0.07)], ["#ff8a4a", 0.14, R(0.32, 0.22, 0.52, 0.34, 0.07)]);
  t("ramenbar", "#e8692a", ...I.ramen.layers);
  t("salon", "#c98fd0", [white, 0.20, many(L(0.12, [-0.30, -0.64], [0.22, 0.26]), L(0.12, [0.30, -0.64], [-0.22, 0.26]), P => P.ring(-0.30, 0.44, 0.24, 0.10), P => P.ring(0.30, 0.44, 0.24, 0.10))]);
  t("laundry", "#4ac0e0", [white, 0.18, R(0, 0, 1.12, 1.28, 0.14)], ["#2f6bff", 0.14, C(0, 0.12, 0.40)], ["#c8f0ff", 0.08, C(-0.04, 0.08, 0.24)], ["#ffb347", 0.08, C(0.34, -0.46, 0.09)]);
  t("antiques", "#6a5a8a", ["#f0c55e", 0.20, many(R(0, -0.46, 0.70, 0.13, 0.05), R(0, 0.58, 0.70, 0.13, 0.05), poly([-0.32, -0.40], [0.32, -0.40], [0.06, 0.06], [0.32, 0.52], [-0.32, 0.52], [-0.06, 0.06]))]);
  t("usedbooks", "#5f7f6a", ...I.books.layers);
  t("dagashi", "#ffb0c0", ["#e8447a", 0.22, many(C(0, 0, 0.36), poly([-0.28, 0], [-0.80, -0.32], [-0.80, 0.32]), poly([0.28, 0], [0.80, -0.32], [0.80, 0.32]))], [white, 0.07, many(L(0.09, [-0.16, -0.22], [0.04, 0.26]), L(0.09, [0.08, -0.26], [0.24, 0.14]))]);
  t("guitars", "#3a3048", ["#e8903a", 0.22, many(C(-0.26, 0.36, 0.38), C(0.0, 0.06, 0.28))], [cream, 0.12, L(0.12, [0, 0.04], [0.52, -0.56])], [ink, 0.06, C(-0.16, 0.24, 0.13)], ["#e8903a", 0.12, R(0.60, -0.64, 0.24, 0.30, 0.05, 0.72)]);
  t("hardware", "#5a86b0", ["#a8683a", 0.18, L(0.18, [-0.36, 0.62], [0.16, -0.18])], ["#e8ecf0", 0.22, R(0.20, -0.34, 0.90, 0.36, 0.08, 0.58)]);

  // ---- what the places are ------------------------------------------------------------------------------------------------------------------
  // [what it is, what it sells, about the chain, things only this branch can say (picked by where it stands)]
  D.chains = {
    eleven: ["Convenience store", "Onigiri, bento, hot coffee, umbrellas", "The chain that is never closed. There is an 11 Eleven within a short walk of almost anywhere a salaryman can be tired.", ["The hot case is refilled at six every morning.", "The night clerk has seen everything.", "The copier here has never worked.", "Good bench outside for a quick dinner."]],
    petmart: ["Convenience store", "Drinks, sandwiches, pet food, magazines", "Began as a pet shop, added sandwiches, never looked back. Your neighbourhood store, whoever your neighbour is.", ["The shop cat is called Manager.", "Cheapest canned coffee in the ward.", "Dogs get a biscuit at the till.", "The magazine rack is a place of study."]],
    ramen: ["Ramen shop", "Shoyu, miso and tonkotsu ramen, gyoza", "Menya Ippai means a full bowl, and it is meant as a promise. Open late for everyone who missed dinner.", ["The broth here has been going for eleven years.", "Six counter seats and a queue.", "Ask for the noodles firm.", "The master does not talk before midnight."]],
    sushi: ["Conveyor sushi", "Plates from ¥150, miso soup, green tea", "Sushi that comes to you on a belt. Cheap, cheerful and very hard to stop.", ["The belt runs a little fast here.", "Fifteen plates earns you a small prize.", "Popular with families at the weekend.", "Salmon goes first. Sit upstream."]],
    sushiya: ["Sushi counter", "Omakase, seasonal nigiri, good sake", "Kōryū has a handful of seats and no menu. You sit, the chef decides, and the bill is a surprise.", ["Booked by company accounts most nights.", "The cedar counter is a single plank.", "Lunch is the affordable way in."]],
    arms: window.LAWFUL && LAWFUL.on ? ["Hardware shop", "Hand tools, light bulbs, paint, shoji paper", "An ironmonger of the old sort. If it holds a house together, it is in one of the drawers.", ["Keys are cut while you wait.", "Kitchen knives are sharpened on Thursdays.", "The owner knows which drawer without looking."]] : ["Hardware, by appointment", "Tools at the front, something else at the back", "Kanamono sells hammers to most people. Regulars are shown to the other room.", ["The owner never asks what it is for.", "Cash is preferred here.", "The shutter is often half down."]],
    pharmacy: ["Pharmacy", "Medicine, cosmetics, energy drinks", "Kusuri Plus patches up the city one sachet at a time. Health drinks are in the fridge by the door.", ["Points day is Tuesday.", "The pharmacist recommends sleep.", "Large wall of eye drops."]],
    kustoms: ["Car workshop", "Tuning, brakes, tyres, paint", "Konto Kustoms takes in an ordinary car and gives back something your manager should not see. Drive in through the roller door.", ["Fresh paint also confuses the police.", "You can hear this one two streets away.", "They will not work on bicycles."]],
    books: ["Bookshop", "Novels, manga, magazines", "Hon-no-Mori means forest of books, and people do get lost in it. Reading something helps with stress.", ["Staff picks are on the left table.", "The manga floor is the busy one.", "Quiet enough to hear the trains."]],
    clothes: ["Menswear", "Suits, shirts, ties, socks", "Suit Select has dressed half the offices in Konto. Two suits are cheaper than one, somehow.", ["Alterations take a day.", "Busiest the week before April.", "The tie wall is sorted by mood."]],
    dokoto: ["Electronics store", "Phones, cameras, televisions, games", "Dokoto Camera stacks it high over several loud floors. You will leave humming the song.", ["The demo consoles are always taken.", "Televisions are delivered to your home.", "Ask about last year's phone."]],
    plaza: ["Department store", "Four floors of clothes, food and gifts", "Konto Plaza is where the city goes when it rains. Food hall at the bottom, views at the top.", ["Meet under the clock.", "The food hall discounts after seven."]],
    police: ["Police station", "Lost property, directions, cells", "Hand things in here and people will think well of you. Come in with stars on and you will be staying.", ["The desk officer knows every street.", "Bail is paid at the front desk."]],
    capsule: ["Capsule hotel", "A bed by the night, hot bath, lockers", "For the last train you did not catch. Sleeping here clears your stress and saves your game.", ["Ask for an upper pod.", "Checkout is at ten, firmly.", "The bath is better than the bed."]],
    airport: ["Airport terminal", "Tickets, check-in, duty free", "Flights to Seoul, the Kohana Islands and Ryūjima. The holiday you keep putting off starts at this desk.", ["Be early. Security is slow."]]
  };
  const SHOPS = {
    bakery: ["Bakery", "Milk bread, melon pan, curry buns", "Baked on the premises. The smell reaches the crossing by seven."], florist: ["Florist", "Cut flowers, bouquets, pot plants", "Buckets of whatever is in season, out on the pavement."],
    kissaten: ["Coffee house", "Siphon coffee, thick toast, cream soda", "A proper kissaten: dark wood, slow coffee and nobody in a hurry."], barber: ["Barber", "Cuts, hot towel shaves", "Two chairs, one radio, and a pole that has turned since opening day."],
    optician: ["Optician", "Glasses, lenses, eye tests", "Frames on every wall and a chart you already know by heart."], tea: ["Tea merchant", "Sencha, hōjicha, tea tins", "Tea roasted in the window and weighed out by hand."],
    stationery: ["Stationer", "Pens, notebooks, wrapping paper", "Every pen can be tried. Most people stay longer than they meant to."], fishmonger: ["Fishmonger", "Today's catch, sashimi, dried fish", "Up from the harbour this morning and sold loudly until it is gone."],
    greengrocer: ["Greengrocer", "Fruit and vegetables by the crate", "Seasonal boxes stacked on the street, with prices in thick red pen."], ceramics: ["Pottery shop", "Bowls, cups, vases", "Hand-thrown pieces from small kilns. No two bowls match, on purpose."],
    records: ["Record shop", "Second-hand vinyl, city pop, jazz", "Crates to dig through and an owner who will judge what you pick."], bicycles: ["Bicycle shop", "City bikes, repairs, lights", "Punctures mended while you wait, if you wait quietly."],
    toys: ["Toy shop", "Model kits, daruma, board games", "Three generations of toys on one set of shelves."], izakaya: ["Izakaya", "Yakitori, cold beer, small plates", "Red lanterns, smoke from the grill and a seat for one more colleague."],
    soba: ["Soba house", "Handmade buckwheat noodles, tempura", "Cut by hand before opening. When the dough is gone, so is lunch."], curry: ["Curry house", "Katsu curry, naan, lassi", "Ten levels of spice. Nobody on the staff has finished a ten."],
    wagashi: ["Sweet shop", "Dango, mochi, seasonal sweets", "Sweets shaped like the month you are in, made to go with tea."], sake: ["Sake shop", "Local sake, shōchū, plum wine", "Bottles from small breweries, and a tasting cup if you ask nicely."],
    kimono: ["Kimono shop", "Kimono, obi, fabric", "Silk by the roll, and someone who knows exactly how to fold it."], tailor: ["Tailor", "Made-to-measure suits, repairs", "Measured once, remembered for life."],
    boutique: ["Boutique", "Dresses, bags, accessories", "A small rail of clothes, chosen with great confidence."], shoes: ["Shoe shop", "Leather shoes, resoling, polish", "Good shoes and the means to keep them that way."],
    watches: ["Watch shop", "Watches, clocks, repairs", "Forty clocks, all agreeing. The last quiet trade on the street."], camera: ["Camera shop", "Film cameras, lenses, prints", "Old lenses behind glass and one-hour prints at the back."],
    butcher: ["Butcher", "Wagyu, pork, hot croquettes", "Come for the meat, leave eating a croquette."], bento: ["Bento shop", "Lunch boxes, fried chicken, rice", "Lunch packed while you point. The office knows the phone number."],
    ramenbar: ["Ramen bar", "House ramen, egg, extra noodles", "One pot, one recipe, one row of stools."], salon: ["Hair salon", "Cut, colour, treatment", "Magazines, green tea and a very careful fringe."],
    laundry: ["Launderette", "Coin washers, dryers, ironing", "Open all hours. A warm place to wait out the rain."], antiques: ["Antiques", "Clocks, ceramics, curios", "Everything here used to belong to somebody more interesting."],
    usedbooks: ["Second-hand books", "Old paperbacks, maps, prints", "Carts of paperbacks outside, and the good ones hidden inside."], dagashi: ["Penny sweets", "Ramune, rice crackers, tiny toys", "A pocketful of coins still buys a pocketful of sweets."],
    guitars: ["Guitar shop", "Guitars, strings, amplifiers", "You may play anything except that song."], hardware: ["Hardware store", "Tools, paint, screws by weight", "If it is made of metal and small, it is in one of these drawers."]
  };
  D.trades = SHOPS;
  D.foodTrades = { bakery: 1, kissaten: 1, izakaya: 1, soba: 1, curry: 1, wagashi: 1, sake: 1, butcher: 1, bento: 1, ramenbar: 1, dagashi: 1, tea: 1, fishmonger: 1, greengrocer: 1 };
  D.foodChains = { ramen: 1, sushi: 1, sushiya: 1, eleven: 1, petmart: 1 };

  // ---- the landmarks: [kind, about it, how you visit it] --------------------------------------------------------------------------------------
  D.places = {
    home: ["Family home", "The old wooden house in Mizuho where Seiko grew up. The persimmon tree is older than he is, and the bath is still the best one on the island.", "Go home to Mizuho."],
    soti: ["SOTI head office", "The tallest building in Konto, and where Seiko works. Lobby and atrium at the bottom, forty floors of open plan, and Akio somewhere near the top.", "Walk in through the lobby doors."],
    central: ["Main station", "Every line in the country ends here. Shops and food halls fill the floors below the platforms, and half a million people a day pretend to know the way out.", "Step into the concourse."],
    castle: ["Castle", "The old keep of the lords of Konto, on its stone base inside the moat. The city grew around it and has never quite dared to look down on it.", "Cross the bridge to the castle."],
    parliament: ["Parliament", "Where Konto is governed, slowly, behind a long stone front and a stepped tower.", "Walk up to the front."],
    bank: ["Bank headquarters", "Flagship tower of the Konto Central Bank, facing the castle across the moat. The lending rate is decided on the thirty-eighth floor.", "Visit the square outside."],
    broadcast: ["Television studios", "Studios and a transmitter for the national broadcaster. If it happened in Konto, it was on from here by seven.", "Visit the studios."],
    government: ["City hall", "A broad hall full of counters, queues and stamped paper. Take a number, and something to read.", "Visit the plaza."],
    scramble: ["Famous crossing", "Every light goes red at once and a thousand people walk at each other. Somehow nobody collides.", "Cross it on foot."],
    shrine: ["Shrine", "A red gate, an offering box and a little quiet. Two bows, two claps, one bow.", "Walk through the gate."],
    station: ["Railway station", "", "Go inside the station."],
    airport: ["Airport", "", "Go to the terminal."],
    flyschool: ["Flying school", "Lessons, a pilot's licence, and aircraft to hire once you hold one. Ask for Arai at the desk. The first lesson is free.", "Go into the hangar."],
    onsen: ["Hot spring", "Outdoor baths with a view and steam coming off the rocks. Nothing takes stress away faster.", "Visit the bathhouse."],
    ski: ["Ski resort", "Chairlifts, long runs and a summit you can see from the capital on a clear day.", "Visit the slopes."],
    holiday: ["Holiday destination", "", "Fly there from an airport."],
    lighthouse: ["Lighthouse", "It has kept boats off these rocks for a hundred years, and it still whistles in a strong wind.", "Find it on the coast."],
    windfarm: ["Wind farm", "Twelve white turbines on a hill, turning whenever Konto breathes out.", "Find it in the hills."],
    summit: ["Summit shrine", "A small shrine at the end of a long climb. Most people come for the view and stay for their breath.", "Reach the summit."],
    mast: ["Relay mast", "It carries every television and phone signal over the mountains.", "Find it in the hills."],
    lookout: ["Lookout", "A rail, a bench and a coin telescope. Good place to stop the car.", "Drive up to it."],
    farm: ["Farm", "Rice, vegetables and a small white truck. The stall by the gate runs on trust.", "Find it in the country."],
    camp: ["Campground", "Tents under the trees by running water, far from any inbox.", "Find it in the country."],
    rest: ["Roadside station", "Local food, clean toilets and the best soft ice cream on the coast road.", "Stop there on a drive."]
  };
  D.holidays = { seoul: "Hangang at night, neon, and fried chicken at two in the morning.", kohana: "White sand, one road and no deadlines.", ryujima: "A volcano with a hot spring and a ferry." };
})();
