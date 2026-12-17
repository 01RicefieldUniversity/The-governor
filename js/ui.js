// User interface: HUD, panels, placement tools, event pop-ups and the end screen.
import { t, money, signed, pct, num, dateStr, LANGS, LANG_NAMES, getLang } from './i18n.js';
import { DEFS, LINKS, CATS, CAT_ITEMS, BUDGET, BUDGET_KEYS, UNIT_KM, LEGACY_NUCLEAR } from './data.js';
import { WIN, DAYS_PER_MONTH } from './sim.js';

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

const ICONS = {
  gear: '<circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="6.6"/><path d="M12 2.6v2.8M12 18.6v2.8M2.6 12h2.8M18.6 12h2.8M5.35 5.35l1.98 1.98M16.67 16.67l1.98 1.98M5.35 18.65l1.98-1.98M16.67 7.33l1.98-1.98"/>',
  percent: '<circle cx="7" cy="7" r="2.6"/><circle cx="17" cy="17" r="2.6"/><path d="M19 5 5 19"/>',
  sliders: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  build: '<path d="M14 4l6 6-3 3-6-6zM12.5 8.5 4 17l3 3 8.5-8.5"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.3a2.6 2.6 0 1 1 3.6 2.4c-.8.4-1.1.9-1.1 1.8M12 17h.01"/>',
  pause: '<path d="M8 5v14M16 5v14"/>',
  play: '<path d="M7 4.5v15l12-7.5z"/>',
  fast: '<path d="M4 5v14l8-7zM13 5v14l8-7z"/>',
  rotL: '<path d="M4 5v5h5"/><path d="M5.2 14.5A7.5 7.5 0 1 0 6.6 7.2L4 10"/>',
  rotR: '<path d="M20 5v5h-5"/><path d="M18.8 14.5A7.5 7.5 0 1 1 17.4 7.2L20 10"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  coin: '<ellipse cx="12" cy="7" rx="7" ry="3"/><path d="M5 7v5c0 1.7 3.1 3 7 3s7-1.3 7-3V7M5 12v5c0 1.7 3.1 3 7 3s7-1.3 7-3v-5"/>',
  smile: '<circle cx="12" cy="12" r="9"/><path d="M8.5 14.2c1 1.3 2.2 1.9 3.5 1.9s2.5-.6 3.5-1.9M9 9.5h.01M15 9.5h.01"/>',
  shield: '<path d="M12 3l7.5 3v5.5c0 4.5-3 8-7.5 9.5-4.5-1.5-7.5-5-7.5-9.5V6z"/>',
  star: '<path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8-5.2-2.8-5.2 2.8 1-5.8-4.3-4.1 5.9-.8z"/>',
  people: '<circle cx="9" cy="8" r="3"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M16 5.2a3 3 0 0 1 0 5.6M17.5 14.3c2.1.8 3.5 2.9 3.5 5.7"/>',
  flag: '<path d="M6 21V4M6 4.5h11l-2.2 3.7L17 12H6"/>',
  bolt: '<path d="M13 2.5 5 13.5h6l-1 8 8-11h-6z"/>',
  factory: '<path d="M3 20V9l6 4V9l6 4V4h4v16zM7 16.5h2M12 16.5h2"/>',
  leaf: '<path d="M5 19c0-8 5-13 14-14 0 9-5 14-14 14zM5 19l8-8"/>',
  truck: '<path d="M2.5 6.5h11v10h-11zM13.5 10h4l3 3.2v3.3h-7"/><circle cx="7" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/>',
  castle: '<path d="M4 20V9h3V6h3v3h4V6h3v3h3v11zM10 20v-4.5a2 2 0 0 1 4 0V20"/>',
  music: '<path d="M9 18V5.5l10-2V16"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/>',
  speaker: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4zM15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11"/>',
  mute: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4zM16 9.5l5 5M21 9.5l-5 5"/>',
  next: '<path d="M5 5v14l10-7zM18.5 5v14"/>',
  trash: '<path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13M10 11v5.5M14 11v5.5"/>',
};
const ic = n => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n]}</svg>`;
const CAT_ICON = { energy: 'bolt', industry: 'factory', agri: 'leaf', trade: 'truck', defense: 'castle' };
const svgThumb = inner => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 78 62"><g transform="rotate(-30 39 31)">${inner}</g></svg>`);
const LINK_THUMB = {
  road: svgThumb('<path d="M-20 31h120" stroke="#6b6259" stroke-width="14"/><path d="M-20 31h120" stroke="#f8f0d8" stroke-width="1.6" stroke-dasharray="7 6"/>'),
  rail: svgThumb('<path d="M-20 31h120" stroke="#7a5a3c" stroke-width="15" stroke-dasharray="3 5"/><path d="M-20 26.5h120M-20 35.5h120" stroke="#3b3b3b" stroke-width="2.2"/>'),
};
const isLink = type => type === 'road' || type === 'rail';
const sm = v => (v > 0.5 ? '+' : v < -0.5 ? '−' : '') + money(Math.abs(v));

export class UI {
  constructor({ sim, map, audio, thumbs, onLang, onRestart }) {
    Object.assign(this, { sim, map, audio, thumbs, onLang, onRestart });
    this.hud = $('hud'); this.pInvest = $('panel-invest'); this.pSide = $('panel-side');
    this.info = $('info'); this.pop = $('popover'); this.toolbar = $('toolbar'); this.toasts = $('toasts');
    this.tip = $('tooltip'); this.evEl = $('event'); this.endEl = $('screen-end'); this.mapctl = $('mapctl');
    this.tab = null; this.investOpen = window.innerWidth > 900; this.cat = 'energy';
    this.tool = null; this.sel = null; this.modal = false; this.popKind = null; this.prevSpeed = 1;
    this._tHud = 0; this._tSlow = 0; this._press = null; this.active = false;
    this._bind();
  }

