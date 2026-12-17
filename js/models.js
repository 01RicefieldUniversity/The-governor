// Procedural low-poly models, coloured like a watercolour board game.
import * as THREE from 'three';

const matCache = new Map();
function mat(color, o = {}) {
  const key = color + JSON.stringify(o);
  if (!matCache.has(key)) matCache.set(key, new THREE.MeshLambertMaterial({ color, ...o }));
  return matCache.get(key);
}
const geoCache = new Map();
function geo(kind, ...a) {
  const key = kind + a.join(',');
  if (!geoCache.has(key)) {
    let g;
    if (kind === 'box') g = new THREE.BoxGeometry(...a);
    else if (kind === 'cyl') g = new THREE.CylinderGeometry(...a);
    else if (kind === 'cone') g = new THREE.ConeGeometry(...a);
    else if (kind === 'sph') g = new THREE.SphereGeometry(...a);
    geoCache.set(key, g);
  }
  return geoCache.get(key);
}
function add(g, m, x, y, z) { m.position.set(x, y, z); g.add(m); return m; }
// y is always the base of the shape
const box = (g, w, h, d, color, x = 0, y = 0, z = 0, ry = 0, o) => { const m = add(g, new THREE.Mesh(geo('box', w, h, d), mat(color, o)), x, y + h / 2, z); m.rotation.y = ry; return m; };
const cyl = (g, rt, rb, h, color, x = 0, y = 0, z = 0, seg = 12, o) => add(g, new THREE.Mesh(geo('cyl', rt, rb, h, seg), mat(color, o)), x, y + h / 2, z);
const cone = (g, r, h, color, x = 0, y = 0, z = 0, seg = 8, o) => add(g, new THREE.Mesh(geo('cone', r, h, seg), mat(color, o)), x, y + h / 2, z);
const sph = (g, r, color, x = 0, y = 0, z = 0, o) => add(g, new THREE.Mesh(geo('sph', r, 12, 8), mat(color, o)), x, y, z);
const pad = (g, r, color) => cyl(g, r, r * 1.04, 0.14, color, 0, 0, 0, 24);
let prism = null;
function prismGeo() {         // unit gable: x,z in [-.5,.5], ridge along x at y = 1
  if (prism) return prism;
  const v = new Float32Array([
    -.5, 0, .5, .5, 0, .5, .5, 1, 0, -.5, 0, .5, .5, 1, 0, -.5, 1, 0,
    .5, 0, -.5, -.5, 0, -.5, -.5, 1, 0, .5, 0, -.5, -.5, 1, 0, .5, 1, 0,
    -.5, 0, -.5, -.5, 0, .5, -.5, 1, 0,
    .5, 0, .5, .5, 0, -.5, .5, 1, 0,
  ]);
  prism = new THREE.BufferGeometry();
  prism.setAttribute('position', new THREE.BufferAttribute(v, 3));
  prism.computeVertexNormals();
  return prism;
}
function roof(g, w, h, d, color, x, y, z, ry = 0) {       // gabled roof, ridge along the x axis
  const m = add(g, new THREE.Mesh(prismGeo(), mat(color)), x, y, z);
  m.scale.set(w, h, d); m.rotation.y = ry;
  return m;
}
function tree(g, x, z, s = 1, color = 0x5f8448) {
  cyl(g, 0.05 * s, 0.07 * s, 0.25 * s, 0x6b4a2f, x, 0.1, z, 5);
  cone(g, 0.32 * s, 0.9 * s, color, x, 0.3 * s, z, 6);
}

