// The footways of one avenue are cut along the carriageway of another (roadCuts in Web/konto.html). Checks, at random points, that what is
// left covers exactly the footway outside the other roads. Run: node Game/tools/road-cuts-test.mjs
import fs from "node:fs";
const html = fs.readFileSync(new URL("../../Web/konto.html", import.meta.url), "utf8");
const src = html.slice(html.indexOf("function roadCuts("), html.indexOf("function buildRoadSurfaces("));
const roadCuts = new Function(src + "; return roadCuts;")();
const inPoly = (P, x, z) => { let s = 0; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], c = (b[0] - a[0]) * (z - a[2]) - (b[2] - a[2]) * (x - a[0]); if (Math.abs(c) < 1e-9) continue; if (s && Math.sign(c) !== s) return false; s = Math.sign(c); } return true; };
const dist = (x, z, a, b) => { const dx = b[0] - a[0], dz = b[2] - a[2], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[2]) * dz) / (dx * dx + dz * dz))); return Math.hypot(x - a[0] - dx * t, z - a[2] - dz * t); };
let bad = 0, cut = 0, n = 0;
for (let k = 0; k < 300; k++) {
  const ang = Math.random() * 3, cx = 200, cz = 200, d = [Math.cos(ang) * 150, Math.sin(ang) * 150], hw = 5 + Math.random() * 9;
  const other = { halfWidth: hw, pts: [[cx - d[0], 0, cz - d[1]], [cx, 0, cz], [cx + d[0], 0, cz + d[1]]] };
  const own = { halfWidth: 8, pts: [[0, 0, 190], [200, 0, 190], [400, 0, 190]] };
  const left = roadCuts([own, other]), x = 200 + (Math.random() - 0.5) * 50, quad = [[x, 1, 198, 0], [x + 4, 1, 198, 4], [x + 4, 1, 202.4, 4], [x, 1, 202.4, 0]], P = left(quad, 0);
  if (P.length !== 1 || P[0] !== quad) cut++;
  for (let i = 0; i < 60; i++) {
    const px = x + Math.random() * 4, pz = 198 + Math.random() * 4.4, dd = Math.min(dist(px, pz, other.pts[0], other.pts[1]), dist(px, pz, other.pts[1], other.pts[2])) - hw - 0.12;
    if (Math.abs(dd) < 1e-3) continue;
    const c = P.filter(q => inPoly(q, px, pz)).length; n++; if (c !== (dd > 0 ? 1 : 0)) bad++;
  }
  // (a kerb is a line: what is left of it lies outside too)
  left([[x, 1, 198, 0.8], [x + 4, 1, 198, 0.8]], 0).forEach(e => { const mx = (e[0][0] + e[1][0]) / 2, mz = (e[0][2] + e[1][2]) / 2; if (e.length !== 2 || dist(mx, mz, other.pts[0], other.pts[2]) < hw) bad++; });
}
console.log((bad || !cut ? "FAIL" : "ok") + "  " + n + " points, " + cut + " of 300 pieces cut, " + bad + " wrong");
process.exit(bad || !cut ? 1 : 0);
