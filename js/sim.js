// Game simulation: economy, approval, safety, events, win / lose. No DOM, no three.js.
import {
  DEFS, LINKS, BUDGET, BUDGET_KEYS, LEGACY_NUCLEAR, BRACKET_WEIGHTS, SEASON_FARM, SEASON_TOURISM,
  CITIES, cityRadius, nearestCity, GATEWAY, BOUNDS,
  clamp, insideCountry, inLake, distToWater, distToLake, heightAt, nearestNet, nearestRail, distToSeg, ll,
} from './data.js';

export const DAYS_PER_MONTH = 30;
export const SEC_PER_DAY = 4;            // 1 month = 120 s at normal speed
export const START_YEAR = 2027;
export const ADRIA_MONTH = 19;           // August 2028
export const START_TREASURY = 2500;
export const WIN = { approval: 85, safety: 85, army: 80, months: 12 };
const TAX_BASE_Q = 2100;                 // quarterly revenue at the optimum
const SAVE_KEY = 'governor.save.v1';
const hyp = Math.hypot;

export class Sim {
  constructor() { this.h = {}; this.s = null; this._net = null; }
  on(ev, fn) { (this.h[ev] ||= []).push(fn); }
  emit(ev, ...a) { for (const fn of this.h[ev] || []) fn(...a); }
  toast(key, kind = 'info', params = {}) { this.emit('toast', { key, kind, params }); }

  newGame() {
    const [px, pz] = ll(18.83, 46.60);
    this.s = {
      v: 1, day: 0, month: 0, speed: 1,
      treasury: START_TREASURY, approval: 65, safety: 60, pop: 9.6, paid: 1,
      budget: { police: 55, health: 50, edu: 50, military: 35, social: 50, env: 40 },
      ngo: false, conscription: false,
      tax: { n: 2, rates: [16, 28, 35, 40, 45, 50] }, gambling: false,
      buildings: [{ id: 1, type: 'nuclear', x: px, z: pz, p: 1, done: true, legacy: true }],
      links: [], nextId: 2,
      flags: { gmo: false, sold: false, adria: 0, adriaOpen: false, drought: 0, haven: false },
      cnt: { approval0: 0, safety0: 0, bankrupt: 0, stable: 0, policeLow: 0, milLow: 0, threat: 0 },
      ev: { last: {}, count: {} },
      last: { income: 0, expense: 0, tax: 0 },
      over: null,
    };
    this._dirty();
  }
  _dirty() { this._net = null; this._tAge = 99; }

