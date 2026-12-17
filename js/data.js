// Geography, balance tables and pure math helpers. No rendering code in here,
// so the simulation can be run headless (node) for balance tests.

export const UNIT_KM = 2;                 // one world unit = 2 km
const LON0 = 19.5, LAT0 = 47.15;
const KX = 75.67 / UNIT_KM, KZ = 111.32 / UNIT_KM;
export const ll = (lon, lat) => [(lon - LON0) * KX, -(lat - LAT0) * KZ];
export const BOUNDS = { minX: -165, maxX: 165, minZ: -108, maxZ: 117 };

// ---------------------------------------------------------------- helpers
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2(ix, iz) {
  let h = (ix * 374761393 + iz * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
export function vnoise(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx), uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz), b = hash2(ix + 1, iz), c = hash2(ix, iz + 1), d = hash2(ix + 1, iz + 1);
  return lerp(lerp(a, b, ux), lerp(c, d, ux), uz);
}
export function fbm(x, z, oct = 4) {
  let v = 0, amp = 0.5, f = 1, n = 0;
  for (let i = 0; i < oct; i++) { v += amp * vnoise(x * f, z * f); n += amp; amp *= 0.5; f *= 2.03; }
  return v / n;
}

// Catmull-Rom through the points, resampled at roughly `step` world units.
export function smoothPath(pts, step = 1, closed = false) {
  const n = pts.length, out = [];
  const P = i => closed ? pts[(i + n) % n] : pts[clamp(i, 0, n - 1)];
  const segs = closed ? n : n - 1;
  for (let i = 0; i < segs; i++) {
    const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
    const len = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
    const k = Math.max(1, Math.round(len / step));
    for (let j = 0; j < k; j++) {
      const t = j / k, t2 = t * t, t3 = t2 * t;
      out.push([
        0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
        0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
      ]);
    }
  }
  if (!closed) out.push(pts[n - 1].slice());
  return out;
}

export function pointInPoly(x, z, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], zi = poly[i][1], xj = poly[j][0], zj = poly[j][1];
    if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}
export function distToSeg(x, z, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
  const t = l2 ? clamp(((x - ax) * dx + (z - az) * dz) / l2, 0, 1) : 0;
  return Math.hypot(x - ax - dx * t, z - az - dz * t);
}
export function distToPath(x, z, path) {
  let d = Infinity;
  for (let i = 0; i < path.length - 1; i++) d = Math.min(d, distToSeg(x, z, path[i][0], path[i][1], path[i + 1][0], path[i + 1][1]));
  return d;
}
export function pathLength(path) {
  let l = 0;
  for (let i = 1; i < path.length; i++) l += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]);
  return l;
}