// ------------------------------------------------------------------ energy
function wind() {
  const g = new THREE.Group(); pad(g, 2.5, 0xb7c487);
  const rotors = [];
  for (const [x, z, s] of [[-1.2, 0.6, 1], [0.9, -0.8, 1.15], [1.1, 1.2, 0.9]]) {
    cyl(g, 0.06 * s, 0.13 * s, 3 * s, 0xf2efe6, x, 0.1, z, 8);
    box(g, 0.22 * s, 0.2 * s, 0.4 * s, 0xe8e4d8, x, 3 * s, z + 0.05);
    const r = new THREE.Group();
    for (let i = 0; i < 3; i++) {
      const b = new THREE.Mesh(geo('box', 0.12 * s, 1.5 * s, 0.03), mat(0xfaf8f0));
      b.position.y = 0.75 * s; const h = new THREE.Group(); h.add(b); h.rotation.z = i * Math.PI * 2 / 3; r.add(h);
    }
    r.position.set(x, 3.1 * s + 0.1, z + 0.28 * s); g.add(r); rotors.push(r);
  }
  g.userData.tick = (t, dt) => { rotors.forEach((r, i) => { r.rotation.z -= dt * (1.6 + i * 0.3); }); };
  return g;
}
function solar() {
  const g = new THREE.Group(); pad(g, 2.7, 0xc9c48a);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) {
    const x = -1.5 + i * 1.0, z = -1.2 + j * 1.15;
    const p = box(g, 0.85, 0.05, 0.7, 0x2f4f86, x, 0.42, z); p.rotation.x = -0.5;
    const f = box(g, 0.9, 0.03, 0.75, 0xd9dde2, x, 0.39, z); f.rotation.x = -0.5;
    box(g, 0.05, 0.4, 0.05, 0x8d8f92, x, 0.1, z + 0.15);
  }
  box(g, 0.5, 0.5, 0.4, 0xe9e4d6, 1.9, 0.1, 1.7);
  return g;
}
function nuclear() {
  const g = new THREE.Group(); pad(g, 3.3, 0xcfc8b4);
  const prof = [];
  for (let i = 0; i <= 10; i++) { const t = i / 10; prof.push(new THREE.Vector2(0.62 + 0.42 * Math.pow(1 - t, 1.8) + 0.12 * t * t, t * 2.7)); }
  const lathe = new THREE.LatheGeometry(prof, 18);
  const puffs = [];
  for (const x of [-1.5, 0.3]) {
    const m = new THREE.Mesh(lathe, mat(0xe2dccf, { side: THREE.DoubleSide })); m.position.set(x, 0.12, -0.9); g.add(m);
    for (let i = 0; i < 3; i++) { const p = sph(g, 0.45, 0xffffff, x, 3, -0.9, { transparent: true, opacity: 0.75 }); p.userData = { x, ph: i / 3 }; puffs.push(p); }
  }
  cyl(g, 0.7, 0.7, 1.0, 0xefe9dc, 1.9, 0.12, 0.5, 16); sph(g, 0.7, 0xefe9dc, 1.9, 1.12, 0.5);
  cyl(g, 0.72, 0.72, 0.12, 0xb5523a, 1.9, 0.7, 0.5, 16);
  box(g, 2.6, 0.8, 1.1, 0xd8d2c2, -0.4, 0.12, 1.4); box(g, 2.6, 0.12, 1.15, 0x9fb0bd, -0.4, 0.92, 1.4);
  cyl(g, 0.08, 0.1, 2.4, 0xd9d4c8, 2.4, 0.12, -1.2, 8); cyl(g, 0.085, 0.09, 0.3, 0xb5523a, 2.4, 2.0, -1.2, 8);
  g.userData.tick = t => {
    for (const p of puffs) {
      const k = (t * 0.12 + p.userData.ph) % 1;
      p.position.set(p.userData.x + k * 0.9, 2.9 + k * 2.4, -0.9);
      p.scale.setScalar((0.6 + k * 1.6) * (1 - Math.max(0, k - 0.8) * 4.5));
    }
  };
  return g;
}

