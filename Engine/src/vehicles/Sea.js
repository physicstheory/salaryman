// The sea: one description of the waves that both the picture and the boats use.
//
// The swell, the wind sea on top of it and the breakers on the shore are worked out here on the CPU. The same numbers (`waves`, `breaker`)
// are handed to the water shader as uniforms, and the shader's own copy of the sums is SEA_GLSL below, kept beside the JavaScript it has to
// agree with. So a hull floats on exactly the surface that is drawn: same crests, same place, same moment, in a calm or in a storm.
// Game/tools/sea-test.mjs runs both and compares them.
//
//   const sea = new Sea({ field });            // field: the sea bed and the shore, see buildField()
//   sea.setState({ swell: 1, wind: 0.35 });    // 1 and 0.35: an ordinary fine day; about 1.9 and 1: a storm
//   sea.time = t; sea.advance();               // once a frame, before anything is drawn or floated
//   sea.sample(x, z, out)                      // out: { y, vx, vy, vz, nx, ny, nz }
//
// A wave is a Gerstner wave (a trochoid: sharp crest, flat trough) moving at its deep-water speed. Three long swells of nearly the same
// length and heading run through each other, which is what makes real swell arrive in sets; seven shorter ones are the wind's.
// Near the shore the open-sea waves die down and breakers take over: they follow the distance to the beach, so they always come in
// along it, rear up, topple and run up the sand.

const TAU = Math.PI * 2, G = 9.81;
const deg = a => [Math.cos(a * Math.PI / 180), Math.sin(a * Math.PI / 180)];

// They come in from the open ocean to the south-east: FROM is the way the main swell travels, the headings are off that.
const FROM = 192;
//            heading, length m, swell share m, wind share m
const TRAINS = [
  [18,  152, 0.62, 0.10],
  [27,  121, 0.46, 0.14],
  [4,    88, 0.27, 0.22],
  [-16,  54, 0.08, 0.46],
  [38,   35, 0.04, 0.44],
  [8,    23, 0.02, 0.36],
  [-37, 15.5, 0.01, 0.26],
  [61,  10.4, 0.00, 0.180],
  [-8,   7.1, 0.00, 0.125],
  [84,   4.7, 0.00, 0.080]
];
export const SEA_TRAINS = TRAINS.length;
export const SEA_STATES = {          // what the weather does to it (swell, wind)
  clear: [1.0, 0.36], cloudy: [1.1, 0.46], drizzle: [1.1, 0.42], rain: [1.3, 0.62], storm: [1.95, 1.08], fog: [0.7, 0.16]
};

// The shader's half. Kept word for word with _open, _shore and _at below.
//   uSeaW[i]: direction x, direction z, k, how sharp (Q)    uSeaA[i]: amplitude, phase now, wavelength, 0
//   uSeaB: breaker height, k, phase now, run-up height      uSeaS: sum of the amplitudes, clock for the slow changes
//   tShore: distance to the shore (+ seaward, m), direction to the shore x, z (length = how open it is), shelter
export const SEA_GLSL = `
uniform vec4 uSeaW[SEA_N]; uniform vec4 uSeaA[SEA_N]; uniform vec4 uSeaB; uniform vec2 uSeaS;
// the crests wander a little: no wave is a ruled line, and the trains never weave a pattern
vec2 seaBend(vec2 p) { return p + vec2(7.0 * sin(p.y * 0.019 + 1.0) + 3.1 * sin(p.y * 0.047 - p.x * 0.013), 6.0 * sin(p.x * 0.016 + 2.0) + 2.7 * sin(p.x * 0.053 + p.y * 0.021)); }
float seaOpen(float depth, vec4 s) {
  float q = 0.34 * max(depth, 0.0) / max(uSeaS.x, 1e-3);
  return q / pow(1.0 + q * q * q, 1.0 / 3.0) * (0.22 + 0.78 * smoothstep(20.0, 170.0, s.x)) * smoothstep(-2.0, 12.0, s.x) * s.w;
}
// breakers: x height, y its slope in the seaward direction, z how freshly broken the water is (fray: how ragged its front edge, in radians), w shoreward push
vec4 seaShore(vec2 p, float depth, vec4 s, float fray) {
  if (s.x > 190.0 || s.x < -34.0 || uSeaB.x <= 0.0) return vec4(0.0);
  float open = min(length(s.yz), 1.0);
  float jit = 1.3 * sin(p.x * 0.013 + p.y * 0.004) + 1.1 * sin(p.y * 0.017 - p.x * 0.006 + 2.0);
  float f = uSeaB.y * s.x + uSeaB.z + jit;
  float set = 0.66 + 0.34 * sin(p.x * 0.021 + p.y * 0.016 + uSeaS.y * 0.11) * sin(p.y * 0.019 - p.x * 0.009 - uSeaS.y * 0.07 + 1.0);
  float rear = 1.0 - smoothstep(58.0, 185.0, s.x);
  float A = uSeaB.x * open * set * s.w * rear * mix(0.22, 1.0, smoothstep(2.0, 38.0, s.x));
  A = min(A, 0.74 * max(depth, 0.0) + 0.02);
  float lean = 0.62 * rear, g = f - lean * (1.0 - cos(f));
  float c = 0.5 + 0.5 * cos(g), h = A * (c * c * c - 0.3125);
  float dh = -A * 1.5 * c * c * sin(g) * (1.0 - lean * sin(f)) * uSeaB.y;
  float run = (1.0 - smoothstep(6.0, 34.0, abs(s.x))) * open * set * s.w;
  float r = uSeaB.w * run * (0.35 + 0.65 * sin(uSeaB.z + jit - 0.9));
  float q = fract((f + 0.55 + fray) / 6.2831853);
  float fresh = (1.0 - smoothstep(50.0, 92.0, s.x)) * smoothstep(-30.0, -4.0, s.x) * exp(-2.0 * q) * smoothstep(0.0, 0.035, q) * open * set * s.w;
  return vec4(h + r, dh, fresh, max(h, 0.0) * 0.9 * rear);
}
`;