// ---------------------------------------------------------------- border
const BORDER_LL = [
  // Slovakia (west -> east), mostly the Danube and the Ipoly
  [17.16, 48.01], [17.29, 47.96], [17.45, 47.88], [17.60, 47.82], [17.78, 47.75], [18.12, 47.74], [18.30, 47.74],
  [18.55, 47.76], [18.74, 47.80], [18.86, 47.82], [18.77, 47.89], [18.78, 47.98], [18.96, 48.07], [19.05, 48.05],
  [19.29, 48.08], [19.52, 48.12], [19.63, 48.24], [19.83, 48.17], [19.95, 48.14], [20.05, 48.18], [20.20, 48.25],
  [20.35, 48.30], [20.42, 48.38], [20.50, 48.50], [20.65, 48.55], [20.80, 48.58], [21.00, 48.52], [21.25, 48.53],
  [21.44, 48.585], [21.60, 48.51], [21.72, 48.40], [21.78, 48.34], [22.00, 48.38], [22.17, 48.41],
  // Ukraine
  [22.27, 48.33], [22.38, 48.25], [22.50, 48.24], [22.60, 48.12], [22.82, 48.10], [22.88, 48.03], [22.90, 47.95],
  // Romania
  [22.77, 47.84], [22.62, 47.78], [22.38, 47.77], [22.22, 47.70], [22.02, 47.55], [21.93, 47.45], [21.88, 47.36],
  [21.83, 47.25], [21.77, 47.12], [21.65, 47.02], [21.57, 46.88], [21.44, 46.77], [21.32, 46.62], [21.25, 46.53],
  [21.23, 46.42], [21.13, 46.33], [21.06, 46.24], [20.90, 46.26], [20.72, 46.16], [20.45, 46.15], [20.26, 46.12],
  // Serbia
  [20.00, 46.17], [19.78, 46.14], [19.58, 46.17], [19.40, 46.05], [19.28, 46.01], [19.10, 45.99], [18.93, 45.92], [18.86, 45.91],
  // Croatia (Drava)
  [18.66, 45.90], [18.56, 45.80], [18.42, 45.74], [18.21, 45.79], [18.00, 45.79], [17.85, 45.77], [17.70, 45.85],
  [17.46, 45.95], [17.33, 45.96], [17.24, 46.04], [17.21, 46.11], [17.15, 46.20], [17.00, 46.24], [16.92, 46.28],
  [16.88, 46.36], [16.73, 46.43], [16.60, 46.47],
  // Slovenia
  [16.52, 46.51], [16.40, 46.63], [16.33, 46.76], [16.32, 46.84], [16.11, 46.87],
  // Austria
  [16.19, 46.94], [16.32, 47.00], [16.46, 47.01], [16.49, 47.09], [16.45, 47.17], [16.48, 47.27], [16.44, 47.37],
  [16.55, 47.43], [16.68, 47.47], [16.62, 47.56], [16.45, 47.60], [16.43, 47.67], [16.52, 47.76], [16.63, 47.75],
  [16.72, 47.70], [16.88, 47.69], [17.05, 47.71], [17.08, 47.83], [17.05, 47.90], [17.06, 47.98],
];
export const BORDER = smoothPath(BORDER_LL.map(p => ll(p[0], p[1])), 1.2, true);
export const insideCountry = (x, z) => pointInPoly(x, z, BORDER);

// ---------------------------------------------------------------- cities
// size: 4 capital, 3 big, 2 county seat, 1 smaller town
const C = (id, name, lon, lat, size) => { const [x, z] = ll(lon, lat); return { id, name, x, z, size }; };
export const CITIES = [
  C('bp', 'Budapest', 19.04, 47.50, 4),
  C('deb', 'Debrecen', 21.63, 47.53, 3), C('sze', 'Szeged', 20.15, 46.25, 3), C('mis', 'Miskolc', 20.78, 48.10, 3),
  C('pec', 'Pécs', 18.23, 46.07, 3), C('gyo', 'Győr', 17.63, 47.68, 3),
  C('nyi', 'Nyíregyháza', 21.72, 47.96, 2), C('kec', 'Kecskemét', 19.69, 46.91, 2), C('szf', 'Székesfehérvár', 18.41, 47.19, 2),
  C('szo', 'Szombathely', 16.62, 47.23, 2), C('szl', 'Szolnok', 20.18, 47.17, 2), C('tat', 'Tatabánya', 18.39, 47.57, 2),
  C('kap', 'Kaposvár', 17.79, 46.36, 2), C('bek', 'Békéscsaba', 21.09, 46.68, 2), C('zal', 'Zalaegerszeg', 16.84, 46.84, 2),
  C('ves', 'Veszprém', 17.91, 47.09, 2), C('ege', 'Eger', 20.37, 47.90, 2), C('sop', 'Sopron', 16.58, 47.68, 2),
  C('nka', 'Nagykanizsa', 16.99, 46.45, 1), C('dun', 'Dunaújváros', 18.93, 46.96, 1), C('sal', 'Salgótarján', 19.80, 48.10, 1),
  C('szk', 'Szekszárd', 18.70, 46.35, 1),
];
export const cityRadius = c => [0, 2.6, 3.4, 4.4, 7][c.size];
export function nearestCity(x, z) {
  let best = null, bd = Infinity;
  for (const c of CITIES) { const d = Math.hypot(c.x - x, c.z - z); if (d < bd) { bd = d; best = c; } }
  return { city: best, d: bd };
}

