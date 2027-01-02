// Watches every word painted on a canvas, then checks it against the board the canvas is hung on: no ink past the board's edge or its round corners.
// Loaded before the game's own scripts (signs-test.mjs, or INIT=Game/tools/signs-audit.js with repl.mjs). Then: SIGN_AUDIT.scene(root) or .painter(...).
(function () {
  const P = CanvasRenderingContext2D.prototype, A = window.SIGN_AUDIT = { on: true }, LOG = new WeakMap(), log = c => LOG.get(c) || (LOG.set(c, []), LOG.get(c));
  const at = (m, x, y) => [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f];
  const word = (g, t, x, y, maxW, line) => {
    t = String(t); if (!A.on || !t.trim() || !g.globalAlpha) return; const q = g.measureText(t); let l = q.actualBoundingBoxLeft, r = q.actualBoundingBoxRight, k = maxW !== undefined && q.width > maxW ? maxW / q.width : 1; l *= k; r *= k;
    const m = g.getTransform(), e = line / 2, c = [[x - l - e, y - q.actualBoundingBoxAscent - e], [x + r + e, y - q.actualBoundingBoxAscent - e], [x + r + e, y + q.actualBoundingBoxDescent + e], [x - l - e, y + q.actualBoundingBoxDescent + e]].map(p => at(m, p[0], p[1]));
    const L = log(g.canvas); L.push({ t, c, squeezed: k < 0.72, px: +(/(\d+(\.\d+)?)px/.exec(g.font) || [0, 0])[1] * Math.hypot(m.c, m.d) }); if (L.length > 6000) L.splice(0, 2000);
  };
  const fill = P.fillText, stroke = P.strokeText, rect = P.fillRect, clear = P.clearRect;
  P.fillText = function (t, x, y, w) { word(this, t, x, y, w, 0); return w === undefined ? fill.call(this, t, x, y) : fill.call(this, t, x, y, w); };
  P.strokeText = function (t, x, y, w) { word(this, t, x, y, w, this.lineWidth); return w === undefined ? stroke.call(this, t, x, y) : stroke.call(this, t, x, y, w); };
  const wipe = (g, x, y, w, h) => { const L = LOG.get(g.canvas); if (!L || !L.length) return; const m = g.getTransform(), a = at(m, x, y), b = at(m, x + w, y + h), X0 = Math.min(a[0], b[0]) - 3, X1 = Math.max(a[0], b[0]) + 3, Y0 = Math.min(a[1], b[1]) - 3, Y1 = Math.max(a[1], b[1]) + 3; LOG.set(g.canvas, L.filter(o => { const cx = (o.c[0][0] + o.c[2][0]) / 2, cy = (o.c[0][1] + o.c[2][1]) / 2; return !(cx > X0 && cx < X1 && cy > Y0 && cy < Y1 && Math.abs(w * h) > 400); })); };
  P.clearRect = function (x, y, w, h) { wipe(this, x, y, w, h); return clear.call(this, x, y, w, h); };
  P.fillRect = function (x, y, w, h) { if (this.globalAlpha === 1 && typeof this.fillStyle === "string" && this.fillStyle[0] === "#") wipe(this, x, y, w, h); return rect.call(this, x, y, w, h); };
  // tris: the board in canvas pixels. Gives the words on it that reach past it, and pairs of words that sit on each other
  A.board = function (canvas, tris) {
    const L = LOG.get(canvas) || [], out = { words: 0, over: [], clash: [] }; let X0 = 1e9, X1 = -1e9, Y0 = 1e9, Y1 = -1e9; for (const t of tris) for (const p of t) { X0 = Math.min(X0, p[0]); X1 = Math.max(X1, p[0]); Y0 = Math.min(Y0, p[1]); Y1 = Math.max(Y1, p[1]); }
    const inside = (x, y) => tris.some(([a, b, c]) => { const s = (p, q) => (q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (x - p[0]), i = s(a, b), j = s(b, c), k = s(c, a); return (i >= -1e-3 && j >= -1e-3 && k >= -1e-3) || (i <= 1e-3 && j <= 1e-3 && k <= 1e-3); });
    const on = L.filter(o => { const x = (o.c[0][0] + o.c[2][0]) / 2, y = (o.c[0][1] + o.c[2][1]) / 2; return x > X0 && x < X1 && y > Y0 && y < Y1 && inside(x, y); }); out.words = on.length; const tol = Math.max(1, Math.min(X1 - X0, Y1 - Y0) * 0.012);
    for (const o of on) { const mx = (o.c[0][0] + o.c[2][0]) / 2, my = (o.c[0][1] + o.c[2][1]) / 2; if (!o.c.every(p => { const d = Math.hypot(p[0] - mx, p[1] - my) || 1, k = Math.max(0, 1 - tol * 1.6 / d); return inside(mx + (p[0] - mx) * k, my + (p[1] - my) * k); })) out.over.push(o.t); }
    const box = o => [Math.min(...o.c.map(p => p[0])), Math.min(...o.c.map(p => p[1])), Math.max(...o.c.map(p => p[0])), Math.max(...o.c.map(p => p[1]))], B = on.map(box), seen = new Set();
    for (let i = 0; i < on.length && on.length < 120; i++) for (let j = i + 1; j < on.length; j++) { if (on[i].t === on[j].t) continue; const a = B[i], b = B[j], w = Math.min(a[2], b[2]) - Math.max(a[0], b[0]), h = Math.min(a[3], b[3]) - Math.max(a[1], b[1]); if (w > 1 && h > 1 && w * h > 0.06 * Math.min((a[2] - a[0]) * (a[3] - a[1]), (b[2] - b[0]) * (b[3] - b[1]))) { const k = on[i].t + " / " + on[j].t; if (!seen.has(k)) { seen.add(k); out.clash.push(k); } } }
    return out;
  };
  // every painted board under `root`, found by its own triangles: { boards, square: boards with words and four corners, over, clash }
  A.scene = function (root, opt) {
    const R = { boards: 0, words: 0, over: [], clash: [], square: {} }, done = new Set(), max = (opt && opt.max) || 60000, v = new THREE.Vector3();
    root.traverse(o => {
      if (!o.isMesh || !o.geometry || !o.geometry.attributes.uv || o.geometry.attributes.aUvOff) return; const g = o.geometry, mats = [].concat(o.material), parts = Array.isArray(o.material) ? g.groups : [{ start: 0, count: g.index ? g.index.count : g.attributes.position.count, materialIndex: 0 }];
      for (const part of parts) {
        const m = mats[part.materialIndex || 0], c = m && m.map && m.map.image; if (!c || !c.getContext || !LOG.has(c) || !LOG.get(c).length) continue; const key = g.uuid + "|" + part.start + "|" + m.map.uuid; if (done.has(key)) continue; done.add(key);
        const uv = g.attributes.uv, ix = g.index, pos = g.attributes.position, n = Math.min(part.count, max), par = new Map(), find = a => { while (par.get(a) !== a) { par.set(a, par.get(par.get(a))); a = par.get(a); } return a; };
        const id = i => ix ? i : [pos.getX(i), pos.getY(i), pos.getZ(i), uv.getX(i), uv.getY(i)].map(q => q.toFixed(3)).join(), T = [];
        for (let i = part.start; i < part.start + n; i += 3) { const a = [0, 1, 2].map(k => ix ? ix.getX(i + k) : i + k), d = a.map(id); d.forEach(q => par.has(q) || par.set(q, q)); par.set(find(d[1]), find(d[0])); par.set(find(d[2]), find(d[0])); T.push([a, d[0], d]); }
        const sets = new Map(); T.forEach(t => { const k = find(t[1]); (sets.get(k) || sets.set(k, []).get(k)).push(t); });
        const rep = m.map.repeat, off = m.map.offset;
        sets.forEach(S => {
          const tris = S.map(t => t[0].map(i => [(uv.getX(i) * rep.x + off.x) * c.width, (1 - (uv.getY(i) * rep.y + off.y)) * c.height])); if (tris.some(t => t.some(p => p[0] < -3 || p[1] < -3 || p[0] > c.width + 3 || p[1] > c.height + 3))) return;
          const r = A.board(c, tris); if (!r.words) return; R.boards++; R.words += r.words; const verts = new Set(S.flatMap(t => t[2])).size; const nm = (o.name || (o.parent && o.parent.name) || g.type) + "", w = (r.over[0] || (LOG.get(c).find(q => q.t.length > 1) || LOG.get(c)[0]).t);
          v.fromBufferAttribute(pos, S[0][0][0]).applyMatrix4(o.matrixWorld); const where = [v.x, v.y, v.z].map(q => Math.round(q)).join(",");
          if (r.over.length) R.over.push({ nm, t: [...new Set(r.over)].slice(0, 4), where, c: c.width + "x" + c.height }); if (r.clash.length) R.clash.push({ nm, t: r.clash.slice(0, 3), where });
          if (verts <= 4) { const k = nm + " " + c.width + "x" + c.height; (R.square[k] = R.square[k] || { n: 0, t: w, where }).n++; }
        });
      }
    });
    return R;
  };
  // a painter on its own canvas: the whole canvas is the board, its corners r pixels round
  A.painter = function (canvas, x, y, w, h, r) { const O = SignShape.points(w, h, r, 6).map(p => [x + w / 2 + p[0], y + h / 2 - p[1]]), t = []; for (let i = 1; i < O.length - 1; i++) t.push([O[0], O[i], O[i + 1]]); return A.board(canvas, t); };
  A.words = c => (LOG.get(c) || []).map(o => o.t);
})();
