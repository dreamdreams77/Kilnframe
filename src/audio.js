// Tiny synthesized sound kit: a camera shutter, wet clay, sizzles and drips.
// No audio files; everything is built from oscillators and filtered noise.

import { Music } from './music.js';

export class Sound {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.master = null;
    this.music = new Music(this);
  }

  setMusic(on) {
    this.music.on = !!on;
  }

  // keep the soundtrack in step with the screen; called every frame
  score(theme, tension = 0, duck = false) {
    this.music.update(theme, tension, duck);
  }

  // Browsers only allow audio after a user gesture, so this runs on first input.
  wake() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.55; // effects and music have their own switches
    this.master.connect(this.ctx.destination);
    const len = this.ctx.sampleRate;
    this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }

  // the sound effects switch; the music has its own
  setMuted(m) {
    this.muted = m;
  }

  _noise(t, dur, freq, q, gain, type = 'bandpass', out = this.master) {
    const c = this.ctx;
    const src = c.createBufferSource();
    src.buffer = this.noise;
    const f = c.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = c.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f).connect(g).connect(out);
    src.start(t, Math.random() * 0.5, dur + 0.05);
    return f;
  }

  _tone(t, dur, f0, f1, gain, type = 'sine', out = this.master) {
    const c = this.ctx;
    const o = c.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  play(name, opt = {}) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    switch (name) {
      case 'shutter':
        // mechanical double click of a stop-motion camera
        this._noise(t, 0.03, 3200, 2, 0.35);
        this._noise(t + 0.05, 0.04, 1800, 3, 0.25);
        this._tone(t, 0.03, 900, 500, 0.05, 'square');
        break;
      case 'tick':
        this._tone(t, 0.04, 1400, 1400, 0.05, 'square');
        break;
      case 'squish':
        this._tone(t, 0.16, opt.up ? 140 : 260, opt.up ? 300 : 90, 0.22);
        this._noise(t, 0.12, 600, 1, 0.12, 'lowpass');
        break;
      case 'boing':
        this._tone(t, 0.3, 160, 620, 0.18, 'triangle');
        break;
      case 'land':
        this._tone(t, 0.12, 120, 60, 0.25);
        break;
      case 'sizzle':
        this._noise(t, 0.45, 5000, 0.7, 0.18, 'highpass');
        break;
      case 'flare':
        this._noise(t, 0.6, 400, 0.6, 0.35, 'lowpass');
        this._noise(t, 0.5, 4000, 0.8, 0.12, 'highpass');
        break;
      case 'drip':
        this._tone(t, 0.12, 1200, 500, 0.2);
        this._tone(t + 0.06, 0.1, 900, 1500, 0.1);
        break;
      case 'cut':
        this._noise(t, 0.08, 7000, 4, 0.3);
        this._tone(t, 0.18, 300, 80, 0.2, 'sawtooth');
        break;
      case 'thud':
        this._tone(t, 0.25, 90, 40, 0.45);
        this._noise(t, 0.15, 300, 1, 0.2, 'lowpass');
        break;
      case 'stamp':
        this._tone(t, 0.2, 110, 55, 0.4);
        this._tone(t + 0.06, 0.25, 660, 990, 0.12, 'triangle');
        break;
      case 'point':
        this._tone(t, 0.09, 700, 900, 0.08, 'triangle');
        break;
      case 'crack':
        this._noise(t, 0.05, 2500, 6, 0.4);
        this._noise(t + 0.04, 0.06, 1800, 6, 0.3);
        break;
      case 'clap':
        this._noise(t, 0.06, 2200, 1.5, 0.6);
        this._tone(t, 0.05, 220, 120, 0.2);
        break;
      case 'reel':
        [523, 659, 784].forEach((f, i) => this._tone(t + i * 0.09, 0.2, f, f, 0.1, 'triangle'));
        break;
      case 'fired':
        this._noise(t, 1.2, 300, 0.5, 0.4, 'lowpass');
        [392, 330, 262].forEach((f, i) => this._tone(t + 0.3 + i * 0.18, 0.35, f, f * 0.98, 0.12, 'triangle'));
        break;
      case 'glug':
        // wet clay slurping up slip
        this._tone(t, 0.14, 180, 90, 0.22);
        this._tone(t + 0.09, 0.14, 150, 70, 0.18);
        this._noise(t, 0.2, 500, 1.2, 0.12, 'lowpass');
        break;
      case 'swish':
        this._noise(t, 0.22, 1800, 0.8, 0.2);
        break;
      case 'whirr':
        this._tone(t, 0.35, 220, 330, 0.08, 'sawtooth');
        this._noise(t, 0.3, 900, 2, 0.08);
        break;
      case 'fling':
        this._noise(t, 0.18, 1200, 1, 0.25);
        this._tone(t + 0.12, 0.2, 100, 45, 0.35);
        break;
      case 'glaze':
        [1320, 1760].forEach((f, i) => this._tone(t + i * 0.05, 0.3, f, f, 0.08, 'sine'));
        break;
      case 'shatter':
        for (let i = 0; i < 4; i++) this._noise(t + i * 0.03, 0.08, 5000 + i * 700, 5, 0.25);
        this._tone(t, 0.25, 2400, 1800, 0.05, 'triangle');
        break;
      case 'bank':
        // the kiln door thunks, then a little chime for the pot
        this._tone(t, 0.25, 90, 50, 0.4);
        this._noise(t, 0.3, 300, 1, 0.2, 'lowpass');
        [659, 880, 1047].forEach((f, i) => this._tone(t + 0.15 + i * 0.08, 0.3, f, f, 0.1, 'triangle'));
        break;
      case 'job':
        [523, 659, 784, 1047].forEach((f, i) => this._tone(t + i * 0.07, 0.28, f, f, 0.11, 'triangle'));
        break;
      case 'quench':
        this._noise(t, 0.6, 6000, 0.6, 0.22, 'highpass');
        this._noise(t, 0.4, 2500, 3, 0.1);
        break;
      case 'squelch':
        this._tone(t, 0.2, 120, 70, 0.25);
        this._noise(t, 0.15, 400, 2, 0.15, 'lowpass');
        break;
      case 'crumble':
        for (let i = 0; i < 6; i++) this._noise(t + i * 0.05, 0.06, 900 + i * 200, 3, 0.25);
        break;
      // ---- third take
      case 'menu':
        this._tone(t, 0.05, 880, 990, 0.05, 'triangle');
        break;
      case 'page':
        this._noise(t, 0.12, 2400, 0.8, 0.12);
        break;
      case 'nope':
        this._tone(t, 0.09, 220, 200, 0.12, 'square');
        this._tone(t + 0.1, 0.12, 180, 160, 0.12, 'square');
        break;
      case 'coin':
        [988, 1319].forEach((f, i) => this._tone(t + i * 0.07, 0.22, f, f, 0.1, 'square'));
        break;
      case 'perk':
        this._tone(t, 0.2, 90, 50, 0.3);
        [523, 784, 1047, 1568].forEach((f, i) => this._tone(t + 0.05 + i * 0.06, 0.25, f, f, 0.08, 'triangle'));
        break;
      case 'burn':
        this._noise(t, 0.4, 3500, 0.7, 0.22, 'highpass');
        this._tone(t, 0.2, 400, 120, 0.15, 'sawtooth');
        break;
      case 'splat':
        // a beetle going squish under a clay boot
        this._tone(t, 0.18, 180, 60, 0.4);
        this._noise(t, 0.2, 700, 1.5, 0.25, 'lowpass');
        this._noise(t + 0.05, 0.3, 4000, 0.8, 0.1, 'highpass');
        break;
      case 'skitter':
        for (let i = 0; i < 5; i++) this._noise(t + i * 0.03, 0.02, 3000 + i * 300, 6, 0.12);
        break;
      case 'trim':
        this._noise(t, 0.16, 2600, 2, 0.22);
        this._tone(t, 0.14, 1200, 600, 0.06, 'sawtooth');
        break;
      case 'chomp':
        // the pugmill's auger catches up
        this._tone(t, 0.35, 70, 35, 0.5, 'sawtooth');
        this._noise(t, 0.4, 250, 1, 0.4, 'lowpass');
        for (let i = 0; i < 4; i++) this._noise(t + 0.05 + i * 0.06, 0.05, 1200, 4, 0.2);
        break;
      case 'escape':
        [392, 523, 659, 784, 1047].forEach((f, i) => this._tone(t + i * 0.08, 0.35, f, f, 0.11, 'triangle'));
        this._noise(t, 0.6, 200, 0.6, 0.2, 'lowpass');
        break;
      case 'grade':
        this._tone(t, 0.15, 120, 60, 0.35);
        this._noise(t, 0.08, 1500, 2, 0.2);
        break;
      case 'cue':
        // a clapperboard snap and a bright note: on cue
        this._noise(t, 0.04, 2600, 2, 0.3);
        this._tone(t + 0.03, 0.18, 1175, 1175, 0.09, 'triangle');
        break;
      case 'miss':
        this._tone(t, 0.25, 330, 220, 0.08, 'sawtooth');
        break;
      case 'boo':
        for (let i = 0; i < 3; i++) this._tone(t + i * 0.05, 0.5, 150 - i * 12, 110 - i * 10, 0.1, 'sawtooth');
        break;
      case 'applause':
        for (let i = 0; i < 18; i++) this._noise(t + i * 0.035 + Math.random() * 0.02, 0.03, 1800 + Math.random() * 2000, 3, 0.12);
        break;
      case 'flourish':
        [784, 988, 1175, 1568].forEach((f, i) => this._tone(t + i * 0.04, 0.2, f, f, 0.08, 'square'));
        break;
      case 'wrap':
        [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => this._tone(t + i * 0.12, 0.4, f, f, 0.12, 'triangle'));
        break;
    }
  }

  // Map one shot's events to sounds.
  shot(events) {
    this.play('shutter');
    for (const e of events) {
      switch (e.k) {
        case 'morph':
          this.play('squish', { up: e.to === 'ball' || e.to === 'coil' });
          break;
        case 'jump':
          this.play('boing');
          break;
        case 'land':
          this.play('land');
          break;
        case 'sizzle':
        case 'singe':
          this.play('sizzle');
          break;
        case 'flare':
          this.play('flare');
          break;
        case 'drink':
          this.play('drip');
          break;
        case 'cut':
          this.play('cut');
          break;
        case 'fall':
        case 'squash':
        case 'bonk':
          this.play('thud');
          break;
        case 'wrap':
        case 'thread':
          this.play('swish');
          this.play('point');
          break;
        case 'stretch':
        case 'slither':
        case 'whipMiss':
          this.play('swish');
          break;
        case 'superleap':
          this.play('boing');
          this.play('point');
          break;
        case 'whip':
          this.play('swish');
          this.play('point');
          break;
        case 'spin':
          this.play('swish');
          break;
        case 'nochange':
          this.play('nope');
          break;
        case 'stamp':
          this.play('stamp');
          break;
        case 'bridge':
        case 'under':
        case 'close':
        case 'scrap':
          this.play('point');
          break;
        case 'crack':
          this.play('crack');
          break;
        case 'reel':
          this.play('reel');
          break;
        case 'soak':
          this.play('glug');
          break;
        case 'skim':
          this.play('swish');
          break;
        case 'center':
          this.play('whirr');
          break;
        case 'flung':
          this.play('fling');
          break;
        case 'glaze':
          this.play('glaze');
          break;
        case 'shatter':
          this.play('shatter');
          break;
        case 'bank':
          this.play('bank');
          break;
        case 'commission':
          this.play('job');
          break;
        case 'quench':
          this.play('quench');
          break;
        case 'soggy':
        case 'toowet':
        case 'thin':
          this.play('squelch');
          break;
        case 'over':
          this.play(e.cause === 'fired' ? 'fired' : e.cause === 'wrapped' ? 'wrap' : 'crumble');
          break;
        case 'burn':
          this.play('burn');
          break;
        case 'squish':
          this.play('splat');
          break;
        case 'skitter':
          this.play('skitter');
          break;
        case 'hop':
        case 'vault':
        case 'duck':
          this.play('point');
          break;
        case 'trimmed':
          this.play('trim');
          this.play('cut');
          break;
        case 'bite':
          this.play('chomp');
          break;
        case 'escape':
          this.play('escape');
          break;
        case 'grade':
          this.play('grade');
          break;
        case 'cue':
          this.play('cue');
          break;
        case 'miss':
          this.play('miss');
          break;
        case 'booed':
          this.play('boo');
          break;
        case 'ovation':
          this.play('applause');
          break;
        case 'flourish':
          this.play('flourish');
          break;
        case 'tut':
          this.play('nope');
          break;
        case 'sponge':
          this.play('glug');
          this.play('drip');
          break;
        // ---- the glaze room, the gallery and their bosses
        case 'dip':
          if (e.pts >= 40) this.play('glug'); // a second coat; the first plays the glaze sound
          break;
        case 'float':
        case 'dodge':
          this.play('swish');
          break;
        case 'pose':
          if (e.fresh) this.play('cue');
          else this.play('point');
          break;
        case 'cast':
          this.play('stamp');
          this.play('point');
          break;
        case 'catch':
          this.play('land');
          this.play('cue');
          break;
        case 'sunk':
          this.play('glug');
          this.play('thud');
          break;
        case 'moulded':
          this.play('stamp');
          this.play('thud');
          break;
        case 'smashed':
          this.play('shatter');
          this.play('thud');
          break;
        case 'blast':
          this.play('burn');
          break;
        case 'firing':
        case 'castEnd':
        case 'showEnd':
          this.play(e.pts > 0 && (e.success || e.missed === 0 || e.smashed === 0) ? 'escape' : 'grade');
          break;
      }
    }
  }
}