// ---------------------------------------------------------------- water
const P = arr => arr.map(p => ll(p[0], p[1]));
export const RIVERS = {
  duna: { w: 0.95, major: true, path: smoothPath(P([[17.16, 48.01], [17.29, 47.96], [17.45, 47.88], [17.60, 47.82], [17.78, 47.75], [18.12, 47.74], [18.30, 47.74], [18.55, 47.76], [18.74, 47.80], [18.86, 47.82], [18.97, 47.79], [19.08, 47.80], [19.13, 47.76], [19.11, 47.66], [19.07, 47.58], [19.045, 47.50], [19.03, 47.40], [18.94, 47.31], [18.91, 47.22], [18.96, 47.08], [18.95, 46.96], [18.93, 46.81], [18.87, 46.62], [18.91, 46.45], [18.93, 46.20], [18.80, 46.07], [18.70, 45.99], [18.86, 45.91]]), 0.8) },
  tisza: { w: 0.7, major: true, path: smoothPath(P([[22.84, 48.10], [22.55, 48.11], [22.32, 48.13], [22.25, 48.28], [22.17, 48.41], [22.05, 48.33], [21.93, 48.23], [21.65, 48.17], [21.41, 48.12], [21.38, 48.02], [21.10, 47.93], [20.95, 47.78], [20.76, 47.62], [20.50, 47.50], [20.38, 47.33], [20.20, 47.17], [20.10, 46.93], [20.15, 46.71], [20.21, 46.50], [20.15, 46.25], [20.07, 46.13]]), 0.8) },
  drava: { w: 0.4, path: smoothPath(P([[16.60, 46.47], [16.73, 46.43], [16.88, 46.36], [16.92, 46.28], [17.00, 46.24], [17.15, 46.20], [17.21, 46.11], [17.24, 46.04], [17.33, 45.96], [17.46, 45.95], [17.70, 45.85], [17.85, 45.77], [18.00, 45.79], [18.21, 45.79], [18.42, 45.74], [18.60, 45.70], [18.80, 45.60]]), 0.8) },
  raba: { w: 0.3, path: smoothPath(P([[16.05, 46.95], [16.27, 46.95], [16.60, 47.01], [16.93, 47.25], [17.25, 47.45], [17.63, 47.68]]), 0.8) },
  koros: { w: 0.3, path: smoothPath(P([[21.45, 46.60], [21.32, 46.64], [21.13, 46.77], [20.82, 46.93], [20.55, 46.87], [20.15, 46.71]]), 0.8) },
  maros: { w: 0.3, path: smoothPath(P([[21.00, 46.12], [20.72, 46.17], [20.48, 46.21], [20.15, 46.25]]), 0.8) },
  sio: { w: 0.22, path: smoothPath(P([[18.05, 46.90], [18.30, 46.82], [18.55, 46.75], [18.72, 46.50], [18.90, 46.42]]), 0.8) },
  sajo: { w: 0.26, path: smoothPath(P([[20.30, 48.40], [20.40, 48.28], [20.78, 48.08], [21.00, 47.97], [21.10, 47.93]]), 0.8) },
  bodrog: { w: 0.26, path: smoothPath(P([[21.80, 48.50], [21.67, 48.38], [21.57, 48.32], [21.41, 48.12]]), 0.8) },
  zagyva: { w: 0.22, path: smoothPath(P([[19.78, 48.02], [19.68, 47.67], [19.90, 47.45], [20.20, 47.17]]), 0.8) },
  zala: { w: 0.22, path: smoothPath(P([[16.60, 46.88], [16.84, 46.84], [17.05, 46.90], [17.20, 46.72]]), 0.8) },
  ipoly: { w: 0.24, path: smoothPath(P([[19.63, 48.24], [19.52, 48.12], [19.29, 48.08], [19.05, 48.05], [18.96, 48.07], [18.78, 47.98], [18.77, 47.89], [18.86, 47.82]]), 0.8) },
};
export const LAKES = {
  balaton: smoothPath(P([[17.24, 46.765], [17.33, 46.775], [17.42, 46.76], [17.50, 46.795], [17.63, 46.835], [17.76, 46.88], [17.85, 46.915], [17.895, 46.905], [17.91, 46.945], [17.96, 46.985], [18.03, 47.035], [18.11, 47.045], [18.165, 47.02], [18.14, 46.965], [18.06, 46.915], [17.95, 46.875], [17.86, 46.84], [17.70, 46.775], [17.56, 46.745], [17.44, 46.715], [17.32, 46.705], [17.245, 46.725]]), 0.6, true),
  velence: smoothPath(P([[18.53, 47.185], [18.58, 47.215], [18.65, 47.24], [18.68, 47.225], [18.63, 47.195], [18.57, 47.17]]), 0.5, true),
  tiszato: smoothPath(P([[20.60, 47.58], [20.68, 47.555], [20.76, 47.58], [20.80, 47.64], [20.75, 47.70], [20.67, 47.68], [20.63, 47.63]]), 0.5, true),
  ferto: smoothPath(P([[16.67, 47.71], [16.73, 47.665], [16.80, 47.665], [16.84, 47.74], [16.83, 47.86], [16.78, 47.93], [16.71, 47.90], [16.70, 47.80]]), 0.5, true),
};
export const inLake = (x, z) => { for (const k in LAKES) if (pointInPoly(x, z, LAKES[k])) return true; return false; };
// distance to "big water": Danube, Tisza and the lakes
export function distToWater(x, z) {
  let d = Math.min(distToPath(x, z, RIVERS.duna.path) - RIVERS.duna.w / 2, distToPath(x, z, RIVERS.tisza.path) - RIVERS.tisza.w / 2);
  for (const k in LAKES) {
    const poly = LAKES[k];
    if (pointInPoly(x, z, poly)) return 0;
    for (let i = 0; i < poly.length; i++) { const j = (i + 1) % poly.length; d = Math.min(d, distToSeg(x, z, poly[i][0], poly[i][1], poly[j][0], poly[j][1])); }
  }
  return Math.max(0, d);
}
export function distToLake(x, z) {
  let d = Infinity;
  for (const k of ['balaton', 'velence', 'tiszato', 'ferto']) {
    const poly = LAKES[k];
    if (pointInPoly(x, z, poly)) return 0;
    for (let i = 0; i < poly.length; i++) { const j = (i + 1) % poly.length; d = Math.min(d, distToSeg(x, z, poly[i][0], poly[i][1], poly[j][0], poly[j][1])); }
  }
  return d;
}