// ------------------------------------------------------------------ industry
function mine() {
  const g = new THREE.Group(); pad(g, 3.1, 0xc9a877);
  cyl(g, 2.4, 2.4, 0.04, 0xb08d5e, -0.3, 0.14, 0.1, 24); cyl(g, 1.8, 1.8, 0.04, 0x94734a, -0.35, 0.16, 0.15, 24);
  cyl(g, 1.2, 1.2, 0.04, 0x7a5c3a, -0.4, 0.18, 0.2, 24); cyl(g, 0.65, 0.65, 0.04, 0x5f4630, -0.45, 0.2, 0.25, 24);
  cone(g, 0.8, 0.9, 0xb59a6c, 2.2, 0.12, -1.4, 7); cone(g, 0.6, 0.6, 0x9b8a72, 2.5, 0.12, -0.4, 7);
  // excavator
  const ex = new THREE.Group(); box(ex, 0.5, 0.25, 0.4, 0xe0a528, 0, 0.1, 0); box(ex, 0.3, 0.25, 0.3, 0xe8b93a, -0.05, 0.35, 0);
  const arm = box(ex, 0.8, 0.09, 0.09, 0xe0a528, 0.45, 0.5, 0); arm.rotation.z = -0.5; ex.position.set(-0.3, 0.2, 0.3); g.add(ex);
  // truck on a circular haul road
  const truck = new THREE.Group(); box(truck, 0.5, 0.22, 0.3, 0xe6b530, 0, 0.08, 0); box(truck, 0.18, 0.18, 0.28, 0xf2d36b, 0.3, 0.1, 0); g.add(truck);
  const conv = box(g, 1.6, 0.07, 0.16, 0x77726a, 1.5, 0.7, 1.4); conv.rotation.z = 0.45; box(g, 0.6, 0.9, 0.6, 0xa39c8d, 2.3, 0.12, 1.5);
  g.userData.tick = t => {
    const a = t * 0.5; truck.position.set(-0.3 + Math.cos(a) * 1.95, 0.2, 0.1 + Math.sin(a) * 1.95); truck.rotation.y = -a - Math.PI / 2;
    ex.rotation.y = Math.sin(t * 0.6) * 0.8;
  };
  return g;
}
function park() {
  const g = new THREE.Group(); pad(g, 2.9, 0xc2bda8);
  for (const [x, z, w, c] of [[-1.2, -1, 1.9, 0x9fb1c2], [-1.2, 0.6, 1.9, 0xe5dcc6], [1.1, -0.9, 1.5, 0xbac4c9]]) {
    box(g, w, 0.6, 1.1, c, x, 0.12, z);
    for (let i = 0; i < 3; i++) { const s = box(g, w / 3 - 0.04, 0.22, 1.1, 0x7e8e9c, x - w / 3 + i * w / 3, 0.66, z); s.rotation.z = 0.35; }
  }
  box(g, 0.9, 1.1, 0.8, 0xf0e8d8, 1.3, 0.12, 0.9); box(g, 0.95, 0.08, 0.85, 0xb5654a, 1.3, 1.22, 0.9);
  cyl(g, 0.11, 0.15, 2.2, 0xb86a50, 0.2, 0.12, 1.7, 8); cyl(g, 0.12, 0.12, 0.25, 0xf0ebe0, 0.2, 2.0, 1.7, 8);
  const puffs = [];
  for (let i = 0; i < 3; i++) { const p = sph(g, 0.28, 0xf4f1ea, 0.2, 2.5, 1.7, { transparent: true, opacity: 0.7 }); p.userData.ph = i / 3; puffs.push(p); }
  const truck = new THREE.Group(); box(truck, 0.55, 0.3, 0.3, 0xf3efe6, 0, 0.06, 0); box(truck, 0.2, 0.22, 0.28, 0xc0503a, 0.38, 0.06, 0); g.add(truck);
  g.userData.tick = t => {
    for (const p of puffs) { const k = (t * 0.2 + p.userData.ph) % 1; p.position.set(0.2 + k * 0.8, 2.4 + k * 1.5, 1.7); p.scale.setScalar((0.5 + k * 1.3) * (1 - Math.max(0, k - 0.75) * 4)); }
    const k = (t * 0.12) % 1; truck.position.set(-2.4 + k * 4.8, 0.14, -0.15); truck.visible = k > 0.03 && k < 0.97;
  };
  return g;
}

