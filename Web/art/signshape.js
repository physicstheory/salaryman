// SignShape: every sign in the game is a board with rounded corners, and nothing written on one runs off it.
//
//   SignShape.geo(w, h)            a flat sign face, w x h metres, rounded (instead of a PlaneGeometry; uv 0..1 over the whole board)
//   SignShape.geo(w, h, d)         a rounded board d thick, +z its front; groups 0 the edge, 1 the front, 2 the back (each face reads the right way round)
//   SignShape.mats(edge, front, back)   the material list for those groups
//   SignShape.points(w, h, r)      the outline, anticlockwise from the bottom right; triangles are the fan (0, i, i + 1). For meshes built by hand
//   SignShape.border(g, x, y, w, h, inset, line)     a painted border that follows the corners
//   SignShape.text(g, str, x, y, maxW, px, font)     lettering that shrinks until it fits; font is a function of the size, or "800 {}px Arial"
//   SignShape.K                    the corner, as a share of the board's short side
//
// The corner is cut in the shape of the board, not painted with see-through pixels, so it stays crisp at any distance.
(function () {
  "use strict";
  const S = globalThis.SignShape = { K: 0.22, SEG: 4 };
  S.radius = (w, h) => Math.min(w, h) * S.K;
  S.points = function (w, h, r, seg) {
    r = Math.min(r === undefined ? S.radius(w, h) : r, w / 2, h / 2); seg = seg || (r > Math.min(w, h) * 0.49 ? 10 : S.SEG);      // (a disc needs more sides than a corner)
    const out = [], x = w / 2 - r, y = h / 2 - r;
    for (let c = 0; c < 4; c++) for (let i = 0; i <= seg; i++) { const a = (c - 1 + i / seg) * Math.PI / 2, nx = Math.cos(a), ny = Math.sin(a); out.push([(c < 2 ? x : -x) + nx * r, (c === 1 || c === 2 ? y : -y) + ny * r, nx, ny]); }
    return out;
  };
  const cache = new Map();
  S.geo = function (w, h, d, r) {
    const key = [w, h, d || 0, r === undefined ? "" : r].map(v => typeof v === "number" ? v.toFixed(4) : v).join("|"); if (cache.has(key)) return cache.get(key);
    const T = globalThis.THREE || S.T, P = S.points(w, h, r), n = P.length, p = [], no = [], u = [], ix = [], g = new T.BufferGeometry();
    const face = (s, z) => { const b = p.length / 3; P.forEach(q => { p.push(q[0], q[1], z); no.push(0, 0, s); u.push(s > 0 ? q[0] / w + 0.5 : 0.5 - q[0] / w, q[1] / h + 0.5); }); for (let i = 1; i < n - 1; i++) s > 0 ? ix.push(b, b + i, b + i + 1) : ix.push(b, b + i + 1, b + i); };
    if (!d) face(1, 0);
    else {
      for (let i = 0; i <= n; i++) { const q = P[i % n]; for (const z of [d / 2, -d / 2]) { p.push(q[0], q[1], z); no.push(q[2], q[3], 0); u.push(q[0] / w * 0.97 + 0.5, q[1] / h * 0.97 + 0.5); } }
      for (let i = 0; i < n; i++) { const a = i * 2; ix.push(a, a + 1, a + 3, a, a + 3, a + 2); }
      g.addGroup(0, n * 6, 0); face(1, d / 2); g.addGroup(n * 6, (n - 2) * 3, 1); face(-1, -d / 2); g.addGroup(n * 6 + (n - 2) * 3, (n - 2) * 3, 2);
    }
    g.setAttribute("position", new T.Float32BufferAttribute(p, 3)); g.setAttribute("normal", new T.Float32BufferAttribute(no, 3)); g.setAttribute("uv", new T.Float32BufferAttribute(u, 2)); g.setIndex(ix);
    g.userData.sign = true; g.computeBoundingSphere(); g.computeBoundingBox(); cache.set(key, g); return g;
  };
  S.mats = (edge, front, back) => [edge, front, back || edge];
  // many boards in one mesh: [{ w, h, d, x, y, z, ry, turn }]; turn: the quarter turn that stands a board out from the wall it is fixed to
  S.merge = function (list) {
    const T = globalThis.THREE || S.T, p = [], no = [], u = [], ix = [], g = new T.BufferGeometry();
    list.forEach(o => { const a = S.geo(o.w, o.h, o.d, o.r), A = a.attributes, b = p.length / 3, ry = (o.ry || 0) + (o.turn || 0), c = Math.cos(ry), s = Math.sin(ry);
      for (let i = 0; i < A.position.count; i++) { const x = A.position.getX(i), z = A.position.getZ(i), nx = A.normal.getX(i), nz = A.normal.getZ(i); p.push(o.x + x * c + z * s, o.y + A.position.getY(i), o.z - x * s + z * c); no.push(nx * c + nz * s, A.normal.getY(i), -nx * s + nz * c); u.push(A.uv.getX(i), A.uv.getY(i)); }
      for (let i = 0; i < a.index.count; i++) ix.push(b + a.index.getX(i)); });
    g.setAttribute("position", new T.Float32BufferAttribute(p, 3)); g.setAttribute("normal", new T.Float32BufferAttribute(no, 3)); g.setAttribute("uv", new T.Float32BufferAttribute(u, 2)); g.setIndex(ix); g.computeBoundingSphere(); return g;
  };

  // ---- paint -----------------------------------------------------------------------------------------------------------------------------------
  S.path = function (g, x, y, w, h, r) { r = Math.max(0, Math.min(r, w / 2, h / 2)); g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
  S.border = function (g, x, y, w, h, inset, line) { if (line) g.lineWidth = line; S.path(g, x + inset, y + inset, w - inset * 2, h - inset * 2, S.radius(w, h) - inset); g.stroke(); };
  S.fill = function (g, x, y, w, h, inset) { S.path(g, x + inset, y + inset, w - inset * 2, h - inset * 2, S.radius(w, h) - inset); g.fill(); };
  // the width of the ink itself: a slanted or swashed letter reaches past the width the font gives it
  S.ink = function (g, t) { const m = g.measureText(t); return m.actualBoundingBoxLeft === undefined ? m.width : Math.max(m.width, m.actualBoundingBoxLeft + m.actualBoundingBoxRight); };
  S.fit = function (g, t, maxW, px, font) {
    const set = z => { g.font = typeof font === "function" ? font(z) : font.replace("{}", z); }; px = Math.max(1, px); set(px);
    for (let k = 0; k < 6; k++) { const w = S.ink(g, t); if (w <= maxW) break; px = Math.max(1, Math.floor(px * Math.min(0.98, maxW / w) * 10) / 10); set(px); }
    return px;
  };
  S.text = function (g, t, x, y, maxW, px, font) { px = S.fit(g, t, maxW, px, font); g.fillText(t, x, y); return px; };
})();