  // ------------------------------------------------------------ persistence
  save() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(this.s)); } catch (e) { /* storage unavailable */ } }
  static hasSave() { try { const j = localStorage.getItem(SAVE_KEY); return !!j && !JSON.parse(j).over; } catch (e) { return false; } }
  static clearSave() { try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* ignore */ } }
  load() {
    try {
      const o = JSON.parse(localStorage.getItem(SAVE_KEY));
      if (!o || o.v !== 1 || o.over) return false;
      this.s = o; this._dirty(); return true;
    } catch (e) { return false; }
  }

  // ------------------------------------------------------------ small queries
  get monthOfYear() { return this.s.month % 12; }
  get year() { return START_YEAR + Math.floor(this.s.month / 12); }
  count(type, doneOnly = true) { let n = 0; for (const b of this.s.buildings) if (b.type === type && (b.done || !doneOnly)) n++; return n; }
  eff(k) { return this.s.budget[k] * this.s.paid; }
  near(b, type, r) { for (const o of this.s.buildings) if (o !== b && o.type === type && o.done && hyp(o.x - b.x, o.z - b.z) < r) return true; return false; }
  pollutedAt(x, z, self) {
    for (const o of this.s.buildings) if (o !== self && (o.type === 'mine' || o.type === 'park') && hyp(o.x - x, o.z - z) < 9) return true;
    return false;
  }
  strength() {
    const s = this.s;
    if (s.budget.military <= 0) return 0;
    return clamp(this.eff('military') + (s.conscription ? 45 : 0) + 6 * this.count('barracks'), 0, 100);
  }
  threat() { return Math.min(75, 8 + 2.5 * this.s.month); }
  haven() { const s = this.s; return s.gambling && this.count('casino') >= 3 && this.taxRate() <= 0.001; }
  taxRate(tax = this.s.tax) { const w = BRACKET_WEIGHTS(tax.n); let r = 0; for (let i = 0; i < tax.n; i++) r += w[i] * tax.rates[i]; return r; }
  econFactor() {
    return Math.min(1.5, 1 + 0.012 * this.count('park') + 0.01 * this.count('mine') + 0.02 * this.count('casino')
      + 0.008 * this.count('hub') + 0.003 * this.count('farm') + 0.005 * this.count('tourism'));
  }
  popGrowth(r, n) {
    const s = this.s;
    return 0.0003 + (s.approval - 50) / 50 * 0.0004 - Math.max(0, r - 10) * 0.00012 - (n >= 5 ? 0.0015 * (n - 4) : 0) + (this.haven() ? 0.0015 : 0);
  }
  taxInfo(tax = this.s.tax) {
    const n = tax.n, r = this.taxRate(tax), x = r / 5;
    const f = x * 2 / (1 + x * x);
    const q = TAX_BASE_Q * (this.s.pop / 9.6) * this.econFactor() * f * (1 - 0.06 * (n - 1)) * (n >= 5 ? Math.pow(0.9, n - 4) : 1);
    const evasion = r <= 5 ? 0 : clamp(1 - 2 / (1 + x * x), 0, 0.97);
    const approval = (r <= 5 ? 3 + (5 - r) * 0.6 : -(r - 5) * 0.6) + (n === 1 ? 2 : -(n - 2) * 2.5);
    return { n, r, q, evasion, approval, popYear: Math.pow(1 + this.popGrowth(r, n), 12) - 1 };
  }
  energy() {
    const s = this.s; let supply = 0;
    for (const b of s.buildings) if (b.done && DEFS[b.type].mw) supply += b.legacy ? LEGACY_NUCLEAR.mw : DEFS[b.type].mw;
    const demand = 1850 + 6 * s.month + 200 * this.count('park') + 120 * this.count('mine') + 280 * this.count('casino') + 50 * this.count('hub');
    return { supply, demand, ratio: Math.min(1, supply / demand) };
  }
  budgetCost() { let c = 0; for (const k of BUDGET_KEYS) c += BUDGET[k] * this.s.budget[k] / 100; return c; }

  // ------------------------------------------------------------ transport network
  network() {
    if (this._net) return this._net;
    const s = this.s, B = s.buildings.filter(b => b.done), L = s.links.filter(l => l.done);
    const par = new Map();
    const find = k => { if (!par.has(k)) par.set(k, k); let r = k; while (par.get(r) !== r) r = par.get(r); par.set(k, r); return r; };
    const uni = (a, b) => { par.set(find(a), find(b)); };
    const touch = new Map();     // building id -> rail links touching it
    let gateLinks = [];
    for (const b of B) {
      if (nearestNet(b.x, b.z).d <= 3.2) uni('b' + b.id, 'N');
      find('b' + b.id);
    }
    for (const l of L) {
      const ends = [[l.ax, l.az], [l.bx, l.bz]];
      for (const [ex, ez] of ends) {
        if (nearestNet(ex, ez).d <= 2.4 || nearestCity(ex, ez).d <= 3.2) uni('l' + l.id, 'N');
        if (s.flags.adria && hyp(ex - GATEWAY.x, ez - GATEWAY.z) < 4.6) gateLinks.push(l);
      }
      for (const b of B) {
        const r = DEFS[b.type].r + 1;
        if (hyp(l.ax - b.x, l.az - b.z) <= r || hyp(l.bx - b.x, l.bz - b.z) <= r || distToSeg(b.x, b.z, l.ax, l.az, l.bx, l.bz) <= 2.2) {
          uni('l' + l.id, 'b' + b.id);
          if (l.kind === 'rail') { if (!touch.has(b.id)) touch.set(b.id, []); touch.get(b.id).push(l); }
        }
      }
      for (const o of L) {
        if (o === l) break;
        if (distToSeg(l.ax, l.az, o.ax, o.az, o.bx, o.bz) < 1.8 || distToSeg(l.bx, l.bz, o.ax, o.az, o.bx, o.bz) < 1.8
          || distToSeg(o.ax, o.az, l.ax, l.az, l.bx, l.bz) < 1.8 || distToSeg(o.bx, o.bz, l.ax, l.az, l.bx, l.bz) < 1.8) uni('l' + l.id, 'l' + o.id);
      }
    }
    const N = find('N'), conn = new Map(), rail = new Map(), served = new Map();
    for (const b of B) {
      const c = find('b' + b.id) === N;
      conn.set(b.id, c);
      rail.set(b.id, c && (nearestRail(b.x, b.z).d <= 3.2 || (touch.get(b.id) || []).some(l => find('l' + l.id) === N)));
    }
    const adriaOpen = s.flags.adria > 0 && gateLinks.some(l => l.kind === 'rail' && find('l' + l.id) === N);
    // every connected producer is served by its nearest connected trade hub
    const hubs = B.filter(b => b.type === 'hub' && conn.get(b.id));
    const val = { farm: 3, park: 6, mine: 9 };
    for (const b of B) {
      if (!val[b.type] || !conn.get(b.id)) continue;
      let best = null, bd = 45;
      for (const hb of hubs) { const d = hyp(hb.x - b.x, hb.z - b.z); if (d < bd) { bd = d; best = hb; } }
      if (best) served.set(best.id, (served.get(best.id) || 0) + val[b.type]);
    }
    return (this._net = { conn, rail, served, adriaOpen });
  }
  nearPlayerLink(x, z, r) {
    for (const l of this.s.links) if (l.done && distToSeg(x, z, l.ax, l.az, l.bx, l.bz) <= r) return true;
    return false;
  }

  // ------------------------------------------------------------ income
  ctx() {
    const s = this.s, r = this.taxRate(), n = s.tax.n, en = this.energy();
    return {
      net: this.network(), moy: this.monthOfYear, haven: this.haven(),
      energyK: Math.pow(en.ratio, 1.5),
      farmTaxK: (r > 40 || n > 4) ? 0 : (r > 25 || n > 2) ? 0.4 : 1,
      tradeOK: n <= 3 && r <= 30,
    };
  }
  incomeOf(b, c = this.ctx()) {
    if (!b.done) return 0;
    const s = this.s, d = DEFS[b.type], v = d.income;
    const conn = c.net.conn.get(b.id), connK = conn ? (c.net.rail.get(b.id) ? 1.4 : 1.25) : 1;
    const sw = c.net.adriaOpen && hyp(b.x - GATEWAY.x, b.z - GATEWAY.z) < 60 ? 1.3 : 1;
    switch (b.type) {
      case 'nuclear': return b.legacy ? LEGACY_NUCLEAR.income : v;
      case 'mine': return v * (b.hill ? 1.3 : 1) * c.energyK * connK * sw;
      case 'park': return v * c.energyK * connK * (s.flags.sold ? 0.7 : 1) * sw;
      case 'farm': return v * c.farmTaxK * (s.flags.gmo ? 1.3 : 1) * (s.flags.drought > 0 ? 0.4 : 1) * SEASON_FARM[c.moy] * connK * (this.pollutedAt(b.x, b.z, b) ? 0.4 : 1) * sw;
      case 'casino': return v * c.energyK * (c.haven ? 1.6 : 1) * (this.near(b, 'tourism', 12) ? 1.25 : 1);
      case 'hub': return c.tradeOK ? (v + (c.net.served.get(b.id) || 0)) * (c.net.adriaOpen ? 2 : 1) * sw : 0;
      case 'tourism': return this.pollutedAt(b.x, b.z, b) ? 0 : v * (s.flags.drought > 0 ? 0.8 : 1) * SEASON_TOURISM[c.moy] * (this.near(b, 'casino', 12) ? 1.6 : 1) * (b.scenic ? 1.3 : 1) * (c.haven ? 1.3 : 1) * sw;
      default: return v;
    }
  }
  forecast() {
    const c = this.ctx(); let income = 0;
    for (const b of this.s.buildings) income += this.incomeOf(b, c);
    const expense = this.budgetCost(), tax = this.taxInfo().q;
    return { income, expense, taxQ: tax, net: income + tax / 3 - expense };
  }

  // ------------------------------------------------------------ approval & safety
  approvalParts() {
    const s = this.s, e = k => this.eff(k), P = [];
    const add = (k, v) => { if (Math.abs(v) >= 0.05) P.push([k, v]); };
    add('ap_base', 60);
    const h = e('health'); add('ap_health', h >= 50 ? (h - 50) / 50 * 10 : -(50 - h) / 50 * 14);
    const ed = Math.min(100, e('edu') + (s.ngo ? 30 : 0)); add('ap_edu', ed >= 50 ? (ed - 50) / 50 * 8 : -(50 - ed) / 50 * 10);
    const so = e('social'); add('ap_social', so >= 50 ? (so - 50) / 50 * 22 : -(50 - so) / 50 * 35);
    add('ap_env', -30 + 55 * e('env') / 100);
    const p = e('police'); add('ap_safety', (s.safety - 50) / 50 * 14 - (p < 20 ? 10 * (1 - p / 20) : 0));
    const mil = s.budget.military; add('ap_military', mil > 60 ? -10 * Math.min(1, (mil - 60) / 5) : 0);
    add('ap_tax', this.taxInfo().approval);
    if (s.ngo) add('ap_ngo', -10);
    add('ap_wind', -5 * this.count('wind', false));
    let nearMines = 0; for (const b of s.buildings) if (b.type === 'mine' && b.nearCity) nearMines++;
    add('ap_mine', -7 * nearMines);
    add('ap_park', Math.min(10, 2 * this.count('park')));
    add('ap_tourism', Math.min(6, 1.5 * this.count('tourism')));
    add('ap_rural', Math.min(3, 0.5 * this.count('farm')) + Math.min(2, 0.5 * this.count('hub')));
    const en = this.energy(); if (en.ratio < 1) add('ap_energy', -Math.min(12, (1 - en.ratio) * 60));
    if (this.haven()) add('ap_haven', 12);
    if (s.flags.adria) add('ap_adria', 3 + (this.network().adriaOpen ? 8 : 0));
    return P;
  }
  approvalTarget() { let t = 0; for (const [, v] of this.approvalParts()) t += v; return clamp(t, 0, 100); }
  safetyParts() {
    const s = this.s, p = this.eff('police'), P = [];
    const add = (k, v) => { if (Math.abs(v) >= 0.05) P.push([k, v]); };
    add('sf_police', p * 1.05 - 2);
    add('sf_barracks', Math.min(6, 2 * this.count('barracks')));
    if (s.ngo) add('sf_ngo', -20);
    add('sf_casino', -this.count('casino') * (p >= 70 ? 3 : 14));
    add('sf_unrest', -(s.approval < 25 ? 8 : 0) - (this.eff('social') < 25 ? 5 : 0));
    return P;
  }
  safetyTarget() { let t = 0; for (const [, v] of this.safetyParts()) t += v; return clamp(t, 0, 100); }

  // ------------------------------------------------------------ building
  canPlace(type, x, z) {
    const s = this.s, d = DEFS[type], res = { ok: false, reason: null, warn: [], bonus: [], city: null };
    const fail = r => { res.reason = r; return res; };
    if (x < BOUNDS.minX + 2 || x > BOUNDS.maxX - 2 || z < BOUNDS.minZ + 2 || z > BOUNDS.maxZ - 2 || !insideCountry(x, z)) return fail('r_outside');
    if (inLake(x, z) || distToWater(x, z) < d.r - 0.6) return fail('r_water');
    if (this.count(type, false) >= d.max) return fail('r_max');
    for (const c of CITIES) if (hyp(c.x - x, c.z - z) < cityRadius(c) * 0.7 + 1.2) return fail('r_city');
    for (const b of s.buildings) if (hyp(b.x - x, b.z - z) < DEFS[b.type].r + d.r - 0.4) return fail('r_occupied');
    const h = heightAt(x, z), nc = nearestCity(x, z);
    if (type === 'solar' && h > 3) return fail('r_hill');
    if ((type === 'farm' && h > 1.8) || (type === 'nuclear' && h > 2) || (type === 'casino' && h > 3.4)) return fail('r_hill');
    if (type === 'nuclear' && distToWater(x, z) > 7) return fail('r_river');
    if (type === 'park') {
      let best = null, bd = Infinity, any = false;
      for (const c of CITIES) {
        const dd = hyp(c.x - x, c.z - z);
        if (dd > cityRadius(c) + 6.5) continue;
        any = true;
        if (s.buildings.some(b => b.type === 'park' && b.city === c.id)) continue;
        if (dd < bd) { bd = dd; best = c; }
      }
      if (!any) return fail('r_needCity');
      if (!best) return fail('r_cityHasPark');
      res.city = best.id;
    }
    if (type === 'farm' && this.pollutedAt(x, z)) return fail('r_pollution');
    if (type === 'casino') { if (!s.gambling) return fail('r_gambling'); if (s.safety <= 75) return fail('r_safety'); }
    const onNet = nearestNet(x, z).d <= 3.2 || this.nearPlayerLink(x, z, 2.6);
    if (type === 'hub' && !(nearestNet(x, z).d <= 2.8 || this.nearPlayerLink(x, z, 2.6))) return fail('r_needNet');
    if (type === 'safari' && nc.d < 11) return fail('r_rural');
    if (type === 'mine') { if (nc.d < 10) res.warn.push('w_mineCity'); if (h > 1.5) res.bonus.push('b_hill'); }
    if (type === 'tourism') {
      if (this.pollutedAt(x, z)) res.warn.push('w_tourNoIncome');
      if (s.buildings.some(b => b.type === 'casino' && hyp(b.x - x, b.z - z) < 12)) res.bonus.push('b_casino');
      if (distToLake(x, z) < 7 || h > 2.2) res.bonus.push('b_scenic');
    }
    if (type === 'safari') res.warn.push('w_safari');
    if (type === 'wind') res.warn.push('w_wind');
    if (['mine', 'park', 'farm'].includes(type)) { if (onNet) res.bonus.push('b_connected'); else res.warn.push('w_notConnected'); }
    if (s.treasury < d.cost) return fail('r_money');
    res.ok = true;
    return res;
  }
  build(type, x, z) {
    const s = this.s, chk = this.canPlace(type, x, z);
    if (!chk.ok) return null;
    const d = DEFS[type], h = heightAt(x, z);
    const b = { id: s.nextId++, type, x, z, p: 0, done: false };
    if (type === 'mine') { b.hill = h > 1.5; b.nearCity = nearestCity(x, z).d < 10; }
    if (type === 'tourism') b.scenic = distToLake(x, z) < 7 || h > 2.2;
    if (type === 'park') b.city = chk.city;
    s.treasury -= d.cost;
    s.buildings.push(b);
    if (type === 'safari') { s.approval = clamp(s.approval - 35, 0, 100); this.toast('t_safari', 'bad'); }
    this._dirty();
    this.emit('building', b);
    return b;
  }
  demolish(id) {
    const s = this.s, i = s.buildings.findIndex(b => b.id === id);
    if (i < 0 || s.buildings[i].legacy) return false;
    const b = s.buildings[i];
    s.buildings.splice(i, 1);
    s.treasury += Math.round(DEFS[b.type].cost * 0.2);
    this._dirty();
    this.emit('demolished', b);
    return true;
  }

  // ------------------------------------------------------------ roads & rails
  snap(x, z) {
    const s = this.s;
    for (const b of s.buildings) if (hyp(b.x - x, b.z - z) < DEFS[b.type].r + 0.8) return { x: b.x, z: b.z, kind: 'b' };
    for (const c of CITIES) if (hyp(c.x - x, c.z - z) < 3) return { x: c.x, z: c.z, kind: 'city' };
    if (s.flags.adria && hyp(GATEWAY.x - x, GATEWAY.z - z) < 5) return { x: GATEWAY.x, z: GATEWAY.z, kind: 'gate' };
    for (const l of s.links) {
      if (hyp(l.ax - x, l.az - z) < 1.8) return { x: l.ax, z: l.az, kind: 'link' };
      if (hyp(l.bx - x, l.bz - z) < 1.8) return { x: l.bx, z: l.bz, kind: 'link' };
    }
    const n = nearestNet(x, z);
    if (n.d < 2.2) return { x: n.x, z: n.z, kind: 'net' };
    return { x, z, kind: 'free' };
  }
  linkCheck(kind, a, b) {
    const s = this.s, len = hyp(b.x - a.x, b.z - a.z), res = { ok: false, reason: null, len, cost: Math.ceil(len * LINKS[kind].cost) };
    const okPt = (x, z) => insideCountry(x, z) || (s.flags.adria && hyp(GATEWAY.x - x, GATEWAY.z - z) < 5);
    if (!okPt(a.x, a.z) || !okPt(b.x, b.z)) { res.reason = 'r_outside'; return res; }
    if (len < 3) { res.reason = 'r_linkShort'; return res; }
    if (len > 130) { res.reason = 'r_linkLong'; return res; }
    const n = Math.ceil(len);
    for (let i = 1; i < n; i++) {
      const x = a.x + (b.x - a.x) * i / n, z = a.z + (b.z - a.z) * i / n;
      if (inLake(x, z)) { res.reason = 'r_linkLake'; return res; }
      if (!okPt(x, z)) { res.reason = 'r_outside'; return res; }
    }
    if (s.treasury < res.cost) { res.reason = 'r_money'; return res; }
    res.ok = true;
    return res;
  }
  buildLink(kind, a, b) {
    const s = this.s, chk = this.linkCheck(kind, a, b);
    if (!chk.ok) return null;
    const instant = LINKS[kind].daysPerUnit === 0;
    const l = { id: s.nextId++, kind, ax: a.x, az: a.z, bx: b.x, bz: b.z, len: chk.len, days: Math.max(3, chk.len * LINKS[kind].daysPerUnit), p: instant ? 1 : 0, done: instant };
    s.treasury -= chk.cost;
    s.links.push(l);
    this._dirty();
    this.emit('link', l);
    if (l.done) this._afterNetChange();
    return l;
  }
  _afterNetChange() {
    const s = this.s;
    if (s.flags.adria && !s.flags.adriaOpen && this.network().adriaOpen) {
      s.flags.adriaOpen = true;
      s.approval = clamp(s.approval + 6, 0, 100);
      this.toast('t_adriaOpen', 'good');
      this.emit('adriaOpen');
    }
  }

  // ------------------------------------------------------------ player settings
  setBudget(k, v) {
    const s = this.s; s.budget[k] = clamp(Math.round(v), 0, 100); this._tAge = 99;
    if (k === 'military' && s.budget.military <= 0 && !this._warnedArmy) { this._warnedArmy = true; this.toast('t_zeroArmy', 'bad'); }
    if (k === 'military' && s.budget.military > 0) this._warnedArmy = false;
  }
  setNgo(on) { this.s.ngo = !!on; this._tAge = 99; }
  setBrackets(n) { this.s.tax.n = clamp(n, 1, 6); this._tAge = 99; }
  setRate(i, v) { this.s.tax.rates[i] = clamp(Math.round(v), 0, 60); this._tAge = 99; }
  canGamble() { return this.s.safety >= 75; }
  setGambling(on) {
    const s = this.s;
    if (on && !this.canGamble()) return false;
    if (!on && this.count('casino', false) > 0) return false;
    s.gambling = !!on; this._tAge = 99;
    return true;
  }

  // ------------------------------------------------------------ time
  tick(dtSec) {
    const s = this.s;
    if (!s || s.over) return;
    let days = dtSec / SEC_PER_DAY;
    while (days > 1e-9 && !s.over) {
      const step = Math.min(days, 0.5, (s.month + 1) * DAYS_PER_MONTH - s.day);
      this._advance(step);
      s.day += step; days -= step;
      if (s.day >= (s.month + 1) * DAYS_PER_MONTH - 1e-9) this._monthEnd();
    }
  }
  _advance(step) {
    const s = this.s;
    let netChanged = false;
    for (const b of s.buildings) {
      if (b.done) continue;
      b.p += step / DEFS[b.type].days;
      if (b.p >= 1) { b.p = 1; b.done = true; netChanged = true; this.emit('built', b); }
    }
    for (const l of s.links) {
      if (l.done) continue;
      l.p += step / l.days;
      if (l.p >= 1) { l.p = 1; l.done = true; netChanged = true; this.emit('linkBuilt', l); }
    }
    if (netChanged) { this._dirty(); this._afterNetChange(); }
    this._tAge += step;
    if (this._tAge > 0.25) { this._tAge = 0; this._tA = this.approvalTarget(); this._tS = this.safetyTarget(); }
    const k = step / DAYS_PER_MONTH;
    s.approval = clamp(s.approval + clamp((this._tA - s.approval) * 0.3, -6, 3.5) * k, 0, 100);
    s.safety = clamp(s.safety + clamp((this._tS - s.safety) * 0.4, -9, 5) * k, 0, 100);
    s.cnt.approval0 = s.approval <= 0.5 ? s.cnt.approval0 + step : 0;
    s.cnt.safety0 = s.safety <= 0.5 ? s.cnt.safety0 + step : 0;
    if (s.cnt.approval0 > 3 * DAYS_PER_MONTH) this._end('lose', 'approval');
    else if (s.cnt.safety0 > 3 * DAYS_PER_MONTH) this._end('lose', 'safety');
  }
  _end(result, reason) {
    const s = this.s;
    if (s.over) return;
    s.over = { result, reason };
    Sim.clearSave();
    this.emit('end', s.over);
  }
  _monthEnd() {
    const s = this.s, c = this.ctx(), m = s.month;
    let income = 0; const paidOut = [];
    for (const b of s.buildings) { const v = this.incomeOf(b, c); if (v) { income += v; paidOut.push([b, v]); } }
    const quarter = (m + 1) % 3 === 0, tax = quarter ? this.taxInfo().q : 0;
    const expense = this.budgetCost(), avail = s.treasury + income + tax;
    if (avail >= expense) { s.treasury = avail - expense; s.paid = 1; s.cnt.bankrupt = 0; }
    else { s.paid = expense > 0 ? clamp(avail / expense, 0, 1) : 1; s.treasury = 0; s.cnt.bankrupt++; }
    s.last = { income, expense, tax };
    s.pop *= 1 + this.popGrowth(this.taxRate(), s.tax.n);
    if (s.flags.drought > 0) s.flags.drought--;
    this.emit('income', paidOut);
    if (quarter) this.toast('t_taxIn', 'good', { v: tax });
    // counters
    s.cnt.policeLow = s.budget.police < 20 ? s.cnt.policeLow + 1 : 0;
    s.cnt.milLow = s.budget.military < 20 ? s.cnt.milLow + 1 : 0;
    const str = this.strength(), thr = this.threat();
    s.month = m + 1; s.day = s.month * DAYS_PER_MONTH;
    this._tAge = 99;
    if (s.cnt.bankrupt >= 6) return this._end('lose', 'treasury');
    if (s.cnt.bankrupt > 0) this.toast('t_bankrupt', 'bad', { n: s.cnt.bankrupt });
    if (str <= 0) return this._end('lose', 'invasion');
    if (str < thr) {
      s.cnt.threat++;
      if (s.cnt.threat >= 3) return this._end('lose', 'invasion');
      this.toast('t_threat', 'bad', { n: s.cnt.threat });
    } else s.cnt.threat = 0;
    s.cnt.stable = (s.approval >= WIN.approval && s.safety >= WIN.safety) ? s.cnt.stable + 1 : 0;
    if (s.cnt.stable >= WIN.months && str >= WIN.army) return this._end('win', 'win');
    const hv = this.haven();
    if (hv && !s.flags.haven) this.toast('t_haven', 'good');
    s.flags.haven = hv;
    this.emit('month', s.month);
    this.save();
    this._checkEvents();
  }

  // ------------------------------------------------------------ events
  _checkEvents() {
    const s = this.s, m = s.month, ev = s.ev, moy = m % 12, rnd = Math.random;
    const ready = (id, cd) => ev.last[id] === undefined || m - ev.last[id] >= cd;
    const fire = id => { ev.last[id] = m; ev.count[id] = (ev.count[id] || 0) + 1; this.emit('event', id); };
    const str = this.strength(), en = this.energy();
    if (m >= ADRIA_MONTH && !ev.count.adria) return fire('adria');
    if ((s.cnt.milLow >= 2 || str < this.threat() || (m >= 16 && str < WIN.army)) && ready('sol', 5)) return fire('sol');
    if (s.cnt.policeLow >= 2 && ready('police', 5)) return fire('police');
    if (en.supply < en.demand && ready('power', 5)) return fire('power');
    if (m >= 3 && s.treasury < 400 && ready('corruption', 10)) return fire('corruption');
    if (m >= 4 && !s.gambling && s.safety >= 75 && s.approval >= 60 && s.treasury > 300 && ready('casino', 9)) return fire('casino');
    if (moy >= 5 && moy <= 7 && ready('flat', 9) && rnd() < 0.4) return fire('flat');
    if (!s.flags.gmo && this.count('farm') >= 2 && ready('agro', 12) && rnd() < 0.3) return fire('agro');
    if (!s.flags.sold && this.count('park') >= 2 && ready('ipari', 12) && rnd() < 0.25) return fire('ipari');
    if (m >= 2 && this.count('mine', false) < DEFS.mine.max && ready('mine', 8) && rnd() < 0.25) return fire('mine');
    if (m >= 9 && ready('corruption', 12) && rnd() < 0.08) return fire('corruption');
  }
  // options: [{ key, kind }] in display order; index is passed back to resolveEvent
  eventOptions(id) {
    if (id === 'sol') {
      const o = [{ key: 'ev_sol_fund', kind: 'accept' }];
      if (!this.s.conscription) o.push({ key: 'ev_sol_draft', kind: 'accept' });
      o.push({ key: 'refuse', kind: 'refuse' });
      return o;
    }
    return [{ key: 'accept', kind: 'accept' }, { key: 'refuse', kind: 'refuse' }];
  }
  // returns a navigation hint for the UI, or null
  resolveEvent(id, optKey) {
    const s = this.s, yes = optKey !== 'refuse';
    const hit = (da, ds = 0) => { s.approval = clamp(s.approval + da, 0, 100); s.safety = clamp(s.safety + ds, 0, 100); };
    this._tAge = 99;
    switch (id) {
      case 'agro': if (yes) { s.flags.gmo = true; hit(-35); this.toast('t_fx_gmo', 'bad'); } break;
      case 'ipari': if (yes) { const g = Math.max(500, s.treasury * 0.4); s.treasury += g; s.flags.sold = true; hit(-30); this.toast('t_fx_sold', 'bad', { v: g }); } break;
      case 'power': if (yes) return { panel: 'invest', cat: 'energy' }; break;
      case 'mine': if (yes) return { panel: 'invest', cat: 'industry', item: 'mine' }; break;
      case 'corruption': if (yes) { const g = Math.max(600, s.treasury); s.treasury += g; hit(-50, -30); this.toast('t_fx_corruption', 'bad', { v: g }); } break;
      case 'flat': if (yes) { hit(-15); this.toast('t_fx_flat', 'bad'); } else { s.flags.drought = 3; this.toast('t_drought', 'bad'); } break;
      case 'casino': if (yes) return { panel: 'tax', item: 'gambling' }; break;
      case 'police': if (yes) return { panel: 'budget', item: 'police' }; break;
      case 'sol':
        if (optKey === 'ev_sol_fund') { this.setBudget('military', 100); this.toast('t_fx_fund', 'info'); return { panel: 'budget', item: 'military' }; }
        if (optKey === 'ev_sol_draft') { s.conscription = true; hit(-25); this.toast('t_fx_draft', 'bad'); }
        break;
      case 'adria': if (yes) { s.flags.adria = 1; this._dirty(); this.emit('adria'); this.toast('t_adria', 'good'); } break;
    }
    return null;
  }
}