const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };

export class Sea {
  constructor(opts = {}) {
    this.level = opts.level || 0;
    this.time = 0;
    this.field = opts.field || null;
    this.still = false;                  // true: drawn flat (no mesh to carry waves), so floated flat
    this.waves = TRAINS.map((w, i) => {
      const d = deg(FROM + w[0]), k = TAU / w[1];
      return { dx: d[0], dz: d[1], k: k, w: Math.sqrt(G * k), a: 0, q: 1, L: w[1], ph0: (i * 2.399) % TAU, ph: 0 };
    });
    this.breaker = { A: 0, k: TAU / 36, w: TAU / 8.2, ph: 0, run: 0 };
    this.sum = 0;
    this._s = [0, 0, 0, 1]; this._b = {}; this._d = {}; this._h = {};
    this.setState({ swell: 1, wind: 0.36 });
    this.advance();
  }

  setState(s) {
    this.swell = s.swell; this.wind = s.wind;
    let sum = 0, steep = 0;
    this.waves.forEach((W, i) => { W.a = TRAINS[i][2] * s.swell + TRAINS[i][3] * s.wind; sum += W.a; steep += W.a * W.k; });
    // as sharp as the crests can go before the surface would fold through itself
    const q = Math.min(1.25, 0.92 / Math.max(steep, 1e-3));
    this.waves.forEach(W => { W.q = q; });
    this.sum = sum;
    this.breaker.A = 0.85 + 0.85 * s.swell; this.breaker.run = 0.20 + 0.20 * s.swell;
  }

  // the phases for the clock as it stands (kept small, so the shader's floats stay exact however long the game has run)
  advance() {
    const t = this.time;
    for (const W of this.waves) W.ph = (W.ph0 - W.w * t) % TAU;
    this.breaker.ph = (this.breaker.w * t) % TAU;
    this._t = t;
  }

  _field(x, z, out) {
    const F = this.field;
    if (!F) { out[0] = 400; out[1] = out[2] = 0; out[3] = 1; return 60; }
    const fx = Math.min(F.w - 1, Math.max(0, x / F.cell)), fz = Math.min(F.h - 1, Math.max(0, z / (F.cellZ || F.cell)));
    const x0 = Math.min(F.w - 2, fx | 0), z0 = Math.min(F.h - 2, fz | 0), tx = fx - x0, tz = fz - z0;
    const a = (1 - tx) * (1 - tz), b = tx * (1 - tz), c = (1 - tx) * tz, d = tx * tz;
    const i = (z0 * F.w + x0) * 4, j = i + F.w * 4, S = F.shore, H = F.ground;
    for (let k = 0; k < 4; k++) out[k] = S[i + k] * a + S[i + 4 + k] * b + S[j + k] * c + S[j + 4 + k] * d;
    return this.level - (H[i] * a + H[i + 4] * b + H[j] * c + H[j + 4] * d);
  }

