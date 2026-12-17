// The 3D map: terrain, cities, transport ribbons, buildings, camera and picking.
import * as THREE from 'three';
import {
  BOUNDS, CITIES, cityRadius, ROADS, RAILS, RIVERS, LAKES, heightField, heightAt, insideCountry, inLake, distToWater, nearestNet,
  mulberry32, clamp, lerp, smoothstep, GATEWAY, PORT, FOREIGN_RAIL, DEFS, ll,
} from './data.js';
import { paintMap, paintAdria, grainCanvas, PAPER_HEX } from './paint.js';
import { createModel, createGhost } from './models.js';

const TEX_SCALE = 10;
const D_MIN = 42;

const TERRAIN_VS = `
varying vec2 vUv; varying vec3 vN; varying vec3 vW;
void main() { vUv = uv; vN = normal; vW = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const TERRAIN_FS = `
uniform sampler2D uMap; uniform sampler2D uGrain; uniform float uTime; uniform vec3 uSun; uniform vec3 uPaper;
varying vec2 vUv; varying vec3 vN; varying vec3 vW;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { v += a * noise(p); p *= 2.03; a *= 0.5; } return v; }
void main() {
  vec3 c = texture2D(uMap, vUv).rgb;
  float water = smoothstep(0.03, 0.11, c.b - c.r);
  float g = texture2D(uGrain, vW.xz * 0.09).r;
  float g2 = texture2D(uGrain, vW.xz * 0.37 + 0.31).r;
  c *= mix(0.93, 1.07, g) * mix(0.96, 1.04, g2);
  float ndl = dot(normalize(vN), uSun);
  float shade = clamp(1.0 + (ndl - uSun.y) * 1.1, 0.66, 1.2);
  c *= mix(shade, 1.0, water);
  float cl = fbm(vW.xz * 0.011 + vec2(uTime * 0.012, uTime * 0.005));
  c *= 1.0 - 0.17 * smoothstep(0.5, 0.72, cl);
  float sh = sin(vW.x * 2.6 + uTime * 1.1 + sin(vW.z * 2.1 + uTime * 0.6) * 1.6) * sin(vW.z * 3.3 - uTime * 0.9);
  c += water * (0.07 * smoothstep(0.55, 1.0, sh) + 0.02 * sin(uTime * 0.7 + vW.x * 0.4));
  float e = smoothstep(0.0, 0.05, min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y)));
  c = mix(uPaper, c, e);
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}`;
const RIBBON_VS = `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const RIBBON_FS = `
uniform float uDetail, uKind, uProgress, uLen, uStyle; uniform vec3 uTint;
varying vec2 vUv;
vec3 S(float r, float g, float b) { return pow(vec3(r, g, b), vec3(2.2)); }
void main() {
  float u = vUv.x, e = abs(vUv.y * 2.0 - 1.0), a = 1.0;
  vec3 col;
  if (uKind < 0.5) {
    vec3 far = S(0.70, 0.32, 0.20);
    float line = max(step(0.78, e) * step(e, 0.9), step(e, 0.08) * step(0.5, fract(u * 1.2)));
    vec3 near = mix(S(0.37, 0.35, 0.34), S(0.96, 0.93, 0.84), line);
    near = mix(near, S(0.62, 0.55, 0.44), step(0.92, e));
    col = mix(far, near, uDetail);
  } else {
    vec3 far = mix(S(0.16, 0.13, 0.12), S(0.95, 0.91, 0.80), step(0.5, fract(u * 0.26)) * step(e, 0.5));
    vec3 near = S(0.68, 0.63, 0.55);
    near = mix(near, S(0.38, 0.28, 0.20), step(0.5, fract(u * 4.4)) * step(e, 0.84));
    near = mix(near, S(0.20, 0.20, 0.23), step(0.40, e) * step(e, 0.56));
    col = mix(far, near, uDetail);
  }
  if (uStyle > 1.5) { col = uTint; a = 0.62; }                                   // placement preview
  else if (uStyle > 0.5) a = step(0.4, fract(u * 0.4)) * 0.9;                    // foreign (dashed) line
  if (u > uProgress * uLen) a *= 0.32 * step(0.5, fract(u * 0.7));              // not built yet
  if (a < 0.02) discard;
  gl_FragColor = vec4(col, a);
  #include <colorspace_fragment>
}`;