// ---------------------------------------------------------------- relief
// [lon, lat, sigmaX, sigmaZ (world units), height, rotation]
const MOUNTAINS_LL = [
  [19.97, 47.87, 8, 3.6, 5.4, 0.1], [20.52, 48.07, 6.5, 5, 5.1, 0.2], [21.42, 48.38, 3.6, 8, 4.4, 0.15], [18.95, 47.93, 3.8, 3.8, 4.5, 0],
  [19.45, 47.97, 6, 3.6, 2.4, 0], [19.85, 48.16, 3, 2.2, 2.8, 0], [18.92, 47.71, 4.4, 2.6, 3.6, -0.4], [18.93, 47.53, 2.6, 3, 2.3, 0],
  [18.50, 47.67, 4, 2.6, 2.6, 0], [18.36, 47.43, 5, 2.4, 2.8, -0.6], [17.75, 47.26, 11, 5, 3.6, -0.45], [17.45, 46.89, 7, 2, 2.2, -0.35],
  [18.25, 46.17, 7, 3, 3.7, 0.15], [18.42, 45.87, 5, 1.3, 2.0, 0], [16.47, 47.38, 2.4, 2.4, 4.0, 0], [16.50, 47.65, 2.4, 1.8, 2.5, 0],
  [16.75, 46.62, 9, 7, 1.3, 0], [17.80, 46.55, 10, 6, 1.1, 0], [20.55, 48.46, 5, 2.6, 2.7, 0], [21.02, 48.40, 5, 4, 1.6, 0],
  [21.38, 48.13, 1.4, 1.4, 2.4, 0], [16.40, 46.90, 5, 4, 1.2, 0], [18.70, 46.55, 4, 6, 0.8, 0],
  // neighbours, for context only
  [19.6, 48.95, 40, 9, 4.6, 0.05], [20.4, 48.75, 14, 5, 3.4, 0], [21.6, 48.95, 16, 6, 3.8, 0.1], [18.6, 48.6, 12, 8, 3.0, 0.3],
  [23.3, 48.5, 9, 14, 4.2, -0.5], [23.3, 47.2, 7, 16, 3.0, 0], [22.8, 46.4, 12, 12, 3.6, 0],
  [15.6, 47.5, 12, 16, 4.6, 0], [15.5, 46.6, 10, 10, 3.8, 0], [16.0, 45.9, 6, 3, 2.4, 0.4], [17.6, 45.45, 9, 3, 2.2, 0],
  [16.0, 47.95, 6, 4, 2.2, 0], [15.3, 45.4, 10, 8, 3.4, 0],
];
const MTS = MOUNTAINS_LL.map(m => { const [x, z] = ll(m[0], m[1]); return { x, z, sx: m[2], sz: m[3], h: m[4], c: Math.cos(m[5]), s: Math.sin(m[5]) }; });

