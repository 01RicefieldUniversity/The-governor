// Paints the watercolour map texture on a 2D canvas.
import {
  BOUNDS, BORDER, CITIES, RIVERS, LAKES, COAST, heightAt, fbm, mulberry32, smoothstep, lerp, clamp, insideCountry, inLake, distToWater,
} from './data.js';

export const PAPER_HEX = 0xefe3c6;
const PAPER = [239, 227, 198], WHEAT = [231, 206, 134], GREEN = [186, 202, 130], HILL = [146, 172, 102], FOREST = [106, 140, 86], ROCK = [160, 142, 106];
const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const rgba = (c, a) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;

export function paintMap(S = 10) {
  const { minX, maxX, minZ, maxZ } = BOUNDS;
  const W = (maxX - minX) * S, H = (maxZ - minZ) * S;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  const X = x => (x - minX) * S, Y = z => (z - minZ) * S;
  const rnd = mulberry32(20270101);
  const path = (pts, close) => {
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) i ? ctx.lineTo(X(pts[i][0]), Y(pts[i][1])) : ctx.moveTo(X(pts[i][0]), Y(pts[i][1]));
    if (close) ctx.closePath();
  };
  // a soft wash with a darker pigment rim, like a drying watercolour stain
  const blotch = (x, y, r, c, a, rim = 1) => {
    const g = ctx.createRadialGradient(x, y, r * 0.15, x, y, r);
    g.addColorStop(0, rgba(c, a)); g.addColorStop(0.6, rgba(c, a * 0.85));
    g.addColorStop(0.88, rgba(mix(c, [70, 50, 30], 0.3 * rim), a * (1 + 0.35 * rim))); g.addColorStop(1, rgba(c, 0));
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(x, y, r, r * (0.6 + rnd() * 0.4), rnd() * 3.14, 0, 6.2832); ctx.fill();
  };

  // ---- 1. base washes, computed at low resolution and scaled up so they stay soft
  const q = 2, w = (maxX - minX) * q, h = (maxZ - minZ) * q;
  const cIn = document.createElement('canvas'), cOut = document.createElement('canvas');
  cIn.width = cOut.width = w; cIn.height = cOut.height = h;
  const xIn = cIn.getContext('2d'), xOut = cOut.getContext('2d');
  const dIn = xIn.createImageData(w, h), dOut = xOut.createImageData(w, h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const x = minX + i / q, z = minZ + j / q, hg = heightAt(x, z), k = (j * w + i) * 4;
    const n1 = fbm(x * 0.028 + 3, z * 0.028 + 9, 4), n2 = fbm(x * 0.11 + 40, z * 0.11 + 17, 3);
    const west = smoothstep(25, -75, x);
    let c = mix(WHEAT, GREEN, clamp(n1 * 1.5 - 0.42 + west * 0.4, 0, 1));
    c = mix(c, HILL, smoothstep(0.5, 2.0, hg));
    c = mix(c, FOREST, smoothstep(1.8, 4.4, hg) * 0.9);
    c = mix(c, ROCK, smoothstep(5.6, 8.0, hg) * 0.45);
    const sh = 0.9 + 0.2 * n2;
    dIn.data[k] = c[0] * sh; dIn.data[k + 1] = c[1] * sh; dIn.data[k + 2] = c[2] * sh; dIn.data[k + 3] = 255;
    let o = mix(PAPER, [214, 204, 172], smoothstep(0.7, 3.4, hg) * 0.8);
    o = mix(o, [192, 184, 158], smoothstep(3.6, 8, hg) * 0.6);
    const so = 0.955 + 0.09 * n2;
    dOut.data[k] = o[0] * so; dOut.data[k + 1] = o[1] * so; dOut.data[k + 2] = o[2] * so; dOut.data[k + 3] = 255;
  }
  xIn.putImageData(dIn, 0, 0); xOut.putImageData(dOut, 0, 0);
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(cOut, 0, 0, W, H);
  for (let i = 0; i < 70; i++) blotch(rnd() * W, rnd() * H, (60 + rnd() * 220) * S / 10, [[226, 212, 176], [244, 234, 208], [214, 200, 164]][i % 3], 0.07 + rnd() * 0.08, 0);

  // ---- 2. the country
  ctx.save(); path(BORDER, true); ctx.clip();
  ctx.drawImage(cIn, 0, 0, W, H);
  const pal = [[226, 190, 110], [170, 196, 118], [214, 170, 110], [196, 208, 140], [236, 214, 150], [150, 180, 110]];
  for (let i = 0; i < 170; i++) blotch(X(-130 + rnd() * 260), Y(-82 + rnd() * 164), (40 + rnd() * 170) * S / 10, pal[i % pal.length], 0.05 + rnd() * 0.07, 0.5);
  // patchwork of fields on the plains
  const fields = [[217, 184, 90], [201, 208, 124], [185, 154, 90], [230, 211, 138], [169, 191, 110], [194, 166, 106], [222, 196, 120]];
  for (let i = 0; i < 5200; i++) {
    const x = -128 + rnd() * 256, z = -80 + rnd() * 160;
    if (heightAt(x, z) > 0.6 || !insideCountry(x, z) || distToWater(x, z) < 0.8) continue;
    const fw = (0.7 + rnd() * 2.0) * S, fh = (0.5 + rnd() * 1.3) * S, a = (Math.floor(rnd() * 6) / 6) * Math.PI;
    ctx.save(); ctx.translate(X(x), Y(z)); ctx.rotate(a);
    ctx.fillStyle = rgba(fields[i % fields.length], 0.16 + rnd() * 0.2); ctx.fillRect(-fw / 2, -fh / 2, fw, fh);
    ctx.strokeStyle = 'rgba(120,90,50,0.10)'; ctx.lineWidth = 1; ctx.strokeRect(-fw / 2, -fh / 2, fw, fh);
    ctx.restore();
  }
  // pigment pooling along the inside of the border
  ctx.shadowColor = 'rgba(120,70,30,0.7)'; ctx.shadowBlur = 3.2 * S; ctx.strokeStyle = 'rgba(125,75,35,0.55)'; ctx.lineWidth = 0.6 * S;
  path(BORDER, true); ctx.stroke();
  ctx.restore();
  // soft halo outside
  ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, H);
  for (let i = 0; i < BORDER.length; i++) i ? ctx.lineTo(X(BORDER[i][0]), Y(BORDER[i][1])) : ctx.moveTo(X(BORDER[i][0]), Y(BORDER[i][1]));
  ctx.closePath(); ctx.clip('evenodd');
  ctx.shadowColor = 'rgba(110,80,45,0.45)'; ctx.shadowBlur = 1.6 * S; ctx.strokeStyle = 'rgba(120,85,50,0.4)'; ctx.lineWidth = 0.35 * S;
  path(BORDER, true); ctx.stroke(); ctx.restore();
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(128,58,34,0.9)'; ctx.lineWidth = 0.24 * S; ctx.setLineDash([1.5 * S, 0.5 * S, 0.3 * S, 0.5 * S]);
  path(BORDER, true); ctx.stroke(); ctx.setLineDash([]);

  // ---- 3. water
  const river = (pts, wu) => {
    const lw = Math.max(1.6, wu * S);
    path(pts); ctx.strokeStyle = 'rgba(126,172,198,0.26)'; ctx.lineWidth = lw * 2.5; ctx.stroke();
    path(pts); ctx.strokeStyle = 'rgba(92,144,180,0.96)'; ctx.lineWidth = lw; ctx.stroke();
    path(pts); ctx.strokeStyle = 'rgba(150,200,224,0.75)'; ctx.lineWidth = lw * 0.35; ctx.stroke();
  };
  for (const k in RIVERS) if (!RIVERS[k].major) river(RIVERS[k].path, RIVERS[k].w);
  for (const k in RIVERS) if (RIVERS[k].major) river(RIVERS[k].path, RIVERS[k].w);
  for (const k in LAKES) {
    const poly = LAKES[k];
    let cx = 0, cz = 0, r = 0; for (const p of poly) { cx += p[0]; cz += p[1]; } cx /= poly.length; cz /= poly.length;
    for (const p of poly) r = Math.max(r, Math.hypot(p[0] - cx, p[1] - cz));
    path(poly, true); ctx.strokeStyle = 'rgba(126,172,198,0.3)'; ctx.lineWidth = 0.9 * S; ctx.stroke();
    const g = ctx.createRadialGradient(X(cx), Y(cz), 0, X(cx), Y(cz), r * S);
    g.addColorStop(0, 'rgb(130,182,208)'); g.addColorStop(1, 'rgb(94,148,184)');
    path(poly, true); ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = 'rgba(52,96,134,0.8)'; ctx.lineWidth = 0.14 * S; ctx.stroke();
  }

  // ---- 4. towns: a sienna stain and the classic map symbol
  for (const c of CITIES) {
    const r = [0, 1.6, 2.2, 3.0, 5.2][c.size] * S;
    blotch(X(c.x), Y(c.z), r * 1.5, [186, 104, 76], 0.36);
    blotch(X(c.x) + r * 0.4, Y(c.z) - r * 0.3, r, [200, 130, 96], 0.22);
    const sr = [0, 0.38, 0.48, 0.6, 0.85][c.size] * S;
    ctx.beginPath(); ctx.arc(X(c.x), Y(c.z), sr, 0, 6.2832); ctx.fillStyle = 'rgba(250,240,220,0.9)'; ctx.fill();
    ctx.strokeStyle = 'rgba(110,50,32,0.95)'; ctx.lineWidth = 0.16 * S; ctx.stroke();
    ctx.beginPath(); ctx.arc(X(c.x), Y(c.z), sr * 0.42, 0, 6.2832); ctx.fillStyle = 'rgba(110,50,32,0.95)'; ctx.fill();
  }

  // ---- 5. compass rose in the south-east corner
  {
    const cx = X(126), cy = Y(92), R = 9 * S;
    ctx.save(); ctx.translate(cx, cy);
    ctx.strokeStyle = 'rgba(120,80,45,0.55)'; ctx.lineWidth = 0.12 * S;
    ctx.beginPath(); ctx.arc(0, 0, R * 0.78, 0, 6.2832); ctx.stroke(); ctx.beginPath(); ctx.arc(0, 0, R * 0.7, 0, 6.2832); ctx.stroke();
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4, len = i % 2 ? R * 0.55 : R, wd = i % 2 ? R * 0.1 : R * 0.15;
      ctx.save(); ctx.rotate(a);
      ctx.beginPath(); ctx.moveTo(0, -len); ctx.lineTo(wd, 0); ctx.lineTo(0, 0); ctx.closePath(); ctx.fillStyle = 'rgba(128,70,40,0.78)'; ctx.fill();
      ctx.beginPath(); ctx.moveTo(0, -len); ctx.lineTo(-wd, 0); ctx.lineTo(0, 0); ctx.closePath(); ctx.fillStyle = 'rgba(244,232,204,0.9)'; ctx.fill();
      ctx.strokeStyle = 'rgba(110,65,35,0.7)'; ctx.lineWidth = 0.08 * S; ctx.beginPath(); ctx.moveTo(0, -len); ctx.lineTo(wd, 0); ctx.lineTo(-wd, 0); ctx.closePath(); ctx.stroke();
      ctx.restore();
    }
    ctx.fillStyle = 'rgba(128,58,34,0.9)'; ctx.beginPath(); ctx.moveTo(0, -R * 1.3); ctx.lineTo(R * 0.09, -R * 1.08); ctx.lineTo(-R * 0.09, -R * 1.08); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  return cv;
}