function ribbonGeometry(path, width, yOff) {
  const n = path.length, pos = new Float32Array(n * 6), uv = new Float32Array(n * 4), idx = [];
  let dist = 0;
  for (let i = 0; i < n; i++) {
    const p = path[i], a = path[Math.max(0, i - 1)], b = path[Math.min(n - 1, i + 1)];
    let tx = b[0] - a[0], tz = b[1] - a[1]; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
    if (i > 0) dist += Math.hypot(p[0] - path[i - 1][0], p[1] - path[i - 1][1]);
    const lx = p[0] - tz * width / 2, lz = p[1] + tx * width / 2, rx = p[0] + tz * width / 2, rz = p[1] - tx * width / 2;
    const y = Math.max(heightAt(p[0], p[1]), heightAt(lx, lz), heightAt(rx, rz)) + yOff;
    pos.set([lx, y, lz, rx, y, rz], i * 6);
    uv.set([dist, 0, dist, 1], i * 4);
    if (i < n - 1) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.userData.len = dist;
  return g;
}
function mergeGeometries(list) {
  let nv = 0, ni = 0;
  for (const g of list) { nv += g.attributes.position.count; ni += g.index.count; }
  const pos = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), idx = new Uint32Array(ni);
  let vo = 0, io = 0;
  for (const g of list) {
    pos.set(g.attributes.position.array, vo * 3); uv.set(g.attributes.uv.array, vo * 2);
    const a = g.index.array; for (let i = 0; i < a.length; i++) idx[io + i] = a[i] + vo;
    vo += g.attributes.position.count; io += a.length;
  }
  const m = new THREE.BufferGeometry();
  m.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  m.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  m.setIndex(new THREE.BufferAttribute(idx, 1));
  return m;
}
function straightPath(ax, az, bx, bz) {
  const n = Math.max(2, Math.ceil(Math.hypot(bx - ax, bz - az) / 0.8)), out = [];
  for (let i = 0; i <= n; i++) out.push([ax + (bx - ax) * i / n, az + (bz - az) * i / n]);
  return out;
}