  _open(depth, s) {
    const q = 0.34 * Math.max(depth, 0) / Math.max(this.sum, 1e-3);
    return q / Math.cbrt(1 + q * q * q) * (0.22 + 0.78 * smooth(20, 170, s[0])) * smooth(-2, 12, s[0]) * s[3];
  }

  _shore(x, z, depth, s, o) {
    const B = this.breaker;
    o.h = o.dh = o.push = o.vy = 0;
    if (s[0] > 190 || s[0] < -34 || B.A <= 0) return o;
    const open = Math.min(Math.hypot(s[1], s[2]), 1), T = this._t;
    const jit = 1.3 * Math.sin(x * 0.013 + z * 0.004) + 1.1 * Math.sin(z * 0.017 - x * 0.006 + 2);
    const f = B.k * s[0] + B.ph + jit;
    const set = 0.66 + 0.34 * Math.sin(x * 0.021 + z * 0.016 + T * 0.11) * Math.sin(z * 0.019 - x * 0.009 - T * 0.07 + 1);
    const rear = 1 - smooth(58, 185, s[0]);
    let A = B.A * open * set * s[3] * rear * (0.22 + 0.78 * smooth(2, 38, s[0]));
    A = Math.min(A, 0.74 * Math.max(depth, 0) + 0.02);
    const lean = 0.62 * rear, g = f - lean * (1 - Math.cos(f)), sg = Math.sin(g);
    const c = 0.5 + 0.5 * Math.cos(g), h = A * (c * c * c - 0.3125), slope = -A * 1.5 * c * c * sg * (1 - lean * Math.sin(f));
    const run = (1 - smooth(6, 34, Math.abs(s[0]))) * open * set * s[3];
    o.h = h + B.run * run * (0.35 + 0.65 * Math.sin(B.ph + jit - 0.9));
    o.dh = slope * B.k;
    o.vy = slope * B.w + B.run * run * 0.65 * Math.cos(B.ph + jit - 0.9) * B.w;
    o.push = Math.max(h, 0) * 0.9 * rear;
    return o;
  }

  // where the bit of water that rests at (px, pz) is now, how it moves, and the slope there
  _at(px, pz, o) {
    const s = this._s, depth = this._field(px, pz, s), A = this._open(depth, s);
    let ox = 0, oy = 0, oz = 0, vx = 0, vy = 0, vz = 0, sx = 0, sz = 0, sy = 1;
    const bx = px + 7 * Math.sin(pz * 0.019 + 1) + 3.1 * Math.sin(pz * 0.047 - px * 0.013), bz = pz + 6 * Math.sin(px * 0.016 + 2) + 2.7 * Math.sin(px * 0.053 + pz * 0.021);
    if (A > 1e-4) for (let i = 0; i < this.waves.length; i++) {
      const W = this.waves[i], a = W.a * A, f = W.k * (W.dx * bx + W.dz * bz) + W.ph, c = Math.cos(f), n = Math.sin(f), q = W.q * a;
      ox += W.dx * q * c; oy += a * n; oz += W.dz * q * c;
      vx += W.dx * q * W.w * n; vy -= a * W.w * c; vz += W.dz * q * W.w * n;
      sx += W.dx * W.k * a * c; sz += W.dz * W.k * a * c; sy -= W.k * q * n;
    }
    const b = this._shore(px, pz, depth, s, this._b);
    if (b.h !== 0 || b.dh !== 0) {
      const L = Math.hypot(s[1], s[2]) || 1, tx = s[1] / L, tz = s[2] / L;      // towards the shore
      ox += tx * b.push; oz += tz * b.push; oy += b.h; vy += b.vy;
      vx += tx * b.push * this.breaker.w; vz += tz * b.push * this.breaker.w;
      sx -= tx * b.dh; sz -= tz * b.dh;
    }
    o.ox = ox; o.oy = oy; o.oz = oz; o.vx = vx; o.vy = vy; o.vz = vz; o.sx = sx; o.sz = sz; o.sy = sy;
    return o;
  }