// The Adriatic appears in the south-west corner once the union with Croatia is accepted.
export function paintAdria(cv, S = 10) {
  const { minX, minZ, maxZ } = BOUNDS, ctx = cv.getContext('2d');
  const X = x => (x - minX) * S, Y = z => (z - minZ) * S, rnd = mulberry32(77);
  const sea = () => { ctx.beginPath(); ctx.moveTo(X(COAST[0][0]), Y(COAST[0][1])); for (const p of COAST) ctx.lineTo(X(p[0]), Y(p[1])); ctx.lineTo(X(minX), Y(maxZ + 2)); ctx.closePath(); };
  ctx.save(); sea(); ctx.clip();
  const g = ctx.createLinearGradient(X(-140), Y(80), X(-165), Y(117));
  g.addColorStop(0, 'rgb(112,170,202)'); g.addColorStop(1, 'rgb(70,128,172)');
  ctx.fillStyle = g; ctx.fillRect(0, Y(60), X(-100), Y(maxZ) - Y(60) + 20);
  for (let i = 0; i < 40; i++) {
    const x = X(-165 + rnd() * 50), y = Y(72 + rnd() * 45), r = (20 + rnd() * 60) * S / 10;
    const gr = ctx.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(150,200,224,0.25)'); gr.addColorStop(1, 'rgba(150,200,224,0)');
    ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(x, y, r, 0, 6.2832); ctx.fill();
  }
  ctx.shadowColor = 'rgba(40,80,120,0.6)'; ctx.shadowBlur = 2.4 * S; ctx.strokeStyle = 'rgba(50,96,134,0.6)'; ctx.lineWidth = 0.5 * S;
  ctx.beginPath(); for (let i = 0; i < COAST.length; i++) i ? ctx.lineTo(X(COAST[i][0]), Y(COAST[i][1])) : ctx.moveTo(X(COAST[i][0]), Y(COAST[i][1])); ctx.stroke();
  ctx.restore();
  // a few islands
  for (const [x, z, r] of [[-150, 92, 3.2], [-143, 103, 4], [-158, 104, 2.6], [-136, 111, 2.4]]) {
    ctx.beginPath(); ctx.ellipse(X(x), Y(z), r * S * 1.5, r * S * 0.7, 0.85, 0, 6.2832);
    ctx.fillStyle = 'rgb(214,204,160)'; ctx.fill(); ctx.strokeStyle = 'rgba(110,80,45,0.6)'; ctx.lineWidth = 0.14 * S; ctx.stroke();
    ctx.beginPath(); ctx.ellipse(X(x), Y(z), r * S * 0.9, r * S * 0.35, 0.85, 0, 6.2832); ctx.fillStyle = 'rgba(150,176,110,0.8)'; ctx.fill();
  }
  ctx.strokeStyle = 'rgba(110,70,40,0.75)'; ctx.lineWidth = 0.2 * S; ctx.lineJoin = 'round';
  ctx.beginPath(); for (let i = 0; i < COAST.length; i++) i ? ctx.lineTo(X(COAST[i][0]), Y(COAST[i][1])) : ctx.moveTo(X(COAST[i][0]), Y(COAST[i][1])); ctx.stroke();
}