export class GameMap {
  constructor(canvas, labelLayer) {
    this.canvas = canvas; this.labelLayer = labelLayer;
    this.cb = { move() {}, click() {}, cancel() {} };
    this.labels = []; this.objs = new Map(); this.linkObjs = new Map(); this.movers = []; this.tickers = [];
    this.time = 0; this.gtime = 0;
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    const scene = this.scene = new THREE.Scene();
    scene.background = new THREE.Color(PAPER_HEX);
    this.camera = new THREE.PerspectiveCamera(35, 1, 1, 2000);
    this.cam = { tx: -2, tz: 6, dist: 300, distT: 300, yaw: 0, yawT: 0, dMax: 300 };
    scene.add(new THREE.HemisphereLight(0xfff6e4, 0xc8b490, 2.1));
    const sun = new THREE.DirectionalLight(0xfff1d6, 1.9); sun.position.set(-0.55, 1, -0.35); scene.add(sun);
    this.sunDir = sun.position.clone().normalize();
    this.ray = new THREE.Raycaster(); this.ndc = new THREE.Vector2(); this.v3 = new THREE.Vector3();

    this._buildTerrain();
    this._buildNetwork();
    this._buildCities();
    this._buildTrees();
    this._buildMovers();
    this._buildClouds();
    this._buildStaticLabels();
    this._buildTools();
    this._bindInput();
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  // ================================================================ construction of the world
  _buildTerrain() {
    const hf = heightField(), nx = hf.nx, nz = hf.nz, w = nx + 1;
    const pos = new Float32Array(w * (nz + 1) * 3), uv = new Float32Array(w * (nz + 1) * 2), idx = new Uint32Array(nx * nz * 6);
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
      const k = j * w + i;
      pos[k * 3] = BOUNDS.minX + i; pos[k * 3 + 1] = hf.data[k]; pos[k * 3 + 2] = BOUNDS.minZ + j;
      uv[k * 2] = i / nx; uv[k * 2 + 1] = 1 - j / nz;
    }
    let t = 0;
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const a = j * w + i, b = a + 1, c = a + w, d = c + 1;
      idx[t++] = a; idx[t++] = c; idx[t++] = b; idx[t++] = b; idx[t++] = c; idx[t++] = d;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.computeVertexNormals();
    this.paintCanvas = paintMap(TEX_SCALE);
    const tex = this.mapTex = new THREE.CanvasTexture(this.paintCanvas);
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter;
    const grain = new THREE.CanvasTexture(grainCanvas(256));
    grain.wrapS = grain.wrapT = THREE.RepeatWrapping; grain.colorSpace = THREE.NoColorSpace;
    this.terrainMat = new THREE.ShaderMaterial({
      vertexShader: TERRAIN_VS, fragmentShader: TERRAIN_FS,
      uniforms: { uMap: { value: tex }, uGrain: { value: grain }, uTime: { value: 0 }, uSun: { value: this.sunDir }, uPaper: { value: new THREE.Color(PAPER_HEX) } },
    });
    this.terrain = new THREE.Mesh(g, this.terrainMat);
    this.terrain.frustumCulled = false;
    this.scene.add(this.terrain);
  }
  _ribbonMat(kind, style = 0) {
    return new THREE.ShaderMaterial({
      vertexShader: RIBBON_VS, fragmentShader: RIBBON_FS, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
      uniforms: { uDetail: { value: 0 }, uKind: { value: kind === 'rail' ? 1 : 0 }, uProgress: { value: 1 }, uLen: { value: 1e9 }, uStyle: { value: style }, uTint: { value: new THREE.Color(0x4f9a4f) } },
    });
  }
  _buildNetwork() {
    this.roadMat = this._ribbonMat('road'); this.railMat = this._ribbonMat('rail');
    const roads = new THREE.Mesh(mergeGeometries(ROADS.map(p => ribbonGeometry(p, 0.72, 0.1))), this.roadMat);
    const rails = new THREE.Mesh(mergeGeometries(RAILS.map(p => ribbonGeometry(p, 0.62, 0.14))), this.railMat);
    roads.renderOrder = 1; rails.renderOrder = 2;
    this.scene.add(roads, rails);
    this.ribbonMats = [this.roadMat, this.railMat];
  }
  _buildCities() {
    const rnd = mulberry32(1848), walls = [0xf3e9d2, 0xf0dfb8, 0xe9d2a8, 0xf5efe2, 0xe6c9a0, 0xdfd3c0], roofs = [0xb5523a, 0xa8482f, 0xc0603f, 0x9c4a36, 0x8f5a44];
    const H = [];   // {x, z, w, h, d, ry, wall, roof, rh}
    for (const c of CITIES) {
      const n = [0, 10, 18, 30, 120][c.size], R = cityRadius(c);
      let tries = 0, made = 0;
      while (made < n && tries++ < n * 12) {
        const a = rnd() * 6.2832, rr = R * (0.12 + 0.88 * Math.sqrt(rnd()));
        const x = c.x + Math.cos(a) * rr, z = c.z + Math.sin(a) * rr * 0.85;
        if (nearestNet(x, z).d < 0.62 || distToWater(x, z) < 0.6 || inLake(x, z)) continue;
        if (H.some(o => Math.abs(o.x - x) < 0.9 && Math.abs(o.z - z) < 0.9)) continue;
        const core = 1 - rr / R, tall = c.size === 4 ? 0.5 + core * 1.2 : 0.42 + core * 0.4;
        H.push({ x, z, w: 0.62 + rnd() * 0.4, d: 0.62 + rnd() * 0.4, h: tall * (0.9 + rnd() * 0.5), ry: Math.floor(rnd() * 4) * 0.4, wall: walls[Math.floor(rnd() * walls.length)], roof: roofs[Math.floor(rnd() * roofs.length)], rh: 0.3 + rnd() * 0.22 });
        made++;
      }
      // a church for every town
      const cx = c.x + 0.9, cz = c.z - 0.9;
      H.push({ x: cx, z: cz, w: 0.42, d: 0.42, h: 1.5, ry: 0, wall: 0xf5efe2, roof: 0x55705e, rh: 1.0 });
      H.push({ x: cx + 0.55, z: cz, w: 0.8, d: 0.5, h: 0.7, ry: 0, wall: 0xf5efe2, roof: 0xa8482f, rh: 0.35 });
    }
    const body = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), new THREE.MeshLambertMaterial({ color: 0xffffff }), H.length);
    const roofG = new THREE.ConeGeometry(0.7071, 1, 4).rotateY(Math.PI / 4).translate(0, 0.5, 0);
    const roof = new THREE.InstancedMesh(roofG, new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true }), H.length);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), col = new THREE.Color(), p = new THREE.Vector3(), s = new THREE.Vector3();
    H.forEach((o, i) => {
      const y = heightAt(o.x, o.z) + 0.03;
      e.set(0, o.ry, 0); q.setFromEuler(e);
      m.compose(p.set(o.x, y, o.z), q, s.set(o.w, o.h, o.d)); body.setMatrixAt(i, m); body.setColorAt(i, col.set(o.wall));
      m.compose(p.set(o.x, y + o.h, o.z), q, s.set(o.w * 1.12, o.rh, o.d * 1.12)); roof.setMatrixAt(i, m); roof.setColorAt(i, col.set(o.roof));
    });
    body.frustumCulled = roof.frustumCulled = false;
    this.houses = new THREE.Group(); this.houses.add(body, roof);
    // the Parliament on the Danube bank
    const bp = CITIES[0], par = new THREE.Group(), mk = (g, c) => new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: c, flatShading: true }));
    const base = mk(new THREE.BoxGeometry(3.2, 0.7, 0.9), 0xf1e6cc); base.position.y = 0.35; par.add(base);
    const dome = mk(new THREE.SphereGeometry(0.5, 10, 8, 0, 6.2832, 0, 1.6), 0xa8482f); dome.position.y = 0.9; par.add(dome);
    const spire = mk(new THREE.ConeGeometry(0.09, 0.9, 6), 0xa8482f); spire.position.y = 1.75; par.add(spire);
    for (const x of [-1.4, -0.8, 0.8, 1.4]) { const t = mk(new THREE.ConeGeometry(0.12, 0.8, 5), 0xa8482f); t.position.set(x, 1.1, 0); par.add(t); }
    par.position.set(bp.x - 1.6, heightAt(bp.x - 1.6, bp.z - 0.6) + 0.03, bp.z - 0.6); par.rotation.y = Math.PI / 2;
    this.houses.add(par);
    this.scene.add(this.houses);
  }
  _buildTrees() {
    const rnd = mulberry32(31), T = [], cols = [0x5e7f45, 0x6f8f4e, 0x7a9457, 0x86924a, 0x4f7440, 0x9a8f48];
    for (let i = 0; i < 26000 && T.length < 3000; i++) {
      const x = -128 + rnd() * 256, z = -80 + rnd() * 160, h = heightAt(x, z);
      const pr = smoothstep(0.8, 3.0, h) * 0.9 + 0.012;
      if (rnd() > pr || !insideCountry(x, z) || inLake(x, z) || distToWater(x, z) < 0.8 || nearestNet(x, z).d < 0.75) continue;
      if (CITIES.some(c => Math.hypot(c.x - x, c.z - z) < cityRadius(c) * 0.85)) continue;
      T.push({ x, z, y: h, s: 0.55 + rnd() * 0.6, c: cols[Math.floor(rnd() * cols.length)] });
    }
    const g = new THREE.ConeGeometry(0.5, 1.4, 6).translate(0, 0.7, 0);
    const mesh = new THREE.InstancedMesh(g, new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true }), T.length);
    const m = new THREE.Matrix4(), col = new THREE.Color();
    T.forEach((t, i) => { m.makeScale(t.s, t.s * (0.9 + (i % 5) * 0.06), t.s); m.setPosition(t.x, t.y, t.z); mesh.setMatrixAt(i, m); mesh.setColorAt(i, col.set(t.c)); });
    mesh.frustumCulled = false;
    this.trees = mesh; this.treeData = T;
    this.scene.add(mesh);
  }
  clearTrees(x, z, r) {
    const m = new THREE.Matrix4().makeScale(0, 0, 0); let ch = false;
    this.treeData.forEach((t, i) => { if (!t.gone && Math.hypot(t.x - x, t.z - z) < r) { t.gone = true; this.trees.setMatrixAt(i, m); ch = true; } });
    if (ch) this.trees.instanceMatrix.needsUpdate = true;
  }
  _pathInfo(path) {
    const cum = [0];
    for (let i = 1; i < path.length; i++) cum.push(cum[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]));
    return { path, cum, len: cum[cum.length - 1] };
  }
  _addMover(obj, info, speed, lateral, start) {
    this.vehicles.add(obj);
    this.movers.push({ obj, info, s: start * info.len, v: speed, lat: lateral, i: 0 });
  }
  _buildMovers() {
    this.vehicles = new THREE.Group(); this.scene.add(this.vehicles);
    const rnd = mulberry32(9), L = c => new THREE.MeshLambertMaterial({ color: c });
    const boxAt = (g, w, h, d, c, x) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), L(c)); m.position.set(x, h / 2, 0); g.add(m); };
    RAILS.forEach((p, k) => {
      if (p.length < 30) return;
      const t = new THREE.Group(), cc = [0xb5523a, 0x3d6f9a, 0x4f7f55][k % 3];
      boxAt(t, 0.7, 0.34, 0.3, 0x2f3b4a, 0.8); boxAt(t, 0.7, 0.3, 0.3, cc, 0); boxAt(t, 0.7, 0.3, 0.3, cc, -0.8); boxAt(t, 0.7, 0.3, 0.3, 0xd9a23a, -1.6);
      this._addMover(t, this._pathInfo(p), 2.2 + rnd(), 0, rnd());
    });
    ROADS.forEach((p, k) => {
      if (p.length < 25) return;
      for (let j = 0; j < 2; j++) {
        const t = new THREE.Group(); boxAt(t, 0.42, 0.24, 0.22, [0xf3efe6, 0xc0503a, 0xe6b530, 0x4f8fb8][(k + j) % 4], 0); boxAt(t, 0.16, 0.2, 0.2, 0x2f3b4a, 0.3);
        this._addMover(t, this._pathInfo(p), (1.6 + rnd()) * (j ? -1 : 1), j ? -0.22 : 0.22, rnd());
      }
    });
  }
  _buildClouds() {
    const cv = document.createElement('canvas'); cv.width = cv.height = 128; const x = cv.getContext('2d');
    for (const [cx, cy, r] of [[64, 70, 40], [40, 76, 26], [90, 74, 28], [64, 52, 26]]) {
      const g = x.createRadialGradient(cx, cy, 0, cx, cy, r); g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g; x.beginPath(); x.arc(cx, cy, r, 0, 6.2832); x.fill();
    }
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    this.cloudMat = new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: 0.4, depthWrite: false });
    this.clouds = new THREE.Group(); const rnd = mulberry32(4);
    for (let i = 0; i < 9; i++) {
      const s = new THREE.Sprite(this.cloudMat); const k = 34 + rnd() * 34; s.scale.set(k, k * 0.6, 1);
      s.position.set(-170 + rnd() * 340, 26 + rnd() * 8, -100 + rnd() * 200); s.userData.v = 1.2 + rnd() * 1.2; this.clouds.add(s);
    }
    this.clouds.renderOrder = 10; this.scene.add(this.clouds);
  }
  _buildTools() {
    this.ghosts = {};
    this.ghostRing = new THREE.Mesh(new THREE.RingGeometry(0.93, 1, 48), new THREE.MeshBasicMaterial({ color: 0x4f9a4f, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false, depthTest: false }));
    this.ghostRing.rotation.x = -Math.PI / 2; this.ghostRing.visible = false; this.ghostRing.renderOrder = 20; this.scene.add(this.ghostRing);
    this.linkPreview = new THREE.Mesh(new THREE.BufferGeometry(), this._ribbonMat('road', 2));
    this.linkPreview.visible = false; this.linkPreview.renderOrder = 21; this.linkPreview.frustumCulled = false; this.scene.add(this.linkPreview);
    this.snapRing = this.ghostRing.clone(); this.snapRing.material = this.ghostRing.material.clone(); this.snapRing.scale.setScalar(1.4); this.scene.add(this.snapRing);
    this.selRing = this.ghostRing.clone(); this.selRing.material = new THREE.MeshBasicMaterial({ color: 0xf2c14e, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false, depthTest: false }); this.scene.add(this.selRing);
  }

  // ================================================================ labels (HTML overlay)
  addLabel(o) {
    const el = document.createElement('div');
    el.className = 'lbl ' + (o.cls || ''); el.textContent = o.text || '';
    this.labelLayer.appendChild(el);
    const L = { el, x: o.x, y: o.y ?? heightAt(o.x, o.z), z: o.z, min: o.min ?? 0, max: o.max ?? 1e9, key: o.key, shown: null, dy: o.dy || 0 };
    this.labels.push(L);
    return L;
  }
  removeLabel(L) { if (!L) return; L.el.remove(); const i = this.labels.indexOf(L); if (i >= 0) this.labels.splice(i, 1); }
  _buildStaticLabels() {
    for (const c of CITIES) this.addLabel({ x: c.x, z: c.z, text: c.name, cls: 'city s' + c.size, max: c.size >= 3 ? 1e9 : c.size === 2 ? 330 : 230, dy: c.size === 4 ? 16 : 12 });
    const C = (key, lon, lat) => { const [x, z] = ll(lon, lat); this.addLabel({ x, z, key, cls: 'country', min: 120 }); };
    C('c_at', 16.0, 47.75); C('c_sk', 19.3, 48.62); C('c_ua', 23.05, 48.55); C('c_ro', 22.6, 46.75); C('c_rs', 20.0, 45.75); C('c_hr', 17.0, 45.6); C('c_si', 15.75, 46.5);
    const Wt = (key, lon, lat, max) => { const [x, z] = ll(lon, lat); this.addLabel({ x, z, key, cls: 'water', max }); };
    Wt('w_duna', 18.72, 46.72, 400); Wt('w_tisza', 20.42, 46.98, 400); Wt('w_balaton', 17.72, 46.86, 260); Wt('w_velence', 18.6, 47.2, 110);
  }
  setTexts(t) { this._t = t; for (const L of this.labels) if (L.key) L.el.textContent = t(L.key); }
  floatText(x, z, text, cls = '') {
    const L = this.addLabel({ x, z, y: heightAt(x, z) + 3.2, text, cls: 'float ' + cls });
    setTimeout(() => this.removeLabel(L), 1700);
  }
  _updateLabels() {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight, v = this.v3, d = this.cam.dist;
    for (const L of this.labels) {
      v.set(L.x, L.y, L.z).project(this.camera);
      const vis = v.z < 1 && Math.abs(v.x) < 1.15 && Math.abs(v.y) < 1.15 && d >= L.min && d <= L.max;
      if (vis !== L.shown) { L.el.style.display = vis ? '' : 'none'; L.shown = vis; }
      if (vis) L.el.style.transform = `translate3d(${((v.x + 1) * w / 2).toFixed(1)}px,${((1 - v.y) * h / 2 + L.dy).toFixed(1)}px,0) translate(-50%,-50%)`;
    }
  }

  // ================================================================ buildings and links
  reset() {
    for (const o of this.objs.values()) { this.scene.remove(o.group); this.removeLabel(o.chip); }
    for (const o of this.linkObjs.values()) this.scene.remove(o.mesh);
    this.objs.clear(); this.linkObjs.clear(); this.tickers = this.tickers.filter(t => t.keep);
    this.select(null);
  }
  addBuilding(b, animate = true) {
    const model = createModel(b.type), group = new THREE.Group();
    const y = heightAt(b.x, b.z) + 0.04;
    group.position.set(b.x, y, b.z); group.add(model);
    const r = DEFS[b.type].r;
    const scaffold = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(r * 1.5, 2.6, r * 1.5, 3, 3, 3)), new THREE.LineBasicMaterial({ color: 0x8a623e, transparent: true, opacity: 0.8 }));
    scaffold.position.y = 1.3; group.add(scaffold);
    this.scene.add(group);
    this.clearTrees(b.x, b.z, r + 0.6);
    const o = { b, group, model, scaffold, chip: null, pop: 0, pct: -1, wasDone: b.done };
    if (b.done) { scaffold.visible = false; } else { model.scale.y = 0.03; o.chip = this.addLabel({ x: b.x, z: b.z, y: y + 4.2, cls: 'chip', text: '0%' }); }
    if (animate && !b.done) o.pop = 0.35;
    this.objs.set(b.id, o);
    return o;
  }
  removeBuilding(id) {
    const o = this.objs.get(id); if (!o) return;
    this.scene.remove(o.group); this.removeLabel(o.chip); this.objs.delete(id);
    if (this.selected === id) this.select(null);
  }
  addLink(l) {
    const path = straightPath(l.ax, l.az, l.bx, l.bz), g = ribbonGeometry(path, l.kind === 'rail' ? 0.62 : 0.72, l.kind === 'rail' ? 0.16 : 0.12);
    const mat = this._ribbonMat(l.kind); mat.uniforms.uLen.value = g.userData.len; mat.uniforms.uProgress.value = l.p;
    const mesh = new THREE.Mesh(g, mat); mesh.renderOrder = 3; mesh.frustumCulled = false;
    this.scene.add(mesh); this.ribbonMats.push(mat);
    this.linkObjs.set(l.id, { l, mesh, mat });
  }
  pickBuilding(x, z) {
    let best = null, bd = Infinity;
    for (const o of this.objs.values()) { const d = Math.hypot(o.b.x - x, o.b.z - z); if (d < DEFS[o.b.type].r + 0.4 && d < bd) { bd = d; best = o.b; } }
    return best;
  }
  select(b) {
    this.selected = b ? b.id : null;
    this.selRing.visible = !!b;
    if (b) { this.selRing.position.set(b.x, heightAt(b.x, b.z) + 0.3, b.z); this.selRing.scale.setScalar(DEFS[b.type].r + 0.5); }
  }

  // ---- placement helpers
  showGhost(type, x, z, state) {
    if (this.ghostType !== type) {
      if (this.ghost) this.scene.remove(this.ghost);
      this.ghost = this.ghosts[type] ||= createGhost(type); this.ghostType = type; this.scene.add(this.ghost);
    }
    const y = heightAt(x, z) + 0.06, col = state === 'ok' ? 0x4f9a4f : state === 'warn' ? 0xe0a030 : 0xc0392b;
    this.ghost.visible = true; this.ghost.position.set(x, y, z); this.ghost.userData.ghostMat.color.set(col);
    this.ghostRing.visible = true; this.ghostRing.position.set(x, y + 0.2, z); this.ghostRing.scale.setScalar(DEFS[type].r); this.ghostRing.material.color.set(col);
  }
  hideGhost() { if (this.ghost) this.ghost.visible = false; this.ghostRing.visible = false; }
  showLinkPreview(kind, a, b, ok) {
    this.snapRing.visible = true; const e = b || a;
    this.snapRing.position.set(e.x, heightAt(e.x, e.z) + 0.3, e.z); this.snapRing.material.color.set(ok ? 0x4f9a4f : 0xc0392b);
    if (!b) { this.linkPreview.visible = false; return; }
    this.linkPreview.geometry.dispose();
    this.linkPreview.geometry = ribbonGeometry(straightPath(a.x, a.z, b.x, b.z), (kind === 'rail' ? 0.62 : 0.72) * clamp(this.cam.dist / 110, 1, 3), 0.25);
    this.linkPreview.material.uniforms.uTint.value.set(ok ? 0x4f9a4f : 0xc0392b);
    this.linkPreview.visible = true;
  }
  hideLinkPreview() { this.linkPreview.visible = false; this.snapRing.visible = false; }

  // ---- Adriatic
  revealAdria(open) {
    if (!this.adria) {
      paintAdria(this.paintCanvas, TEX_SCALE); this.mapTex.needsUpdate = true;
      const port = createModel('port'); port.position.set(PORT.x, 0.1, PORT.z); port.rotation.y = -0.72; this.scene.add(port);
      const gate = createModel('gate'); gate.position.set(GATEWAY.x, heightAt(GATEWAY.x, GATEWAY.z) + 0.05, GATEWAY.z); this.scene.add(gate);
      const mat = this._ribbonMat('rail', 1); this.ribbonMats.push(mat);
      const mesh = new THREE.Mesh(ribbonGeometry(FOREIGN_RAIL, 0.62, 0.16), mat); mesh.renderOrder = 3; this.scene.add(mesh);
      this.tickers.push({ keep: true, fn: port.userData.tick }, { keep: true, fn: gate.userData.tick });
      this.adria = { port, gate, mat, labels: [
        this.addLabel({ x: PORT.x + 2, z: PORT.z - 4, y: 4, key: 'n_port', cls: 'city s3' }),
        this.addLabel({ x: -150, z: 100, y: 0, key: 'w_adria', cls: 'water big' }),
        this.addLabel({ x: GATEWAY.x, z: GATEWAY.z, y: heightAt(GATEWAY.x, GATEWAY.z) + 3.4, key: 'n_gate', cls: 'gate' }),
      ] };
      if (this._t) this.setTexts(this._t);
    }
    if (open && !this.adria.open) {
      this.adria.open = true; this.adria.mat.uniforms.uStyle.value = 0;
      const t = new THREE.Group();
      [[0x2f3b4a, 0.8], [0x3d6f9a, 0], [0xd9a23a, -0.8], [0xc0503a, -1.6]].forEach(([c, x]) => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.3, 0.3), new THREE.MeshLambertMaterial({ color: c })); m.position.set(x, 0.15, 0); t.add(m); });
      this._addMover(t, this._pathInfo(FOREIGN_RAIL), 2.4, 0, 0.1);
    }
  }

  // ================================================================ camera & input
  resize() {
    const w = this.canvas.clientWidth || window.innerWidth, h = this.canvas.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    const th = Math.tan(THREE.MathUtils.degToRad(17.5)) * Math.min(this.camera.aspect, 2.2);
    this.cam.dMax = clamp(Math.max(172 / th, 290), 290, 800);
    this.cam.distT = clamp(this.cam.distT, D_MIN, this.cam.dMax);
  }
  fitAll() { this.cam.distT = this.cam.dist = this.cam.dMax; this.cam.tx = -2; this.cam.tz = 6; }
  rotate(dir) { this.cam.yawT += dir * Math.PI / 2; }
  zoom(f, cx, cy) {
    const c = this.cam, before = cx !== undefined ? this.flatAt(cx, cy) : null;
    c.distT = clamp(c.distT * f, D_MIN, c.dMax);
    if (before) {
      const old = c.dist; c.dist = c.distT; this._placeCamera();
      const after = this.flatAt(cx, cy);
      if (after) { c.tx += before.x - after.x; c.tz += before.z - after.z; this._clampTarget(); }
      c.dist = old; this._placeCamera();
    }
  }
  focus(x, z, dist) { const c = this.cam; c.tx = x; c.tz = z; if (dist) c.distT = clamp(dist, D_MIN, c.dMax); this._clampTarget(); }
  _clampTarget() { const c = this.cam; c.tx = clamp(c.tx, -150, 140); c.tz = clamp(c.tz, -92, 104); }
  _placeCamera() {
    const c = this.cam, k = clamp((c.dist - D_MIN) / (c.dMax - D_MIN), 0, 1), pitch = lerp(0.74, 1.12, Math.sqrt(k));
    const h = Math.sin(pitch) * c.dist, r = Math.cos(pitch) * c.dist;
    this.camera.position.set(c.tx + Math.sin(c.yaw) * r, h, c.tz + Math.cos(c.yaw) * r);
    this.camera.lookAt(c.tx, 0, c.tz);
    this.camera.updateMatrixWorld();
  }
  _ray(cx, cy) {
    const r = this.canvas.getBoundingClientRect();
    this.ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(this.ndc, this.camera);
    return this.ray.ray;
  }
  flatAt(cx, cy) {
    const ray = this._ray(cx, cy), o = ray.origin, d = ray.direction;
    if (d.y > -1e-4) return null;
    const t = -o.y / d.y;
    return { x: o.x + d.x * t, z: o.z + d.z * t };
  }
  groundAt(cx, cy) {
    const ray = this._ray(cx, cy), o = ray.origin, d = ray.direction;
    if (d.y > -1e-4) return null;
    let h = 0, x = 0, z = 0;
    for (let i = 0; i < 4; i++) { const t = (h - o.y) / d.y; x = o.x + d.x * t; z = o.z + d.z * t; h = heightAt(x, z); }
    return { x, z };
  }
  _bindInput() {
    const cv = this.canvas, P = new Map();
    let drag = null, pinch = 0;
    cv.addEventListener('contextmenu', e => { e.preventDefault(); this.cb.cancel(); });
    cv.addEventListener('pointerdown', e => {
      if (e.button === 2) return;
      cv.setPointerCapture(e.pointerId);
      P.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (P.size === 1) drag = { x: e.clientX, y: e.clientY, moved: false, g: this.flatAt(e.clientX, e.clientY) };
      else if (P.size === 2) { const [a, b] = [...P.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); if (drag) drag.moved = true; }
    });
    cv.addEventListener('pointermove', e => {
      if (P.has(e.pointerId)) P.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (P.size === 2) {
        const [a, b] = [...P.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinch > 0 && d > 0) this.zoom(pinch / d, (a.x + b.x) / 2, (a.y + b.y) / 2);
        pinch = d; return;
      }
      if (drag && P.size === 1) {
        if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 6) { drag.moved = true; cv.classList.add('grabbing'); }
        if (drag.moved && drag.g) {
          const now = this.flatAt(e.clientX, e.clientY);
          if (now) { this.cam.tx += drag.g.x - now.x; this.cam.tz += drag.g.z - now.z; this._clampTarget(); this._placeCamera(); }
          return;
        }
      }
      this.cb.move(this.groundAt(e.clientX, e.clientY), e);
    });
    const up = e => {
      if (!P.has(e.pointerId)) return;
      P.delete(e.pointerId); cv.classList.remove('grabbing');
      if (P.size === 0 && drag) { const d = drag; drag = null; if (!d.moved && e.type === 'pointerup') this.cb.click(this.groundAt(e.clientX, e.clientY), e); }
      pinch = 0;
    };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('wheel', e => { e.preventDefault(); this.zoom(Math.exp(clamp(e.deltaY, -120, 120) * 0.0016), e.clientX, e.clientY); }, { passive: false });
  }

  // ================================================================ per-frame update
  update(dt, gdt) {
    const c = this.cam;
    this.time += dt; this.gtime += gdt;
    const ease = 1 - Math.exp(-dt * 9);
    c.dist += (c.distT - c.dist) * ease; c.yaw += (c.yawT - c.yaw) * ease;
    this._placeCamera();
    this.terrainMat.uniforms.uTime.value = this.time;
    const detail = 1 - smoothstep(75, 150, c.dist);
    for (const m of this.ribbonMats) m.uniforms.uDetail.value = detail;
    // houses rise out of the paper when zooming in
    const hs = 1 - smoothstep(120, 190, c.dist);
    this.houses.visible = hs > 0.01; this.houses.scale.y = Math.max(0.01, hs);
    this.vehicles.visible = c.dist < 170;
    this.cloudMat.opacity = 0.42 * smoothstep(120, 220, c.dist);
    for (const s of this.clouds.children) { s.position.x += s.userData.v * dt; if (s.position.x > 190) s.position.x = -190; }
    // vehicles
    if (this.vehicles.visible && gdt > 0) for (const m of this.movers) {
      const inf = m.info; m.s += m.v * gdt;
      if (m.s > inf.len) m.s -= inf.len; else if (m.s < 0) m.s += inf.len;
      let i = m.i; if (inf.cum[i] > m.s) i = 0;
      while (i < inf.cum.length - 2 && inf.cum[i + 1] < m.s) i++;
      m.i = i;
      const a = inf.path[i], b = inf.path[i + 1], f = (m.s - inf.cum[i]) / Math.max(1e-6, inf.cum[i + 1] - inf.cum[i]);
      const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
      const x = a[0] + dx * f - dz / l * m.lat, z = a[1] + dz * f + dx / l * m.lat;
      m.obj.position.set(x, heightAt(x, z) + 0.2, z);
      m.obj.rotation.y = Math.atan2(-dz, dx) + (m.v < 0 ? Math.PI : 0);
    }
    // buildings (drawn larger from far away so they stay readable)
    const bs = this.bScale = 1 + 0.8 * smoothstep(110, 300, c.dist);
    if (this.ghost && this.ghost.visible) this.ghost.scale.setScalar(bs);
    for (const o of this.objs.values()) {
      const b = o.b;
      if (!b.done) {
        o.model.scale.y = Math.max(0.03, b.p);
        const pc = Math.floor(b.p * 100);
        if (pc !== o.pct && o.chip) { o.pct = pc; o.chip.el.textContent = pc + '%'; }
      } else if (!o.wasDone) {
        o.wasDone = true; o.pop = 0.6; o.scaffold.visible = false; o.model.scale.y = 1; this.removeLabel(o.chip); o.chip = null;
      }
      let pk = 1;
      if (o.pop > 0) { o.pop = Math.max(0, o.pop - dt); pk = 1 + Math.sin(o.pop / 0.6 * Math.PI) * 0.18; }
      o.group.scale.setScalar(bs * pk);
      if (b.done && o.model.userData.tick && c.dist < 260) o.model.userData.tick(this.gtime * 0.35 + b.id, gdt * 0.35 + dt * 0.15);
    }
    for (const t of this.tickers) t.fn(this.time, dt);
    for (const o of this.linkObjs.values()) o.mat.uniforms.uProgress.value = o.l.done ? 1 : o.l.p;
    if (this.selRing.visible) this.selRing.rotation.z = this.time * 0.6;
    this.renderer.render(this.scene, this.camera);
    this._updateLabels();
  }

  // ================================================================ thumbnails for the build cards
  makeThumbnails(types, w = 200, h = 150) {
    const out = {}, cv = document.createElement('canvas');
    const r = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true });
    r.setPixelRatio(1); r.setSize(w, h, false);
    const sc = new THREE.Scene();
    sc.add(new THREE.HemisphereLight(0xfff6e4, 0xc8b490, 2.2));
    const sun = new THREE.DirectionalLight(0xfff1d6, 2.0); sun.position.set(-0.6, 1, 0.5); sc.add(sun);
    const cam = new THREE.PerspectiveCamera(30, w / h, 0.1, 100);
    for (const t of types) {
      const m = createModel(t);
      if (m.userData.tick) m.userData.tick(2.2, 0);
      sc.add(m);
      const box = new THREE.Box3().setFromObject(m), ctr = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
      const d = Math.max(size.x, size.z, size.y * 1.3) * 1.75;
      cam.position.set(ctr.x + d * 0.55, ctr.y + d * 0.62, ctr.z + d * 0.75); cam.lookAt(ctr.x, ctr.y * 0.8, ctr.z);
      r.render(sc, cam);
      out[t] = cv.toDataURL('image/png');
      sc.remove(m);
    }
    r.dispose(); r.forceContextLoss();
    return out;
  }
}