// ------------------------------------------------------------------ countryside
function farm() {
  const g = new THREE.Group();
  const cols = [0xe3c665, 0x9ab85e, 0xa57f52, 0xc3d17c, 0xd9b04f, 0x86a853];
  let k = 0;
  for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) {
    const w = 1.55, d = 2.3; box(g, w, 0.1, d, cols[k++ % cols.length], -1.65 + i * 1.65, 0.02, -1.2 + j * 2.4);
  }
  for (let i = 0; i < 7; i++) box(g, 1.45, 0.03, 0.06, 0x8a6a44, 0, 0.12, -2.2 + i * 0.33);   // furrows on the ploughed plot
  box(g, 0.9, 0.55, 0.6, 0xb5523a, -1.9, 0.12, 0.05); roof(g, 1.0, 0.4, 0.7, 0x7a4a36, -1.9, 0.67, 0.05);
  cyl(g, 0.22, 0.22, 0.9, 0xdcd6c8, -1.2, 0.12, 0.05, 10); cone(g, 0.25, 0.25, 0xa9a399, -1.2, 1.02, 0.05, 10);
  const tr = new THREE.Group(); box(tr, 0.32, 0.18, 0.2, 0xc0392b, 0, 0.08, 0); box(tr, 0.16, 0.16, 0.18, 0xd95545, -0.06, 0.26, 0);
  cyl(tr, 0.09, 0.09, 0.22, 0x2e2a28, -0.1, 0.0, 0, 8).rotation.x = Math.PI / 2; g.add(tr);
  g.userData.tick = t => { const k = (t * 0.07) % 1, f = k < 0.5 ? k * 2 : 2 - k * 2; tr.position.set(1.65, 0.12, -2.1 + f * 1.9); tr.rotation.y = k < 0.5 ? -Math.PI / 2 : Math.PI / 2; };
  return g;
}
function tourism() {
  const g = new THREE.Group(); pad(g, 2.5, 0xd8cf9a);
  box(g, 1.5, 0.8, 0.9, 0xf4ead2, -0.8, 0.12, -0.9); roof(g, 1.7, 0.5, 1.1, 0xb5523a, -0.8, 0.92, -0.9);
  box(g, 1.4, 0.04, 0.8, 0x6fb1cc, 0.9, 0.14, -0.9);
  for (const [x, z, c] of [[0.3, 0.6, 0xd9503f], [1.0, 0.9, 0xf2c14e], [1.5, 0.2, 0x4f8fb8], [-0.4, 1.3, 0xe8e2d0]]) { cyl(g, 0.02, 0.02, 0.5, 0x8a6a4a, x, 0.12, z, 5); cone(g, 0.34, 0.2, c, x, 0.58, z, 8); }
  for (let i = 0; i < 4; i++) cyl(g, 0.035, 0.035, 1.5, 0x8a623e, -1.6 + (i % 2) * 0.4, 0.12, 0.8 + Math.floor(i / 2) * 0.4, 5);
  box(g, 0.6, 0.08, 0.6, 0x9a7148, -1.4, 1.55, 1.0); roof(g, 0.75, 0.3, 0.75, 0x6f8a4d, -1.4, 1.95, 1.0);
  tree(g, 1.9, -0.1, 0.9); tree(g, -2.0, -0.2, 0.8, 0x6f9450);
  const bal = new THREE.Group(); const env = sph(bal, 0.55, 0xd9503f, 0, 0.9, 0); env.scale.y = 1.2; sph(bal, 0.555, 0xf2c14e, 0, 0.9, 0).scale.set(0.6, 1.21, 1.01);
  box(bal, 0.18, 0.15, 0.18, 0x8a623e, 0, 0, 0); g.add(bal);
  g.userData.tick = t => { bal.position.set(0.6 + Math.sin(t * 0.21) * 0.8, 2.6 + Math.sin(t * 0.5) * 0.3, 0.2 + Math.cos(t * 0.17) * 0.7); };
  return g;
}
function safari() {
  const g = new THREE.Group(); pad(g, 2.5, 0xa9b676);
  box(g, 1.2, 0.55, 0.8, 0x8a623e, -0.9, 0.12, -0.7); roof(g, 1.4, 0.45, 1.0, 0x55703f, -0.9, 0.67, -0.7);
  for (let i = 0; i < 4; i++) cyl(g, 0.04, 0.04, 1.3, 0x7a5636, 1.0 + (i % 2) * 0.5, 0.12, -1.0 + Math.floor(i / 2) * 0.5, 5);
  box(g, 0.75, 0.5, 0.75, 0x9a7148, 1.25, 1.4, -0.75); box(g, 0.9, 0.06, 0.9, 0x55703f, 1.25, 1.9, -0.75);
  for (const [x, z, s] of [[-1.8, 0.9, 1], [-1.2, 1.5, 0.8], [0.2, 1.6, 1.1], [1.7, 1.1, 0.9], [2.0, 0.2, 0.7], [-2.0, -0.2, 0.7]]) tree(g, x, z, s, 0x4f7440);
  const deer = new THREE.Group(); box(deer, 0.34, 0.16, 0.12, 0xa8703f, 0, 0.2, 0); box(deer, 0.1, 0.2, 0.1, 0xa8703f, 0.2, 0.3, 0);
  for (const dx of [-0.12, 0.12]) box(deer, 0.04, 0.2, 0.04, 0x7a4f2c, dx, 0, 0.03); g.add(deer);
  cyl(g, 0.02, 0.02, 1.2, 0x6b4a2f, -0.2, 0.12, -0.2, 5); box(g, 0.35, 0.2, 0.02, 0xc0392b, 0.0, 1.1, -0.2);
  g.userData.tick = t => { deer.position.set(0.4 + Math.sin(t * 0.3) * 0.7, 0.14, 0.7 + Math.cos(t * 0.23) * 0.3); deer.rotation.y = Math.cos(t * 0.3) > 0 ? 0 : Math.PI; };
  return g;
}
function casino() {
  const g = new THREE.Group(); pad(g, 3.1, 0xd9c9a0);
  const glow = (c, i = 0.9) => ({ emissive: c, emissiveIntensity: i });
  box(g, 2.2, 0.9, 1.4, 0xf1dfae, -0.4, 0.12, 0.2); cyl(g, 0.55, 0.6, 0.3, 0xe3c778, -0.4, 1.02, 0.2, 14); sph(g, 0.5, 0xd6a93a, -0.4, 1.3, 0.2, glow(0x5a3a00, 0.5));
  box(g, 1.3, 0.35, 0.08, 0xc8324a, -0.4, 0.75, 0.95, 0, glow(0xc8324a)); box(g, 0.9, 0.15, 0.09, 0xf7d354, -0.4, 0.85, 0.96, 0, glow(0xf7d354));
  cone(g, 0.95, 1.2, 0x5fc4c0, 1.6, 0.12, 1.2, 4, glow(0x1f6f6c, 0.8)).rotation.y = Math.PI / 4;
  box(g, 0.7, 3.0, 0.7, 0x7c5aa8, 1.5, 0.12, -1.2, 0, glow(0x3a2266, 0.6)); box(g, 0.74, 0.1, 0.74, 0xf2a7d0, 1.5, 3.1, -1.2, 0, glow(0xf2a7d0));
  for (let i = 0; i < 5; i++) box(g, 0.72, 0.06, 0.72, 0xf7d354, 1.5, 0.5 + i * 0.5, -1.2, 0, glow(0xf7d354, 0.7));
  box(g, 1.4, 1.5, 0.7, 0xe9a04b, -1.5, 0.12, -1.3, 0, glow(0x6b3a00, 0.4)); box(g, 1.2, 0.2, 0.06, 0x4fb3e8, -1.5, 1.3, -0.93, 0, glow(0x4fb3e8));
  for (const [x, z] of [[-2.2, 1.4], [0.6, 1.9], [-1.1, 1.7]]) { cyl(g, 0.04, 0.06, 0.8, 0x8a6a4a, x, 0.12, z, 5); cone(g, 0.3, 0.3, 0x4f8a45, x, 0.85, z, 6); }
  const beams = [];
  for (const [x, z, c] of [[-0.4, 0.2, 0xfff2a8], [1.5, -1.2, 0xf2a7d0]]) {
    const b = new THREE.Mesh(geo('cone', 0.5, 5, 10, 1, true), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false }));
    b.position.y = -2.5; const h = new THREE.Group(); h.rotation.x = Math.PI; h.add(b); const piv = new THREE.Group(); piv.add(h); piv.position.set(x, 1.6, z); g.add(piv); beams.push(piv);
  }
  g.userData.tick = t => { beams.forEach((b, i) => { b.rotation.z = Math.sin(t * 0.7 + i * 2) * 0.5; b.rotation.x = Math.cos(t * 0.5 + i) * 0.4; }); };
  return g;
}