function rawHeight(x, z) {
  let h = 0;
  for (const m of MTS) {
    const dx = x - m.x, dz = z - m.z;
    if (Math.abs(dx) > 60 || Math.abs(dz) > 60) continue;
    const u = (dx * m.c + dz * m.s) / m.sx, v = (-dx * m.s + dz * m.c) / m.sz;
    const e = u * u + v * v;
    if (e < 9) h += m.h * Math.exp(-e);
  }
  const rough = fbm(x * 0.16 + 11, z * 0.16 + 7, 4);
  h = h * 1.4 * (0.55 + 0.9 * rough) + 0.22 * fbm(x * 0.05, z * 0.05, 3);
  return h;
}

// height field sampled once on a 1-unit grid; everything else interpolates it
const HF = { nx: BOUNDS.maxX - BOUNDS.minX, nz: BOUNDS.maxZ - BOUNDS.minZ, data: null };
export function heightField() {
  if (HF.data) return HF;
  const { nx, nz } = HF, d = new Float32Array((nx + 1) * (nz + 1));
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const x = BOUNDS.minX + i, z = BOUNDS.minZ + j;
    let h = rawHeight(x, z);
    // keep the river corridors and lake shores low and calm
    const dw = distToWater(x, z);
    if (dw < 5) h *= 0.25 + 0.75 * smoothstep(0, 5, dw);
    d[j * (nx + 1) + i] = h;
  }
  HF.data = d;
  return HF;
}
export function heightAt(x, z) {
  const hf = heightField();
  const fx = clamp(x - BOUNDS.minX, 0, hf.nx - 0.001), fz = clamp(z - BOUNDS.minZ, 0, hf.nz - 0.001);
  const i = Math.floor(fx), j = Math.floor(fz), tx = fx - i, tz = fz - j, w = hf.nx + 1, d = hf.data;
  return lerp(lerp(d[j * w + i], d[j * w + i + 1], tx), lerp(d[(j + 1) * w + i], d[(j + 1) * w + i + 1], tx), tz);
}