  sample(x, z, out) {
    out = out || {};
    if (this.still) { out.y = this.level; out.vx = out.vy = out.vz = 0; out.nx = 0; out.ny = 1; out.nz = 0; return out; }
    if (this._t !== this.time) this.advance();
    // the water over (x, z) came from a little to one side: look for where it rests
    const d = this._d;
    this._at(x, z, d);
    for (let k = 0; k < 2; k++) this._at(x - d.ox, z - d.oz, d);
    out.y = this.level + d.oy; out.vx = d.vx; out.vy = d.vy; out.vz = d.vz;
    const ny = Math.max(d.sy, 0.05), L = Math.hypot(d.sx, ny, d.sz);
    out.nx = -d.sx / L; out.ny = ny / L; out.nz = -d.sz / L;
    return out;
  }
  height(x, z) { return this.sample(x, z, this._h).y; }

  // The uniforms of SEA_GLSL, as flat arrays the host keeps and hands to its materials.
  uniforms(u) {
    u = u || { W: new Float32Array(SEA_TRAINS * 4), A: new Float32Array(SEA_TRAINS * 4), B: [0, 0, 0, 0], S: [0, 0] };
    this.waves.forEach((w, i) => { u.W.set([w.dx, w.dz, w.k, w.q], i * 4); u.A.set([w.a, w.ph, w.L, 0], i * 4); });
    const B = this.breaker;
    u.B[0] = B.A; u.B[1] = B.k; u.B[2] = B.ph; u.B[3] = B.run; u.S[0] = this.sum; u.S[1] = this._t % 62831.853;
    return u;
  }
}

