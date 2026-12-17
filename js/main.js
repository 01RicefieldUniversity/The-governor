// Entry point: language select -> intro -> welcome -> game loop.
import { GameMap } from './map3d.js';
import { Sim } from './sim.js';
import { UI } from './ui.js';
import { AudioMan } from './audio.js';
import { t, setLang, num, money, LANGS, LANG_NAMES } from './i18n.js';
import { DEFS, GATEWAY } from './data.js';

const $ = id => document.getElementById(id);
const store = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* ignore */ } } };
const INTRO_VIDEOS = ['assets/video/intro.mp4'];
const EVENT_IMAGES = ['adria', 'agro', 'casino', 'corruption', 'flat', 'ipari', 'mine', 'police', 'power', 'sol', 'win', 'lose'];

const audio = new AudioMan(), sim = new Sim();
let map = null, ui = null, started = false, last = 0, introDone = null;
const sLang = $('screen-lang'), sIntro = $('screen-intro'), sWelcome = $('screen-welcome');

// ------------------------------------------------------------ language screen
sLang.style.backgroundImage = 'url(assets/img/title.jpg)';
sLang.innerHTML = `<div class="shade"></div><div class="dock sheet">
  <h1>Nyelv · Language · Sprache · Langue · Язык</h1>
  <div class="loading" id="loading">Betöltés… / Loading…</div>
  <div class="lgrid hidden" id="lgrid">${LANGS.map(l => `<button class="btn ${l === 'hu' ? '' : 'ghost'}" data-lang="${l}">${LANG_NAMES[l]}</button>`).join('')}</div></div>`;
sLang.addEventListener('click', e => { const b = e.target.closest('[data-lang]'); if (b) chooseLang(b.dataset.lang); });

function applyLang(l) {
  setLang(l); store.set('governor.lang', l);
  document.title = t('title');
  if (map) map.setTexts(t);
  if (ui && ui.active) ui.renderAll();
}
function chooseLang(l) {
  audio.unlock(); audio.play('click');
  applyLang(l);
  sLang.classList.add('hidden');
  showIntro();
}

// ------------------------------------------------------------ intro (video if present, otherwise a short animated title)
async function findVideo() {
  for (const src of INTRO_VIDEOS) {
    try {
      const r = await fetch(src, { method: 'HEAD', cache: 'no-store' });
      if (r.ok && !(r.headers.get('content-type') || '').includes('text/html')) return src;
    } catch (e) { /* not there */ }
  }
  return null;
}
async function showIntro() {
  sIntro.innerHTML = ''; sIntro.classList.remove('hidden');
  let finished = false, timer = 0;
  introDone = () => {
    if (finished) return; finished = true; clearTimeout(timer); introDone = null;
    const v = sIntro.querySelector('video'); if (v) { v.pause(); v.removeAttribute('src'); v.load(); }
    sIntro.classList.add('hidden'); sIntro.innerHTML = '';
    showWelcome();
  };
  const skip = `<button class="btn ghost skip" id="skip">${t('skip')}</button>`;
  const fallback = () => {
    if (finished) return;
    audio.startMusic();
    sIntro.innerHTML = `<div class="kb" style="background-image:url(assets/img/title.jpg)"></div><div class="shade"></div>
      <div class="lines"><div>${t('intro1')}</div><div>${t('intro2')}</div><div>${t('intro3')}</div></div>${skip}`;
    timer = setTimeout(() => introDone && introDone(), 13200);
  };
  const src = await findVideo();
  if (finished) return;
  if (!src) return fallback();
  sIntro.innerHTML = `<video playsinline preload="auto"></video>${skip}`;
  const v = sIntro.querySelector('video');
  v.addEventListener('ended', () => introDone && introDone());
  v.addEventListener('error', fallback);
  v.src = src;
  const p = v.play();
  if (p && p.catch) p.catch(() => { v.muted = true; const q = v.play(); if (q && q.catch) q.catch(fallback); });
}
sIntro.addEventListener('click', e => { if (e.target.closest('#skip') && introDone) { audio.play('click'); introDone(); } });

// ------------------------------------------------------------ welcome screen
function showWelcome() {
  audio.startMusic();
  sWelcome.style.backgroundImage = 'url(assets/img/title.jpg)';
  sWelcome.innerHTML = `<div class="shade"></div><div class="dock sheet">
    <h1>${t('welcomeTitle')}</h1><p>${t('welcomeText')}</p>
    <div class="acts"><button class="btn big" id="start">${t('start')}</button>${Sim.hasSave() ? `<button class="btn ghost big" id="cont">${t('cont')}</button>` : ''}</div></div>`;
  sWelcome.classList.remove('hidden');
}
sWelcome.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  audio.unlock(); audio.startMusic(); audio.play('built');
  startGame(b.id === 'cont');
});