// ------------------------------------------------------------------ trade & defence
function hub() {
  const g = new THREE.Group(); pad(g, 2.7, 0xb9b4a6);
  box(g, 2.4, 0.7, 1.2, 0xa7b6c4, -0.6, 0.12, -1.1);
  add(g, new THREE.Mesh(geo('cyl', 0.6, 0.6, 2.4, 14), mat(0x8496a6)), -0.6, 0.82, -1.1).rotation.z = Math.PI / 2;
  const cc = [0xc0503a, 0x3d7ab8, 0xd9a23a, 0x4f9a5a, 0xe8e2d0, 0x8a5aa8];
  let k = 0;
  for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) for (let h = 0; h < (i + j) % 3 + 1; h++) box(g, 0.7, 0.26, 0.3, cc[k++ % 6], -1.5 + i * 0.8, 0.12 + h * 0.27, 0.6 + j * 0.4);
  for (const x of [-0.9, 1.5]) { box(g, 0.1, 1.5, 0.1, 0xe6b530, x, 0.12, 1.55); box(g, 0.1, 1.5, 0.1, 0xe6b530, x, 0.12, 0.2); box(g, 0.1, 0.1, 1.45, 0xe6b530, x, 1.6, 0.875); }
  const beam = box(g, 2.6, 0.12, 0.14, 0xe6b530, 0.3, 1.7, 0.875);
  const trolley = box(g, 0.25, 0.3, 0.3, 0x4a4a4a, 0, 1.38, 0.875);
  box(g, 0.7, 0.6, 0.5, 0xf0e8d8, 1.8, 0.12, -1.3);
  g.userData.tick = t => { trolley.position.x = 0.3 + Math.sin(t * 0.5) * 1.0; beam.position.y = 1.76; };
  return g;
}
function barracks() {
  const g = new THREE.Group(); pad(g, 2.7, 0xb3b08f);
  for (const z of [-1.4, -0.3]) { box(g, 2.4, 0.5, 0.7, 0xd6cfb4, -0.5, 0.12, z); roof(g, 2.6, 0.35, 0.9, 0x62744a, -0.5, 0.62, z); }
  box(g, 1.0, 0.6, 0.8, 0xcfc8ae, 1.6, 0.12, -0.9); roof(g, 1.15, 0.35, 0.95, 0x62744a, 1.6, 0.72, -0.9);
  box(g, 2.2, 0.03, 1.2, 0x9c9a8e, -0.6, 0.14, 1.1);
  cyl(g, 0.025, 0.03, 2.2, 0xe8e4d8, 1.0, 0.12, 1.2, 6);
  const flag = new THREE.Group(); box(flag, 0.6, 0.13, 0.02, 0xc8102e, 0.3, 0.26, 0); box(flag, 0.6, 0.13, 0.02, 0xffffff, 0.3, 0.13, 0); box(flag, 0.6, 0.13, 0.02, 0x3f7f4f, 0.3, 0, 0);
  flag.position.set(1.0, 1.9, 1.2); g.add(flag);
  for (let i = 0; i < 4; i++) cyl(g, 0.04, 0.04, 1.1, 0x7a5636, 1.7 + (i % 2) * 0.4, 0.12, 0.6 + Math.floor(i / 2) * 0.4, 5);
  box(g, 0.6, 0.35, 0.6, 0x6b7a4a, 1.9, 1.2, 0.8);
  const tank = new THREE.Group(); box(tank, 0.7, 0.2, 0.42, 0x55683c, 0, 0.05, 0); box(tank, 0.34, 0.16, 0.3, 0x62744a, -0.02, 0.25, 0);
  const bar = cyl(tank, 0.03, 0.03, 0.5, 0x3f4f2c, 0.35, 0.3, 0, 6); bar.rotation.z = Math.PI / 2; tank.position.set(-0.9, 0.15, 1.1); g.add(tank);
  g.userData.tick = t => { flag.rotation.y = Math.sin(t * 2) * 0.25; tank.position.x = -0.9 + Math.sin(t * 0.25) * 0.5; };
  return g;
}