// The shore, from the ground's heights. (cellZ: the spacing of the rows as the ground is drawn, where it is not quite that of the columns.)
// ground: Float32Array of w * h * 4, the height (m) first. isSea(i): is sample i the sea (a hollow
// inland that lies below sea level is not). Gives, for every sample: the distance to the waterline (+ out to sea), the way to it with the
// length saying how open that stretch is to the swell, and 1 (the host lowers that round its piers and harbours: see shelter()).
export function buildField(ground, w, h, cell, isSea, cellZ) {
  const N = w * h, shore = new Float32Array(N * 4), R = 420;
  const px = new Float32Array(N).fill(NaN), pz = new Float32Array(N);
  // where the ground crosses sea level along the grid's lines: the real waterline, not the nearest sample
  const seed = (i, x, z) => {
    const gx = i % w * cell, gz = ((i / w) | 0) * cell;
    if (px[i] !== px[i] || Math.hypot(px[i] - gx, pz[i] - gz) > Math.hypot(x - gx, z - gz)) { px[i] = x; pz[i] = z; }
  };
  const cross = (i, j, dx, dz) => {
    const a = ground[i * 4], b = ground[j * 4];
    if ((a < 0) === (b < 0) || !(isSea(a < 0 ? i : j))) return;
    const t = a / (a - b), x = (i % w + dx * t) * cell, z = (((i / w) | 0) + dz * t) * cell;
    seed(i, x, z); seed(j, x, z);
  };
  for (let z = 0; z < h; z++) for (let x = 0; x < w; x++) { const i = z * w + x; if (x < w - 1) cross(i, i + 1, 1, 0); if (z < h - 1) cross(i, i + w, 0, 1); }
  // spread the nearest crossing outwards, two sweeps there and back
  const take = (i, j, x, z) => {
    if (px[j] !== px[j]) return;
    const gx = x * cell, gz = z * cell, d = Math.hypot(px[j] - gx, pz[j] - gz);
    if (px[i] !== px[i] || d < Math.hypot(px[i] - gx, pz[i] - gz)) { px[i] = px[j]; pz[i] = pz[j]; }
  };
  for (let pass = 0; pass < 2; pass++) {
    for (let z = 0; z < h; z++) { for (let x = 0; x < w; x++) { const i = z * w + x; if (x) take(i, i - 1, x, z); if (z) { take(i, i - w, x, z); if (x) take(i, i - w - 1, x, z); if (x < w - 1) take(i, i - w + 1, x, z); } } for (let x = w - 2; x >= 0; x--) take(z * w + x, z * w + x + 1, x, z); }
    for (let z = h - 1; z >= 0; z--) { for (let x = w - 1; x >= 0; x--) { const i = z * w + x; if (x < w - 1) take(i, i + 1, x, z); if (z < h - 1) { take(i, i + w, x, z); if (x) take(i, i + w - 1, x, z); if (x < w - 1) take(i, i + w + 1, x, z); } } for (let x = 1; x < w; x++) take(z * w + x, z * w + x - 1, x, z); }
  }
  let d = new Float32Array(N);
  for (let i = 0; i < N; i++) { const v = px[i] === px[i] ? Math.min(R, Math.hypot(px[i] - i % w * cell, pz[i] - ((i / w) | 0) * cell)) : R; d[i] = isSea(i) && ground[i * 4] < 0 ? v : -v; }
  // rounded off twice, so a crest bends round a headland instead of folding along it
  const raw = d;
  for (let pass = 0; pass < 2; pass++) {
    const e = new Float32Array(N);
    for (let z = 0; z < h; z++) for (let x = 0; x < w; x++) {
      let s = 0, n = 0;
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const xx = x + a, zz = z + b; if (xx < 0 || zz < 0 || xx >= w || zz >= h) continue; const k = (2 - Math.abs(a)) * (2 - Math.abs(b)); s += d[zz * w + xx] * k; n += k; }
      e[z * w + x] = s / n;
    }
    d = e;
  }
  // how open each stretch is: looking up the swell, how much of it is land (every fourth sample, then spread between them)
  const st = 4, ow = Math.ceil(w / st) + 1, oh = Math.ceil(h / st) + 1, op = new Float32Array(ow * oh), main = deg(FROM + 17);
  for (let z = 0; z < oh; z++) for (let x = 0; x < ow; x++) {
    let sum = 0, all = 0;
    for (let k = -3; k <= 3; k++) {
      const a = Math.atan2(-main[1], -main[0]) + k * 0.24, wt = 1 - Math.abs(k) * 0.2, ux = Math.cos(a), uz = Math.sin(a);
      let clear = 1;
      for (let r = 3; r < 110; r += 3) {
        const gx = Math.round(x * st + ux * r), gz = Math.round(z * st + uz * r);
        if (gx < 0 || gz < 0 || gx >= w || gz >= h) break;
        if (raw[gz * w + gx] < -cell) { clear = r / 160; break; }
      }
      sum += clear * wt; all += wt;
    }
    op[z * ow + x] = 0.45 + 0.55 * sum / all;
  }
  const openAt = (x, z) => { const fx = x / st, fz = z / st, a = fx | 0, b = fz | 0, u = fx - a, v = fz - b, c = Math.min(ow - 1, a + 1), e = Math.min(oh - 1, b + 1); return (op[b * ow + a] * (1 - u) + op[b * ow + c] * u) * (1 - v) + (op[e * ow + a] * (1 - u) + op[e * ow + c] * u) * v; };
  for (let z = 0; z < h; z++) for (let x = 0; x < w; x++) {
    const i = z * w + x, x0 = x ? i - 1 : i, x1 = x < w - 1 ? i + 1 : i, z0 = z ? i - w : i, z1 = z < h - 1 ? i + w : i;
    const gx = d[x0] - d[x1], gz = d[z0] - d[z1], L = Math.hypot(gx, gz), o = openAt(x, z);
    // (on the line halfway between two shores there is no one way in: the slope of the distance runs out there, and the breakers with it)
    const k = L > 1e-3 ? o * smooth(0.25, 1.2, L / cell) / L : 0;
    shore[i * 4] = d[i]; shore[i * 4 + 1] = gx * k; shore[i * 4 + 2] = gz * k; shore[i * 4 + 3] = 0.55 + 0.45 * (o - 0.45) / 0.55;
  }
  return { ground, shore, w, h, cell, cellZ: cellZ || cell };
}

// Calmer water round a point (a pier, a mooring): k of the sea at the middle, all of it at r metres out.
export function shelter(F, x, z, r, k) {
  const c = F.cell, e = F.cellZ, x0 = Math.max(0, Math.floor((x - r) / c)), x1 = Math.min(F.w - 1, Math.ceil((x + r) / c)), z0 = Math.max(0, Math.floor((z - r) / e)), z1 = Math.min(F.h - 1, Math.ceil((z + r) / e));
  for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) {
    const m = k + (1 - k) * smooth(0.35, 1, Math.hypot(i * c - x, j * e - z) / r), a = (j * F.w + i) * 4 + 3;
    F.shore[a] = Math.min(F.shore[a], m);
  }
}