// ---------------------------------------------------------------- transport network
const R = arr => smoothPath(P(arr), 1);
const BP = [19.04, 47.50];
export const ROADS = [
  R([BP, [18.63, 47.49], [18.40, 47.56], [18.10, 47.70], [17.65, 47.67], [17.27, 47.87], [17.08, 47.93]]),                       // M1
  R([BP, [18.90, 47.38], [18.62, 47.24], [18.43, 47.17], [18.05, 46.89], [17.70, 46.77], [17.38, 46.69], [17.00, 46.46], [16.72, 46.43]]), // M7
  R([BP, [19.37, 47.60], [19.68, 47.67], [19.93, 47.77], [20.42, 47.75], [20.82, 47.93], [21.12, 47.87], [21.70, 47.95], [22.32, 48.12], [22.56, 48.15]]), // M3
  R([[20.82, 47.93], [20.79, 48.09], [21.12, 48.33], [21.25, 48.52]]),                                                           // M30
  R([[21.12, 47.87], [21.60, 47.55], [21.53, 47.23]]),                                                                           // M35
  R([BP, [19.31, 47.19], [19.68, 46.92], [19.85, 46.71], [20.10, 46.27], [20.00, 46.18]]),                                        // M5
  R([BP, [18.92, 47.33], [18.90, 46.97], [18.83, 46.63], [18.71, 46.36], [18.52, 45.97], [18.58, 45.82]]),                         // M6
  R([[18.52, 45.97], [18.24, 46.06]]),                                                                                           // M60
  R([BP, [19.45, 47.30], [19.80, 47.17], [20.18, 47.18], [20.92, 47.31], [21.12, 47.32], [21.53, 47.23], [21.76, 47.12]]),         // M4
  R([[20.10, 46.27], [20.48, 46.22], [20.72, 46.17]]),                                                                           // M43
  R([[19.68, 46.92], [20.12, 46.88], [20.55, 46.87], [21.09, 46.68], [21.30, 46.63]]),                                           // M44
  R([BP, [19.14, 47.78], [19.14, 47.93], [18.96, 48.06]]),                                                                       // M2
  R([[17.65, 47.67], [17.25, 47.61], [16.60, 47.68]]),                                                                           // M85
  R([[17.25, 47.61], [16.63, 47.23], [16.60, 47.01], [16.84, 46.84], [17.00, 46.46]]),                                           // M86
  R([[18.43, 47.17], [17.91, 47.09], [17.44, 47.10], [16.80, 47.05], [16.60, 47.01], [16.31, 47.00]]),                             // 8
  R([[19.68, 47.67], [19.80, 48.10], [19.83, 48.17]]),                                                                           // M21
  R([[20.42, 47.75], [20.37, 47.90]]),                                                                                           // Eger
  R([[17.70, 46.77], [17.79, 46.36], [18.10, 46.25], [18.24, 46.06]]),                                                           // 67/66
  R([[21.60, 47.55], [21.70, 47.95], [22.08, 48.22], [22.17, 48.40]]),                                                           // 4 north
  R([[18.71, 46.36], [18.95, 46.18]]),                                                                                           // Baja
];
const BR = [19.07, 47.49];
export const RAILS = [
  R([BR, [18.64, 47.46], [18.42, 47.59], [18.32, 47.65], [18.12, 47.73], [17.63, 47.69], [17.28, 47.85], [17.10, 47.91]]),         // 1
  R([[17.63, 47.69], [17.25, 47.64], [17.03, 47.60], [16.59, 47.69]]),                                                           // 8
  R([BR, [18.94, 47.40], [18.79, 47.31], [18.42, 47.20], [18.04, 46.91], [17.56, 46.74], [17.30, 46.69], [16.99, 46.46]]),         // 30
  R([[18.42, 47.20], [18.14, 47.20], [17.91, 47.11], [17.56, 47.11], [17.15, 47.25], [16.63, 47.24], [16.30, 46.97]]),             // 20
  R([BR, [18.76, 47.14], [18.62, 46.88], [18.14, 46.38], [18.23, 46.08]]),                                                       // 40
  R([[18.14, 46.38], [17.79, 46.37]]),                                                                                           // 41
  R([BR, [19.13, 47.03], [19.29, 46.62], [19.49, 46.43], [19.60, 46.18]]),                                                       // 150
  R([BR, [19.50, 47.33], [19.80, 47.18], [19.70, 46.90], [19.86, 46.70], [20.14, 46.26]]),                                        // 140
  R([[19.80, 47.18], [20.20, 47.19], [21.11, 47.33], [21.63, 47.52], [21.73, 47.96], [22.17, 48.40]]),                             // 100
  R([[20.20, 47.19], [20.63, 47.00], [21.09, 46.69], [21.23, 46.44]]),                                                           // 120
  R([BR, [19.35, 47.57], [19.68, 47.66], [20.41, 47.76], [20.78, 48.10], [21.20, 48.16], [21.73, 47.96]]),                         // 80
  R([[20.78, 48.10], [21.23, 48.50]]),                                                                                           // 90
  R([BR, [19.12, 47.77], [18.87, 47.81]]),                                                                                       // 70
  R([[19.68, 47.66], [19.79, 48.09]]),                                                                                           // 81
  R([[16.63, 47.24], [16.85, 46.85], [16.99, 46.46]]),                                                                           // 17
];
function samplePts(paths) {
  const out = [];
  for (const p of paths) for (let i = 0; i < p.length - 1; i++) {
    out.push(p[i][0], p[i][1], (p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2);
  }
  return new Float32Array(out);
}
const NET = { road: samplePts(ROADS), rail: samplePts(RAILS) };
function nearestIn(arr, x, z) {
  let bd = Infinity, bi = 0;
  for (let i = 0; i < arr.length; i += 2) { const dx = arr[i] - x, dz = arr[i + 1] - z, d = dx * dx + dz * dz; if (d < bd) { bd = d; bi = i; } }
  return { d: Math.sqrt(bd), x: arr[bi], z: arr[bi + 1] };
}
export const nearestRoad = (x, z) => nearestIn(NET.road, x, z);
export const nearestRail = (x, z) => nearestIn(NET.rail, x, z);
export function nearestNet(x, z) {
  const a = nearestRoad(x, z), b = nearestRail(x, z);
  return a.d <= b.d ? { ...a, kind: 'road' } : { ...b, kind: 'rail' };
}

// The gateway towards the Adriatic (near Gyékényes) and the stylised port in the map corner.
export const GATEWAY = (() => { const [x, z] = ll(17.02, 46.265); return { x, z }; })();
export const PORT = { x: -130.5, z: 92.5 };
// stylised Adriatic coast in the south-west corner of the map (revealed after the union)
export const COAST = smoothPath([[-166, 68], [-152, 71], [-141, 79], [-134.5, 89], [-128, 96.5], [-121, 107], [-113, 118]], 1);
export const FOREIGN_RAIL = smoothPath([[GATEWAY.x, GATEWAY.z], [-104, 60], [-116, 76], [-125.5, 87.5]], 1);

// ---------------------------------------------------------------- balance tables
// money: billion HUF ("Mrd Ft"); days: in-game days (30 per month); mw: megawatts
export const DEFS = {
  wind:     { cat: 'energy',   cost: 60,   days: 5,   income: 9,   mw: 180,  max: 10, r: 2.6 },
  solar:    { cat: 'energy',   cost: 150,  days: 20,  income: 16,  mw: 300,  max: 14, r: 2.8 },
  nuclear:  { cat: 'energy',   cost: 3600, days: 240, income: 240, mw: 2400, max: 2,  r: 3.4 },
  mine:     { cat: 'industry', cost: 450,  days: 90,  income: 60,  max: 5,  r: 3.2 },
  park:     { cat: 'industry', cost: 240,  days: 45,  income: 26,  max: 22, r: 3.0 },
  farm:     { cat: 'agri',     cost: 45,   days: 15,  income: 8,   max: 30, r: 2.6 },
  tourism:  { cat: 'agri',     cost: 130,  days: 30,  income: 14,  max: 12, r: 2.6 },
  safari:   { cat: 'agri',     cost: 110,  days: 10,  income: 90,  max: 3,  r: 2.6 },
  casino:   { cat: 'agri',     cost: 1000, days: 120, income: 120, max: 3,  r: 3.2 },
  hub:      { cat: 'trade',    cost: 200,  days: 30,  income: 8,   max: 8,  r: 2.8 },
  barracks: { cat: 'defense',  cost: 320,  days: 60,  income: -5,  max: 4,  r: 2.8 },
};
export const LINKS = {
  road: { cost: 2, daysPerUnit: 0 },      // per world unit (2 km); instant
  rail: { cost: 5, daysPerUnit: 1.1 },
};
export const CATS = ['energy', 'industry', 'agri', 'trade', 'defense'];
export const CAT_ITEMS = {
  energy: ['wind', 'solar', 'nuclear'], industry: ['mine', 'park'], agri: ['farm', 'tourism', 'safari', 'casino'],
  trade: ['hub', 'road', 'rail'], defense: ['barracks'],
};
export const LEGACY_NUCLEAR = { income: 130, mw: 2000 };
export const BUDGET = {            // monthly cost at 100 % funding
  police: 60, health: 240, edu: 190, military: 150, social: 480, env: 40,
};
export const BUDGET_KEYS = ['police', 'health', 'edu', 'military', 'social', 'env'];
export const BRACKET_WEIGHTS = n => { const w = []; let s = 0; for (let i = 0; i < n; i++) { w.push(n - i); s += n - i; } return w.map(v => v / s); };
export const SEASON_TOURISM = [0.5, 0.5, 0.7, 0.9, 1.2, 1.6, 1.9, 1.9, 1.3, 0.9, 0.6, 0.8];
export const SEASON_FARM = [0.6, 0.6, 0.8, 1.0, 1.1, 1.3, 1.5, 1.5, 1.3, 1.1, 0.7, 0.6];