// ------------------------------------------------------------------ Adriatic
function port() {
  const g = new THREE.Group();
  box(g, 7, 0.3, 2.2, 0xbdb7a8, 0, 0, 0); box(g, 2.0, 0.25, 4.5, 0xb0aa9b, -2.0, 0, 3.0);
  for (const x of [-1.5, 1.2]) { box(g, 0.14, 2.2, 0.14, 0xc0503a, x, 0.3, 0.8); box(g, 0.14, 2.2, 0.14, 0xc0503a, x + 0.9, 0.3, 0.8); const b = box(g, 0.16, 0.16, 2.8, 0xc0503a, x + 0.45, 2.5, 1.6); b.rotation.x = -0.12; }
  const cc = [0xc0503a, 0x3d7ab8, 0xd9a23a, 0x4f9a5a, 0xe8e2d0];
  for (let i = 0; i < 12; i++) box(g, 0.75, 0.28, 0.32, cc[i % 5], -2.9 + (i % 6) * 0.95, 0.3 + Math.floor(i / 6) * 0.29, -0.6);
  box(g, 1.6, 0.9, 0.9, 0xe9e1cc, 2.4, 0.3, -0.5); roof(g, 1.8, 0.4, 1.1, 0xb5523a, 2.4, 1.2, -0.5);
  cyl(g, 0.22, 0.3, 2.2, 0xf4f0e6, -2.0, 0.25, 5.0, 10); cyl(g, 0.24, 0.26, 0.4, 0xc8324a, -2.0, 1.2, 5.0, 10); cone(g, 0.3, 0.35, 0xc8324a, -2.0, 2.45, 5.0, 10);
  const ship = new THREE.Group(); box(ship, 3.2, 0.5, 0.9, 0x2f3b4a, 0, 0, 0); box(ship, 3.2, 0.12, 0.92, 0xb5523a, 0, -0.05, 0); box(ship, 0.7, 0.8, 0.7, 0xf2efe6, -1.1, 0.5, 0);
  for (let i = 0; i < 6; i++) box(ship, 0.55, 0.25, 0.3, cc[(i * 2) % 5], -0.3 + (i % 3) * 0.6, 0.5 + Math.floor(i / 3) * 0.26, 0);
  g.add(ship);
  g.userData.tick = t => { const k = (t * 0.03) % 1; ship.position.set(1.5 + Math.sin(k * Math.PI * 2) * 4, 0.1 + Math.sin(t) * 0.04, 3.4 + Math.cos(k * Math.PI * 2) * 1.6); ship.rotation.y = -k * Math.PI * 2 + Math.PI; };
  return g;
}
function gate() {
  const g = new THREE.Group();
  for (const x of [-0.9, 0.9]) cyl(g, 0.1, 0.13, 2.4, 0xe9e1cc, x, 0, 0, 8);
  box(g, 2.2, 0.5, 0.12, 0x2f6fa8, 0, 2.0, 0, 0, { emissive: 0x123a66, emissiveIntensity: 0.5 });
  box(g, 0.5, 0.12, 0.13, 0xf2efe6, 0, 2.2, 0.01);
  const ring = new THREE.Mesh(new THREE.RingGeometry(2.6, 3.0, 40), new THREE.MeshBasicMaterial({ color: 0x2f6fa8, transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.2; g.add(ring);
  g.userData.tick = t => { const k = (t * 0.5) % 1; ring.scale.setScalar(0.6 + k * 0.9); ring.material.opacity = 0.7 * (1 - k); };
  return g;
}

const MAKERS = { wind, solar, nuclear, mine, park, farm, tourism, safari, casino, hub, barracks, port, gate };
export function createModel(type) {
  const g = MAKERS[type]();
  g.userData.type = type;
  return g;
}
export const MODEL_TYPES = Object.keys(MAKERS);

// translucent copy used while choosing a spot
export function createGhost(type) {
  const g = createModel(type);
  const m = new THREE.MeshBasicMaterial({ color: 0x4f9a4f, transparent: true, opacity: 0.55, depthWrite: false });
  g.traverse(o => { if (o.isMesh) o.material = m; });
  g.userData.tick = null;
  g.userData.ghostMat = m;
  return g;
}