  // ------------------------------------------------------------ lifecycle
  start() {
    this.active = true;
    for (const el of [this.hud, this.mapctl]) el.classList.remove('hidden');
    this.renderAll();
  }
  renderAll() {
    this.renderHud(); this.renderInvest(); this.renderSide(); this.renderMapctl();
    if (this.tool) this.showToolbar();
    this.hidePop();
    if (this.sel) this.renderInfo();
    this.updateHud();
  }
  update(now) {
    if (!this.active) return;
    if (now - this._tHud > 180) { this._tHud = now; this.updateHud(); }
    if (now - this._tSlow > 480) {
      this._tSlow = now;
      this.updateInvest();
      if (this.tab === 'budget') this.updateBudget();
      if (this.tab === 'tax') this.updateTax();
      if (this.sel) this.renderInfo(true);
      if (this.popKind) this.fillPop();
    }
  }

  // ------------------------------------------------------------ events binding
  _bind() {
    const { map, sim, audio } = this;
    map.cb.move = (pt, e) => this.hover(pt, e);
    map.cb.click = (pt, e) => this.mapClick(pt, e);
    map.cb.cancel = () => this.escape(true);
    map.canvas.addEventListener('pointerleave', () => { if (this.tool && !this.tool.drag) this.clearHover(); });

    this.hud.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      b.blur();
      if (b.dataset.speed !== undefined) { this.setSpeed(+b.dataset.speed); audio.play('click'); }
      else if (b.dataset.tab) { this.openTab(b.dataset.tab); audio.play('tab'); }
      else if (b.dataset.pop) { this.togglePop(b.dataset.pop, b); audio.play('click'); }
    });
    this.mapctl.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      b.blur(); audio.play('click');
      const a = b.dataset.act;
      if (a === 'rotL') map.rotate(-1); else if (a === 'rotR') map.rotate(1); else if (a === 'in') map.zoom(0.72); else map.zoom(1.38);
    });

    // investment panel: categories, cards (click or drag onto the map)
    this.pInvest.addEventListener('click', e => {
      const c = e.target.closest('[data-cat]');
      if (c) { this.cat = c.dataset.cat; this.renderInvest(); audio.play('tab'); return; }
      if (e.target.closest('[data-close]')) { this.investOpen = false; this.renderInvest(); this.syncTabs(); audio.play('click'); }
    });
    this.pInvest.addEventListener('pointerdown', e => {
      const card = e.target.closest('.card'); if (!card || e.button !== 0) return;
      if (e.pointerType === 'mouse') e.preventDefault();
      this._press = { type: card.dataset.type, x: e.clientX, y: e.clientY, moved: false, id: e.pointerId };
    });
    window.addEventListener('pointermove', e => {
      const p = this._press; if (!p || e.pointerId !== p.id) return;
      if (!p.moved && Math.hypot(e.clientX - p.x, e.clientY - p.y) > 8) { p.moved = true; this.startTool(p.type, true); }
      if (p.moved) {
        if (this._overMap(e)) this.hover(map.groundAt(e.clientX, e.clientY), e); else this.clearHover();
      }
    });
    const release = e => {
      const p = this._press; if (!p || e.pointerId !== p.id) return;
      this._press = null;
      if (!p.moved) { if (e.type === 'pointerup') this.toggleTool(p.type); return; }
      if (!this.tool) return;
      this.tool.drag = false;
      if (e.type === 'pointerup' && this._overMap(e)) this.mapClick(map.groundAt(e.clientX, e.clientY), e, true);
      else this.cancelTool();
    };
    window.addEventListener('pointerup', release); window.addEventListener('pointercancel', release);

    // side panel (budget / tax / options / help)
    this.pSide.addEventListener('input', e => {
      const el = e.target;
      if (el.dataset.budget) { sim.setBudget(el.dataset.budget, +el.value); this.updateBudget(); audio.play('tick'); }
      else if (el.dataset.rate !== undefined) { sim.setRate(+el.dataset.rate, +el.value); this.updateTax(); audio.play('tick'); }
      else if (el.id === 'vol-m') { audio.setMusic(el.value / 100); this._fill(el); }
      else if (el.id === 'vol-s') { audio.setSfx(el.value / 100); this._fill(el); audio.play('tick'); }
    });
    this.pSide.addEventListener('change', e => {
      const el = e.target;
      if (el.id === 'ngo') { sim.setNgo(el.checked); audio.play(el.checked ? 'bad' : 'click'); this.updateBudget(); }
      else if (el.id === 'gamb') {
        const ok = sim.setGambling(el.checked);
        if (!ok) { el.checked = sim.s.gambling; audio.play('error'); }
        else if (el.checked) { this.toast(t('t_gamblingOn'), 'good'); audio.play('good'); }
        this.updateTax(); this.updateInvest();
      }
    });
    this.pSide.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.close) { this.tab = null; this.renderSide(); audio.play('click'); }
      else if (b.dataset.n) { sim.setBrackets(+b.dataset.n); this.renderSide(); audio.play('click'); }
      else if (b.dataset.lang) { audio.play('click'); this.onLang(b.dataset.lang); }
      else if (b.id === 'mute-m') { audio.setMusicOn(!audio.set.musicOn); this.renderSide(); }
      else if (b.id === 'mute-s') { audio.setSfxOn(!audio.set.sfxOn); this.renderSide(); audio.play('click'); }
      else if (b.id === 'next-track') { audio.next(); }
      else if (b.id === 'restart') {
        if (b.dataset.sure) this.onRestart();
        else { b.dataset.sure = '1'; b.textContent = t('restartSure'); audio.play('alert'); }
      }
    });

    this.info.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.act === 'close') { this.closeInfo(); audio.play('click'); }
      else if (b.dataset.act === 'demolish') {
        if (this._sure) { const id = this.sel; this.closeInfo(); sim.demolish(id); }
        else { this._sure = true; this.renderInfo(); audio.play('alert'); }
      }
    });
    this.toolbar.addEventListener('click', e => { if (e.target.closest('button')) { this.cancelTool(); audio.play('click'); } });
    document.addEventListener('pointerdown', e => {
      if (this.popKind && !e.target.closest('#popover') && !e.target.closest('[data-pop]')) this.hidePop();
    });
    this.evEl.addEventListener('click', e => {
      const b = e.target.closest('[data-opt]'); if (!b || !this._event) return;
      const id = this._event; this._event = null;
      audio.play('click');
      const nav = sim.resolveEvent(id, b.dataset.opt);
      this.evEl.classList.add('hidden'); this.evEl.innerHTML = ''; this.modal = false;
      this.updateHud();
      if (nav) this.navigate(nav); else if (this.tab) this.renderSide();
    });
    this.endEl.addEventListener('click', e => { if (e.target.closest('#again')) this.onRestart(); });
  }
  _overMap(e) { const el = document.elementFromPoint(e.clientX, e.clientY); return el === this.map.canvas; }
  _fill(el) { el.style.setProperty('--p', ((el.value - el.min) / (el.max - el.min) * 100) + '%'); }

  // ------------------------------------------------------------ HUD
  renderHud() {
    this.hud.innerHTML = `
      <div class="hud-left">
        <div class="date"><b id="h-date"></b><div class="daybar"><i id="h-day"></i></div></div>
        <div class="speed">
          <button class="iconbtn" data-speed="0" title="${esc(t('pause'))}">${ic('pause')}</button>
          <button class="iconbtn" data-speed="1" title="${esc(t('speed1'))}">${ic('play')}</button>
          <button class="iconbtn" data-speed="4" title="${esc(t('speed4'))}">${ic('fast')}</button>
        </div>
      </div>
      <div class="stats">
        <div class="stat treasury" title="${esc(t('treasury'))}"><span class="k">${ic('coin')}${t('treasury')}</span><span class="v"><span id="h-treasury"></span><small id="h-net"></small></span></div>
        <button class="stat" data-pop="approval" title="${esc(t('approval'))}"><span class="k">${ic('smile')}${t('approval')}</span><span class="v gauge"><span class="bar"><i id="h-apbar"></i></span><span id="h-approval"></span></span></button>
        <button class="stat" data-pop="safety" title="${esc(t('safety'))}"><span class="k">${ic('shield')}${t('safety')}</span><span class="v gauge"><span class="bar"><i id="h-sfbar"></i></span><span id="h-safety"></span></span></button>
        <button class="stat" data-pop="army" title="${esc(t('army'))} / ${esc(t('threat'))}"><span class="k">${ic('star')}${t('army')}<span class="wide">&nbsp;/ ${t('threat')}</span></span><span class="v"><span id="h-army"></span><small id="h-threat"></small></span></button>
        <div class="stat pop" title="${esc(t('population'))}"><span class="k">${ic('people')}${t('population')}</span><span class="v" id="h-pop"></span></div>
        <button class="stat stable" data-pop="stable" title="${esc(t('stability'))}"><span class="k">${ic('flag')}${t('stability')}</span><span class="v" id="h-stable"></span></button>
      </div>
      <nav class="tabs">
        <button class="iconbtn" data-tab="help" title="${esc(t('tabHelp'))}">${ic('help')}</button>
        <button class="iconbtn" data-tab="invest" title="${esc(t('tabInvest'))}">${ic('build')}<span>${t('tabInvest')}</span></button>
        <button class="iconbtn" data-tab="budget" title="${esc(t('tabBudget'))}">${ic('sliders')}<span>${t('tabBudget')}</span></button>
        <button class="iconbtn" data-tab="tax" title="${esc(t('tabTax'))}">${ic('percent')}<span>${t('tabTax')}</span></button>
        <button class="iconbtn" data-tab="options" title="${esc(t('tabOptions'))}">${ic('gear')}</button>
      </nav>`;
    this.syncTabs();
  }
  syncTabs() {
    for (const b of this.hud.querySelectorAll('[data-tab]')) b.classList.toggle('on', b.dataset.tab === 'invest' ? this.investOpen : b.dataset.tab === this.tab);
  }
  updateHud() {
    const sim = this.sim, s = sim.s; if (!s) return;
    const f = sim.forecast(), str = sim.strength(), thr = sim.threat();
    $('h-date').textContent = dateStr(sim.year, sim.monthOfYear);
    $('h-day').style.width = ((s.day % DAYS_PER_MONTH) / DAYS_PER_MONTH * 100).toFixed(1) + '%';
    $('h-treasury').textContent = money(s.treasury);
    const net = $('h-net'); net.textContent = signed(Math.round(f.net)) + t('perMonth'); net.className = f.net >= 0 ? 'good' : 'bad';
    const gauge = (id, bar, v) => {
      $(id).textContent = pct(Math.round(v));
      const b = $(bar); b.style.width = clamp(v, 0, 100) + '%'; b.style.backgroundColor = `hsl(${(v * 1.2).toFixed(0)}, 62%, 41%)`;
      $(id).style.color = `hsl(${(v * 1.2).toFixed(0)}, 70%, 30%)`;
    };
    gauge('h-approval', 'h-apbar', s.approval); gauge('h-safety', 'h-sfbar', s.safety);
    const a = $('h-army'); a.textContent = pct(Math.round(str)); a.className = str < thr ? 'bad' : '';
    $('h-threat').textContent = '/ ' + pct(Math.round(thr));
    $('h-pop').textContent = num(s.pop, 2) + ' ' + t('million');
    $('h-stable').textContent = `${s.cnt.stable}/${WIN.months} ${t('monthsShort')}`;
    this.hud.classList.toggle('warn-treasury', s.treasury <= 0);
    for (const b of this.hud.querySelectorAll('[data-speed]')) b.classList.toggle('on', +b.dataset.speed === s.speed);
  }
  setSpeed(v) { const s = this.sim.s; if (v > 0) this.prevSpeed = v; s.speed = v; this.updateHud(); }
  togglePause() { const s = this.sim.s; if (s.speed > 0) { this.prevSpeed = s.speed; s.speed = 0; } else s.speed = this.prevSpeed || 1; this.updateHud(); }

  renderMapctl() {
    this.mapctl.innerHTML = `
      <button class="iconbtn" data-act="rotL" title="${esc(t('rotL'))}">${ic('rotL')}</button>
      <button class="iconbtn" data-act="rotR" title="${esc(t('rotR'))}">${ic('rotR')}</button>
      <button class="iconbtn" data-act="out" title="${esc(t('zoomOut'))}">${ic('minus')}</button>
      <button class="iconbtn" data-act="in" title="${esc(t('zoomIn'))}">${ic('plus')}</button>`;
  }

  // ------------------------------------------------------------ popovers (what affects approval / safety)
  togglePop(kind, anchor) {
    if (this.popKind === kind) return this.hidePop();
    this.popKind = kind; this.pop.classList.remove('hidden'); this.fillPop();
    const r = anchor.getBoundingClientRect();
    this.pop.style.left = clamp(r.left + r.width / 2 - 145, 8, window.innerWidth - 298) + 'px';
    this.pop.style.top = (r.bottom + 10) + 'px';
  }
  hidePop() { this.popKind = null; this.pop.classList.add('hidden'); }
  fillPop() {
    const sim = this.sim, k = this.popKind; let html = '';
    if (k === 'approval' || k === 'safety') {
      const parts = k === 'approval' ? sim.approvalParts() : sim.safetyParts();
      const target = k === 'approval' ? sim.approvalTarget() : sim.safetyTarget();
      html = `<h3>${t(k)}: ${t('whatAffects')}</h3>` + parts.map(([key, v]) => `<div class="kv"><span>${t(key)}</span><b class="${v >= 0 ? 'good' : 'bad'}">${signed(v, 1)}</b></div>`).join('')
        + `<div class="kv total"><span>${t('target')}</span><b>${pct(Math.round(target))}</b></div>`;
    } else if (k === 'army') {
      html = `<h3>${t('army')} / ${t('threat')}</h3><p>${t('threatInfo', { t: Math.round(sim.threat()), s: Math.round(sim.strength()) })}</p>`;
    } else html = `<h3>${t('stability')}</h3><p>${t('winGoal')}</p>`;
    this.pop.innerHTML = html;
  }

  // ------------------------------------------------------------ investments panel
  openTab(tab) {
    if (tab === 'invest') { this.investOpen = !this.investOpen; this.renderInvest(); }
    else { this.tab = this.tab === tab ? null : tab; this.renderSide(); }
    this.syncTabs();
  }
  renderInvest() {
    const p = this.pInvest;
    p.classList.toggle('open', this.investOpen && this.active);
    if (!this.investOpen) return;
    p.innerHTML = `
      <div class="phead"><h2>${t('tabInvest')}</h2><button class="iconbtn x" data-close="1" title="${esc(t('close'))}">${ic('x')}</button></div>
      <div class="cats">${CATS.map(c => `<button data-cat="${c}" title="${esc(t('cat_' + c))}" class="${c === this.cat ? 'on' : ''}">${ic(CAT_ICON[c])}</button>`).join('')}</div>
      <div class="catname">${t('cat_' + this.cat)}</div>
      <div class="hint">${t('dragHint')}</div>
      <div class="pbody">${CAT_ITEMS[this.cat].map(k => this._card(k)).join('')}
        ${this.cat === 'energy' ? `<div class="energy" id="energy"><div class="kv"><span>${t('energyBalance')}</span><b id="en-val"></b></div><div class="bar"><i id="en-bar"></i></div><div class="muted">${t('supply')} / ${t('demand')} (MW)</div></div>` : ''}
      </div>`;
    this.updateInvest();
  }
  _card(type) {
    let cost, inc = '', time, cnt = '', thumb;
    if (isLink(type)) {
      const L = LINKS[type], per = 10 / UNIT_KM;
      cost = `${money(L.cost * per)} / 10 ${t('km')}`;
      time = L.daysPerUnit ? `${num(L.daysPerUnit * per, 1)} ${t('days')} / 10 ${t('km')}` : t('instant');
      thumb = LINK_THUMB[type];
    } else {
      const d = DEFS[type];
      cost = money(d.cost);
      inc = d.income >= 0 ? `<span class="good">+${num(d.income)}${t('perMonth')}${type === 'farm' || type === 'tourism' ? ` (${t('seasonal')})` : ''}</span>` : `<span class="bad">${t('upkeep')}: ${num(-d.income)}${t('perMonth')}</span>`;
      time = `${d.days} ${t('days')}`;
      cnt = `<i data-cnt="${type}"></i>`;
      thumb = this.thumbs[type] || '';
    }
    return `<div class="card" data-type="${type}">
      <img class="thumb" src="${thumb}" alt="" draggable="false">
      <div class="cb"><div class="cn"><span>${t('n_' + type)}</span>${cnt}</div>
      <div class="cm"><span class="cost">${cost}</span>${inc}<span class="muted">${time}</span></div>
      <div class="cd">${t('d_' + type)}</div></div></div>`;
  }
  updateInvest() {
    if (!this.investOpen || !this.active) return;
    const sim = this.sim, s = sim.s;
    for (const c of this.pInvest.querySelectorAll('.card')) {
      const type = c.dataset.type, link = isLink(type);
      c.classList.toggle('active', !!this.tool && this.tool.type === type);
      if (link) continue;
      const d = DEFS[type], n = sim.count(type, false);
      c.classList.toggle('poor', s.treasury < d.cost);
      c.classList.toggle('maxed', n >= d.max || (type === 'casino' && !s.gambling));
      const i = c.querySelector('[data-cnt]'); if (i) i.textContent = `${n}/${d.max}`;
    }
    const en = $('energy');
    if (en) {
      const e = sim.energy();
      $('en-val').textContent = `${num(e.supply)} / ${num(e.demand)}`;
      $('en-bar').style.width = clamp(e.supply / e.demand * 100, 0, 100) + '%';
      en.classList.toggle('low', e.supply < e.demand);
    }
  }

  // ------------------------------------------------------------ placement tools
  toggleTool(type) {
    this.audio.play('click');
    if (this.tool && this.tool.type === type) this.cancelTool(); else this.startTool(type, false);
  }
  startTool(type, drag) {
    if (this.modal) return;
    this.closeInfo(); this.hidePop();
    this.map.hideGhost(); this.map.hideLinkPreview();
    this.tool = { type, link: isLink(type), drag, a: null };
    document.body.classList.add('placing');
    this.showToolbar(); this.updateInvest();
  }
  cancelTool() {
    if (!this.tool) return;
    this.tool = null;
    document.body.classList.remove('placing');
    this.clearHover();
    this.toolbar.classList.add('hidden');
    this.updateInvest();
  }
  clearHover() { this.map.hideGhost(); this.map.hideLinkPreview(); this.tip.classList.add('hidden'); }
  showToolbar() {
    const tool = this.tool; if (!tool) return;
    const hint = tool.link ? t(tool.a ? 'link2' : 'link1') : t('placeHint');
    this.toolbar.innerHTML = `<b>${t('n_' + tool.type)}</b><span>${hint}</span><span>${t('cancelHint')}</span><button class="iconbtn" title="${esc(t('cancel'))}">${ic('x')}</button>`;
    this.toolbar.classList.remove('hidden');
  }
  // Esc / right click: step back once
  escape(fromMap) {
    if (this.modal) return;
    if (this.tool) { if (this.tool.link && this.tool.a) { this.tool.a = null; this.map.hideLinkPreview(); this.showToolbar(); } else this.cancelTool(); return; }
    if (this.popKind) return this.hidePop();
    if (this.sel) return this.closeInfo();
    if (!fromMap && this.tab) { this.tab = null; this.renderSide(); this.syncTabs(); }
  }
  hover(pt, e) {
    const tool = this.tool, map = this.map, sim = this.sim;
    if (!tool) { map.canvas.style.cursor = pt && !this.modal && map.pickBuilding(pt.x, pt.z) ? 'pointer' : ''; return; }
    map.canvas.style.cursor = '';
    if (!pt || this.modal) return this.clearHover();
    let lines = [];
    if (tool.link) {
      const p = sim.snap(pt.x, pt.z);
      if (!tool.a) { map.showLinkPreview(tool.type, p, null, true); lines.push(['', t('link1')]); }
      else {
        const chk = sim.linkCheck(tool.type, tool.a, p);
        map.showLinkPreview(tool.type, tool.a, p, chk.ok);
        lines.push(['', `${num(chk.len * UNIT_KM)} ${t('km')} · ${money(chk.cost)}`]);
        if (chk.reason) lines.push(['bad', t(chk.reason)]);
      }
    } else {
      const chk = sim.canPlace(tool.type, pt.x, pt.z);
      map.showGhost(tool.type, pt.x, pt.z, chk.ok ? (chk.warn.length ? 'warn' : 'ok') : 'bad');
      lines.push(['', money(DEFS[tool.type].cost)]);
      if (chk.reason) lines.push(['bad', t(chk.reason)]);
      for (const w of chk.warn) lines.push(['bad', t(w)]);
      for (const b of chk.bonus) lines.push(['good', t(b)]);
    }
    const tip = this.tip;
    tip.innerHTML = `<b>${t('n_' + tool.type)}</b>` + lines.map(([c, s]) => `<span class="l ${c}">${esc(s)}</span>`).join('');
    tip.classList.remove('hidden');
    const x = e ? e.clientX : window.innerWidth / 2, y = e ? e.clientY : window.innerHeight / 2;
    tip.style.left = Math.max(6, Math.min(x + 18, window.innerWidth - tip.offsetWidth - 8)) + 'px';
    tip.style.top = Math.max(6, Math.min(y + 20, window.innerHeight - tip.offsetHeight - 8)) + 'px';
  }
  mapClick(pt, e, dropped) {
    if (this.modal || !this.active) return;
    const tool = this.tool, sim = this.sim, map = this.map;
    this.hidePop();
    if (!tool) {
      const b = pt && map.pickBuilding(pt.x, pt.z);
      if (b) { this.showInfo(b); this.audio.play('click'); } else this.closeInfo();
      return;
    }
    if (!pt) { if (dropped) this.cancelTool(); return; }
    if (tool.link) {
      const p = sim.snap(pt.x, pt.z);
      if (!tool.a) { tool.a = { x: p.x, z: p.z }; this.audio.play('click'); this.showToolbar(); this.hover(pt, e); return; }
      const chk = sim.linkCheck(tool.type, tool.a, p);
      if (!chk.ok) { this.toast(t(chk.reason), 'bad'); this.audio.play('error'); return; }
      sim.buildLink(tool.type, tool.a, { x: p.x, z: p.z });
      tool.a = null; map.hideLinkPreview(); this.showToolbar(); this.updateHud();
      return;
    }
    const chk = sim.canPlace(tool.type, pt.x, pt.z);
    if (!chk.ok) { this.toast(t(chk.reason), 'bad'); this.audio.play('error'); if (dropped) this.cancelTool(); return; }
    sim.build(tool.type, pt.x, pt.z);
    this.cancelTool(); this.updateHud();
  }

  // ------------------------------------------------------------ building info card
  showInfo(b) { this.sel = b.id; this._sure = false; this.map.select(b); this.renderInfo(); }
  closeInfo() { if (!this.sel) return; this.sel = null; this.map.select(null); this.info.classList.add('hidden'); }
  renderInfo(refresh) {
    const sim = this.sim, b = sim.s.buildings.find(o => o.id === this.sel);
    if (!b) return this.closeInfo();
    const d = DEFS[b.type], net = sim.network();
    let rows = '';
    if (!b.done) rows += `<div class="kv"><span>${t('underConstruction')}</span><b>${pct(Math.floor(b.p * 100))}</b></div><div class="prog"><i style="width:${(b.p * 100).toFixed(1)}%"></i></div>`;
    else {
      const v = sim.incomeOf(b);
      rows += `<div class="kv"><span>${t('operating')} · ${t('monthlyIncome')}</span><b class="${v >= 0 ? 'good' : 'bad'}">${sm(v)}</b></div>`;
      if (['mine', 'park', 'farm', 'hub'].includes(b.type)) rows += `<div class="kv"><span>${t('network')}</span><b>${net.conn.get(b.id) ? (net.rail.get(b.id) ? t('netRail') : t('netRoad')) : `<span class="bad">${t('netNone')}</span>`}</b></div>`;
      if (d.mw) rows += `<div class="kv"><span>${t('supply')}</span><b>${num(b.legacy ? LEGACY_NUCLEAR.mw : d.mw)} MW</b></div>`;
    }
    const live = $('info-rows');
    if (refresh && live) { if (this._rows !== rows) { this._rows = rows; live.innerHTML = rows; } return; }   // keep the buttons in place
    this._rows = rows;
    this.info.innerHTML = `<div class="ih"><b>${t('n_' + b.type)}</b><button class="iconbtn x" data-act="close" title="${esc(t('close'))}">${ic('x')}</button></div>
      ${b.legacy ? `<p class="muted">${t('legacy')}</p>` : ''}<div id="info-rows">${rows}</div>
      ${b.legacy ? '' : `<div class="acts"><button class="btn ${this._sure ? 'danger' : 'ghost'}" data-act="demolish">${ic('trash')} ${t(this._sure ? 'demolishSure' : 'demolish')}</button></div>`}`;
    this.info.classList.remove('hidden');
  }

  // ------------------------------------------------------------ side panel
  renderSide() {
    const p = this.pSide;
    p.classList.toggle('open', !!this.tab && this.active);
    document.body.classList.toggle('side-open', !!this.tab && this.active);
    this.syncTabs();
    if (!this.tab) return;
    const title = { budget: 'tabBudget', tax: 'tabTax', options: 'tabOptions', help: 'tabHelp' }[this.tab];
    p.innerHTML = `<div class="phead"><h2>${t(title)}</h2><button class="iconbtn x" data-close="1" title="${esc(t('close'))}">${ic('x')}</button></div><div class="pbody" id="side-body"></div>`;
    const el = $('side-body');
    if (this.tab === 'budget') this.renderBudget(el);
    else if (this.tab === 'tax') this.renderTax(el);
    else if (this.tab === 'options') this.renderOptions(el);
    else this.renderHelp(el);
  }
  renderBudget(el) {
    const s = this.sim.s;
    el.innerHTML = `<p class="intro">${t('budgetIntro')}</p><div id="bud-unpaid"></div>` + BUDGET_KEYS.map(k => `
      <div class="row" data-item="${k}">
        <div class="top"><b>${t('b_' + k)}</b><span class="sub" id="bc-${k}"></span><span class="val" id="bv-${k}"></span></div>
        <input type="range" min="0" max="100" step="1" value="${s.budget[k]}" data-budget="${k}" aria-label="${esc(t('b_' + k))}">
        <div class="rh">${t('bh_' + k)}</div>
        ${k === 'edu' ? `<label class="check"><input type="checkbox" id="ngo" ${s.ngo ? 'checked' : ''}><span><b>${t('ngo')}</b><br><span class="rh">${t('ngoHint')}</span></span></label>` : ''}
        ${k === 'military' ? '<div id="bud-mil"></div>' : ''}
      </div>`).join('') + '<div class="box" id="bud-sum"></div><div class="box" id="bud-threat"></div>';
    this.updateBudget();
  }
  updateBudget() {
    const sim = this.sim, s = sim.s; if (!$('bud-sum')) return;
    for (const k of BUDGET_KEYS) {
      $('bv-' + k).textContent = pct(s.budget[k]);
      $('bc-' + k).textContent = money(BUDGET[k] * s.budget[k] / 100) + t('perMonth');
      const sl = this.pSide.querySelector(`[data-budget="${k}"]`);
      if (document.activeElement !== sl && +sl.value !== s.budget[k]) sl.value = s.budget[k];
      this._fill(sl);
    }
    const ngo = $('ngo'); if (ngo && ngo.checked !== s.ngo) ngo.checked = s.ngo;
    $('bud-unpaid').innerHTML = s.paid < 0.999 ? `<div class="box warn">${t('unpaid', { p: Math.round(s.paid * 100) })}</div>` : '';
    $('bud-mil').innerHTML = s.conscription ? `<div class="box ok">${t('conscriptionOn')}</div>` : '';
    const f = sim.forecast();
    $('bud-sum').innerHTML = `
      <div class="kv"><span>${t('facIncome')}</span><b class="good">${sm(f.income)}</b></div>
      <div class="kv"><span>${t('taxAvg')}</span><b class="good">${sm(f.taxQ / 3)}</b></div>
      <div class="kv"><span>${t('totalExp')}</span><b class="bad">${sm(-f.expense)}</b></div>
      <div class="kv total"><span>${t('monthlyBalance')}</span><b class="${f.net >= 0 ? 'good' : 'bad'}">${sm(f.net)}</b></div>`;
    const str = sim.strength(), thr = sim.threat(), th = $('bud-threat');
    th.textContent = t('threatInfo', { t: Math.round(thr), s: Math.round(str) });
    th.className = 'box' + (str < thr ? ' warn' : '');
  }
  _bracketName(i, n) { return n === 1 ? t('flatTax') : i === 4 ? t('wealth1') : i === 5 ? t('wealth2') : t('bracketN', { n: i + 1 }); }
  renderTax(el) {
    const s = this.sim.s, n = s.tax.n;
    let rows = '';
    for (let i = 0; i < n; i++) rows += `<div class="row"><div class="top"><b>${this._bracketName(i, n)}</b><span class="val" id="tv-${i}"></span></div>
      <input type="range" min="0" max="60" step="1" value="${s.tax.rates[i]}" data-rate="${i}" aria-label="${esc(this._bracketName(i, n))}"></div>`;
    el.innerHTML = `<p class="intro">${t('taxIntro')}</p>
      <b>${t('brackets')}</b>
      <div class="seg">${[1, 2, 3, 4, 5, 6].map(i => `<button data-n="${i}" class="${i === n ? 'on' : ''}">${i}</button>`).join('')}</div>
      ${rows}
      <div class="box" id="tax-sum"></div><div id="tax-notes"></div>
      <div class="row" data-item="gambling"><label class="check" id="gamb-l"><input type="checkbox" id="gamb"><span><b>${t('gambling')}</b><br><span class="rh" id="gamb-h"></span></span></label></div>`;
    this.updateTax();
  }
  updateTax() {
    const sim = this.sim, s = sim.s; if (!$('tax-sum')) return;
    for (let i = 0; i < s.tax.n; i++) {
      const v = $('tv-' + i); if (!v) continue;
      v.textContent = pct(s.tax.rates[i]);
      this._fill(this.pSide.querySelector(`[data-rate="${i}"]`));
    }
    const info = sim.taxInfo();
    $('tax-sum').innerHTML = `
      <div class="kv"><span>${t('effRate')}</span><b>${pct(info.r, 1)}</b></div>
      <div class="kv"><span>${t('expectedQ')}</span><b class="good">${sm(info.q)}</b></div>
      <div class="kv"><span>${t('evasion')}</span><b class="${info.evasion > 0.02 ? 'bad' : 'good'}">${pct(info.evasion * 100)}</b></div>
      <div class="kv"><span>${t('migration')}</span><b class="${info.popYear >= 0 ? 'good' : 'bad'}">${signed(info.popYear * 100, 1)}%</b></div>
      <div class="kv"><span>${t('taxApproval')}</span><b class="${info.approval >= 0 ? 'good' : 'bad'}">${signed(info.approval, 1)}</b></div>
      <div class="kv total"><span class="muted">${t('nextTax', { n: 3 - s.month % 3 })}</span></div>`;
    $('tax-notes').innerHTML = sim.haven() ? `<div class="box ok">${t('havenOn')}</div>` : info.r <= 0.001 ? `<div class="box warn">${t('zeroTaxWarn')}</div>` : '';
    const g = $('gamb'), locked = s.gambling ? sim.count('casino', false) > 0 : !sim.canGamble();
    g.checked = s.gambling; g.disabled = locked;
    $('gamb-l').classList.toggle('off', locked);
    $('gamb-h').textContent = s.gambling ? t('gamblingOn') + (locked ? ' ' + t('gamblingLocked') : '') : `${t('gamblingReq')} (${t('safety')}: ${pct(Math.round(s.safety))})`;
  }
  renderOptions(el) {
    const a = this.audio.set, lang = getLang();
    el.innerHTML = `
      <h3>${t('language')}</h3>
      <div class="langs">${LANGS.map(l => `<button data-lang="${l}" class="${l === lang ? 'on' : ''}">${LANG_NAMES[l]}</button>`).join('')}</div>
      <h3>${t('music')}</h3>
      <div class="optrow"><button class="iconbtn ${a.musicOn ? 'on' : ''}" id="mute-m" title="${esc(t('music'))}">${ic(a.musicOn ? 'music' : 'mute')}</button><input type="range" id="vol-m" min="0" max="100" value="${Math.round(a.music * 100)}" aria-label="${esc(t('music'))}"></div>
      <p><button class="btn ghost" id="next-track">${ic('next')} ${t('nextTrack')}</button></p>
      <h3>${t('sfx')}</h3>
      <div class="optrow"><button class="iconbtn ${a.sfxOn ? 'on' : ''}" id="mute-s" title="${esc(t('sfx'))}">${ic(a.sfxOn ? 'speaker' : 'mute')}</button><input type="range" id="vol-s" min="0" max="100" value="${Math.round(a.sfx * 100)}" aria-label="${esc(t('sfx'))}"></div>
      <h3>${t('newGame')}</h3>
      <p class="intro">${t('t_saved')}</p>
      <p><button class="btn danger" id="restart">${t('restart')}</button></p>`;
    this._fill($('vol-m')); this._fill($('vol-s'));
  }
  renderHelp(el) {
    const li = keys => '<ul>' + keys.map(k => `<li>${t(k)}</li>`).join('') + '</ul>';
    el.innerHTML = `<h3>${t('helpGoal')}</h3><p>${t('winGoal')}</p>
      <h3>${t('helpControls')}</h3>${li(['help1', 'help2', 'help3', 'help4', 'help5'])}
      <h3>${t('helpLose')}</h3>${li(['lose1', 'lose2', 'lose3', 'lose4'])}
      <h3>${t('helpTips')}</h3>${li(['tip1', 'tip2', 'tip3'])}`;
  }
  // open a panel and highlight the thing an event pointed at
  navigate(nav) {
    let target = null;
    if (nav.panel === 'invest') {
      this.investOpen = true; if (nav.cat) this.cat = nav.cat;
      this.renderInvest();
      target = nav.item ? this.pInvest.querySelectorAll(`.card[data-type="${nav.item}"]`) : this.pInvest.querySelectorAll('.card');
    } else {
      this.tab = nav.panel; this.renderSide();
      target = this.pSide.querySelectorAll(`[data-item="${nav.item}"]`);
    }
    this.syncTabs();
    for (const el of target || []) { el.classList.add('flash'); setTimeout(() => el.classList.remove('flash'), 2200); }
    if (target && target[0] && target[0].scrollIntoView) target[0].scrollIntoView({ block: 'nearest' });
  }

  // ------------------------------------------------------------ toasts
  toast(text, kind = 'info') {
    const el = document.createElement('div');
    el.className = 'toast ' + kind; el.textContent = text;
    this.toasts.appendChild(el);
    while (this.toasts.children.length > 4) this.toasts.firstChild.remove();
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 450); }, kind === 'bad' ? 7500 : 5200);
  }

  // ------------------------------------------------------------ event pop-up
  showEvent(id) {
    this.cancelTool(); this.closeInfo(); this.hidePop();
    this.modal = true; this._event = id;
    this.audio.play('alert');
    const opts = this.sim.eventOptions(id);
    this.evEl.innerHTML = `<div class="evcard" role="dialog" aria-modal="true"><img src="assets/img/${id}.jpg" alt="">
      <div class="et">${esc(t('ev_' + id))}</div>
      <div class="eb">${opts.map(o => `<button class="btn ${o.kind === 'refuse' ? 'ghost' : ''}" data-opt="${o.key}">${esc(t(o.key))}</button>`).join('')}</div></div>`;
    this.evEl.classList.remove('hidden');
  }

  // ------------------------------------------------------------ end of game
  showEnd(over) {
    this.cancelTool(); this.closeInfo(); this.hidePop();
    this.modal = true;
    const sim = this.sim, s = sim.s, win = over.result === 'win';
    this.evEl.classList.add('hidden');
    this.endEl.style.backgroundImage = `url(assets/img/${win ? 'win' : 'lose'}.jpg)`;
    this.endEl.innerHTML = `<div class="shade"></div><div class="dock sheet">
      <p class="msg">${esc(t(win ? 'win' : 'lose_' + over.reason))}</p>
      <div class="stats2"><span>${t('endDate')}: <b>${dateStr(sim.year, sim.monthOfYear)}</b></span><span>${t('approval')}: <b>${pct(Math.round(s.approval))}</b></span><span>${t('safety')}: <b>${pct(Math.round(s.safety))}</b></span><span>${t('treasury')}: <b>${money(s.treasury)}</b></span></div>
      <div class="acts"><button class="btn big" id="again">${t('newGame')}</button></div></div>`;
    this.endEl.classList.remove('hidden');
    this.audio.play(win ? 'win' : 'lose');
  }
}