// ------------------------------------------------------------ game
function startGame(load) {
  if (!(load && sim.load())) { Sim.clearSave(); sim.newGame(); }
  if (sim.s.speed === 0) sim.s.speed = 1;
  map.reset();
  for (const b of sim.s.buildings) map.addBuilding(b, false);
  for (const l of sim.s.links) map.addLink(l);
  if (sim.s.flags.adria) map.revealAdria(sim.s.flags.adriaOpen);
  map.setTexts(t); map.resize(); map.fitAll();
  if (window.innerWidth > 1000) map.focus(-30, 6);      // leave room for the investments panel on the left
  ui.start();
  sWelcome.classList.add('hidden');
  started = true; last = performance.now();
  requestAnimationFrame(loop);
  setTimeout(() => ui.toast(t('dragHint'), 'info'), 1500);
}
function restart() {
  Sim.clearSave();
  try { sessionStorage.setItem('governor.quick', '1'); } catch (e) { /* ignore */ }
  location.reload();
}
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.25, Math.max(0, (now - last) / 1000)); last = now;      // capped: a hidden tab pauses the game
  const run = started && !ui.modal && !sim.s.over;
  const gdt = run ? dt * sim.s.speed : 0;
  if (gdt > 0) sim.tick(gdt);
  map.update(dt, gdt);
  ui.update(now);
}

function wire() {
  sim.on('toast', ({ key, kind, params }) => {
    const p = {};
    for (const k in params) p[k] = k === 'v' && typeof params[k] === 'number' ? money(params[k]) : params[k];
    ui.toast(t(key, p), kind);
    audio.play(key === 't_taxIn' ? 'tax' : kind === 'bad' ? 'bad' : kind === 'good' ? 'good' : 'click');
  });
  sim.on('building', b => { map.addBuilding(b); audio.play('place'); ui.toast(t('t_started', { name: t('n_' + b.type) })); });
  sim.on('built', b => { audio.play('built'); ui.toast(t('t_built', { name: t('n_' + b.type) }), 'good'); });
  sim.on('demolished', b => { map.removeBuilding(b.id); audio.play('demolish'); ui.toast(t('t_demolished', { name: t('n_' + b.type) })); });
  sim.on('link', l => { map.addLink(l); audio.play('road'); });
  sim.on('linkBuilt', l => { audio.play('built'); ui.toast(t('t_built', { name: t('n_' + l.kind) }), 'good'); });
  sim.on('income', list => {
    for (const [b, v] of list) map.floatText(b.x, b.z, (v > 0 ? '+' : '−') + num(Math.abs(v), Math.abs(v) < 10 ? 1 : 0), v < 0 ? 'minus' : '');
    if (list.length) audio.play('coin');
  });
  sim.on('event', id => ui.showEvent(id));
  sim.on('end', over => ui.showEnd(over));
  sim.on('adria', () => { map.revealAdria(false); map.focus(GATEWAY.x + 8, GATEWAY.z + 6, 170); });
  sim.on('adriaOpen', () => map.revealAdria(true));

  window.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (!started) { if (introDone && (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); introDone(); } return; }
    switch (e.key.toLowerCase()) {
      case 'q': map.rotate(-1); break;
      case 'e': map.rotate(1); break;
      case ' ': e.preventDefault(); if (!ui.modal) { ui.togglePause(); audio.play('click'); } break;
      case 'escape': ui.escape(false); break;
      case '1': if (!ui.modal) ui.setSpeed(1); break;
      case '2': case '4': if (!ui.modal) ui.setSpeed(4); break;
      case '+': case '=': map.zoom(0.8); break;
      case '-': map.zoom(1.25); break;
    }
  });
  // browsers only start audio after a gesture
  window.addEventListener('pointerdown', () => audio.unlock(), { passive: true });
}

// ------------------------------------------------------------ boot
function boot() {
  try {
    map = new GameMap($('gl'), $('labels'));
  } catch (err) {
    console.error(err);
    $('loading').textContent = 'A játékhoz WebGL szükséges. / This game needs WebGL. (' + (err && err.message || err) + ')';
    return;
  }
  const thumbs = map.makeThumbnails(Object.keys(DEFS), 156, 124);
  ui = new UI({ sim, map, audio, thumbs, onLang: applyLang, onRestart: restart });
  wire();
  for (const n of EVENT_IMAGES) { const im = new Image(); im.src = `assets/img/${n}.jpg`; }
  let quick = false;
  try { quick = sessionStorage.getItem('governor.quick') === '1'; sessionStorage.removeItem('governor.quick'); } catch (e) { /* ignore */ }
  const saved = store.get('governor.lang');
  if (quick && LANGS.includes(saved)) { applyLang(saved); sLang.classList.add('hidden'); showWelcome(); return; }
  $('loading').classList.add('hidden'); $('lgrid').classList.remove('hidden');
}
requestAnimationFrame(() => setTimeout(boot, 40));

// test hook (harmless in production)
window.__gov = { sim, audio, get map() { return map; }, get ui() { return ui; } };