// small tileable grain texture (paper tooth / pigment granulation)
export function grainCanvas(N = 256) {
  const cv = document.createElement('canvas'); cv.width = cv.height = N;
  const ctx = cv.getContext('2d'), d = ctx.createImageData(N, N);
  const hash = (x, y, p, s) => { x = ((x % p) + p) % p; y = ((y % p) + p) % p; let h = (x * 374761393 + y * 668265263 + s * 982451653) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const pn = (x, y, p, s) => {
    const fx = x * p / N, fy = y * p / N, ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy;
    const ux = tx * tx * (3 - 2 * tx), uy = ty * ty * (3 - 2 * ty);
    return lerp(lerp(hash(ix, iy, p, s), hash(ix + 1, iy, p, s), ux), lerp(hash(ix, iy + 1, p, s), hash(ix + 1, iy + 1, p, s), ux), uy);
  };
  const rnd = mulberry32(5);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const v = 0.4 * pn(x, y, 8, 1) + 0.3 * pn(x, y, 24, 2) + 0.2 * pn(x, y, 64, 3) + 0.1 * rnd();
    const k = (y * N + x) * 4; d.data[k] = d.data[k + 1] = d.data[k + 2] = clamp(v * 255, 0, 255); d.data[k + 3] = 255;
  }
  ctx.putImageData(d, 0, 0);
  return cv;
}
