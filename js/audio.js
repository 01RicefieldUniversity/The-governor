// Background music (shuffled playlist) and synthesised sound effects.
const TRACKS = ['novekedes_utvonala_2.mp3', 'warm_horizons.mp3', 'warm_horizons_2.mp3', 'rural_slowdown.mp3', 'rural_slowdown_2.mp3'];
const KEY = 'governor.audio.v1';

export class AudioMan {
  constructor() {
    this.set = { music: 0.45, sfx: 0.6, musicOn: true, sfxOn: true };
    try { Object.assign(this.set, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { /* defaults */ }
    this.el = new Audio(); this.el.preload = 'auto';
    this.el.addEventListener('ended', () => this.next());
    this.el.addEventListener('error', () => { if (this.started) setTimeout(() => this.next(), 1500); });
    this.cur = -1; this.started = false; this.ducked = false; this.ctx = null; this.lastTick = 0;
    this._applyMusic();
  }
  _save() { try { localStorage.setItem(KEY, JSON.stringify(this.set)); } catch (e) { /* ignore */ } }
  _applyMusic() { this.el.volume = this.set.musicOn && !this.ducked ? this.set.music : 0; }

  // must be called from a user gesture
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) { this.ctx = new AC(); this.out = this.ctx.createGain(); this.out.connect(this.ctx.destination); }
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
    if (this.blocked) this._play();      // autoplay was refused earlier: retry inside the gesture
  }
  startMusic() { if (this.started) return; this.started = true; this.next(); }
  next() {
    let i; do { i = Math.floor(Math.random() * TRACKS.length); } while (i === this.cur && TRACKS.length > 1);
    this.cur = i; this.el.src = 'assets/music/' + TRACKS[i];
    this._applyMusic();
    this._play();
  }
  _play() { this.blocked = false; const p = this.el.play(); if (p && p.catch) p.catch(() => { this.blocked = true; }); }
  duck(on) { this.ducked = on; this._applyMusic(); }
  setMusic(v) { this.set.music = v; this._applyMusic(); this._save(); }
  setSfx(v) { this.set.sfx = v; this._save(); }
  setMusicOn(on) { this.set.musicOn = on; this._applyMusic(); this._save(); if (on && this.started && this.el.paused) this.next(); }
  setSfxOn(on) { this.set.sfxOn = on; this._save(); }

  _tone(f, dur, type = 'triangle', vol = 0.3, at = 0, slide = 0) {
    const c = this.ctx, t = c.currentTime + at, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, slide), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.out); o.start(t); o.stop(t + dur + 0.03);
  }
  _noise(dur, vol = 0.2, freq = 900, at = 0) {
    const c = this.ctx, t = c.currentTime + at, n = Math.floor(c.sampleRate * dur), buf = c.createBuffer(1, n, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = buf; f.type = 'lowpass'; f.frequency.value = freq; g.gain.value = vol;
    s.connect(f); f.connect(g); g.connect(this.out); s.start(t);
  }
  play(name) {
    if (!this.ctx || !this.set.sfxOn || this.set.sfx <= 0) return;
    if (this.ctx.state === 'suspended') return;
    this.out.gain.value = this.set.sfx;
    const T = (...a) => this._tone(...a), N = (...a) => this._noise(...a);
    switch (name) {
      case 'click': T(640, 0.05, 'triangle', 0.22); break;
      case 'tab': T(520, 0.06, 'triangle', 0.2); T(780, 0.08, 'triangle', 0.2, 0.05); break;
      case 'tick': { const n = performance.now(); if (n - this.lastTick < 45) return; this.lastTick = n; T(880, 0.025, 'sine', 0.08); break; }
      case 'place': T(150, 0.2, 'sine', 0.5, 0, 70); N(0.14, 0.25, 900); break;
      case 'road': N(0.25, 0.25, 1400); T(220, 0.12, 'triangle', 0.18, 0.02, 330); break;
      case 'built': [523, 659, 784, 1047].forEach((f, i) => T(f, 0.14, 'triangle', 0.26, i * 0.085)); break;
      case 'coin': T(1319, 0.07, 'square', 0.09); T(1760, 0.16, 'square', 0.09, 0.07); break;
      case 'tax': [784, 988, 1175, 1568].forEach((f, i) => T(f, 0.1, 'square', 0.08, i * 0.06)); break;
      case 'alert': T(440, 0.2, 'sawtooth', 0.14); T(349, 0.3, 'sawtooth', 0.14, 0.2); break;
      case 'error': T(170, 0.16, 'square', 0.16); break;
      case 'good': T(784, 0.1, 'triangle', 0.24); T(988, 0.18, 'triangle', 0.24, 0.1); break;
      case 'bad': T(300, 0.32, 'sawtooth', 0.16, 0, 150); break;
      case 'demolish': N(0.35, 0.35, 500); T(110, 0.3, 'sine', 0.4, 0, 50); break;
      case 'win': [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => T(f, i === 6 ? 0.7 : 0.16, 'triangle', 0.3, i * 0.15)); break;
      case 'lose': [392, 330, 262, 196].forEach((f, i) => T(f, i === 3 ? 0.9 : 0.3, 'sawtooth', 0.18, i * 0.3)); break;
    }
  }
}
