// Kilnframe's soundtrack: one short original theme per act, one per boss, and
// title, rehearsal and ending themes. Each is written out below as chords and
// a melody line, then played by a tiny synth band (bass, chords, lead, drums)
// scheduled a little ahead on the audio clock.

// Scale steps from the root for each mode.
const MODES = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
};

// A theme: tempo, key, mode, four chords (scale degrees, 0-based), and a
// melody of 32 eighth notes (scale degrees from the root, null is a rest,
// '-' holds the note before). Drums name a pattern below.
export const THEMES = {
  title: {
    bpm: 92, root: 57, mode: 'major', chords: [0, 5, 3, 4], lead: 'triangle', drums: 'soft',
    melody: [4, '-', 2, 4, 5, '-', 4, null, 2, '-', 0, 2, 1, '-', '-', null, 5, '-', 4, 5, 7, '-', 5, 4, 3, '-', 2, 1, 4, '-', '-', null],
  },
  rehearsal: {
    bpm: 96, root: 65, mode: 'major', chords: [0, 3, 0, 4], lead: 'sine', drums: 'soft',
    melody: [0, null, 2, null, 4, null, 2, null, 3, null, 5, null, 4, '-', '-', null, 0, null, 2, null, 4, null, 7, null, 6, '-', 5, 4, 2, '-', '-', null],
  },
  act1: {
    bpm: 100, root: 60, mode: 'major', chords: [0, 3, 5, 4], lead: 'triangle', drums: 'studio',
    melody: [7, 4, 5, 7, 9, '-', 7, null, 8, 7, 5, 3, 4, '-', null, 2, 5, 3, 4, 5, 7, '-', 4, 2, 3, 2, 1, 2, 4, '-', '-', null],
  },
  act2: {
    bpm: 84, root: 57, mode: 'dorian', chords: [0, 3, 6, 2], lead: 'square', drums: 'brush', swing: 0.22,
    melody: [4, '-', 3, 2, 0, null, 2, 3, 5, '-', 4, 3, 2, '-', '-', null, 6, '-', 5, 4, 2, null, 4, 5, 4, '-', 2, 0, 1, '-', '-', null],
  },
  act3: {
    bpm: 112, root: 62, mode: 'mixolydian', chords: [0, 6, 3, 0], lead: 'triangle', drums: 'drive',
    melody: [0, 2, 4, 2, 4, 6, 7, '-', 6, 4, 6, 7, 9, '-', 7, null, 7, 6, 4, 2, 3, 4, 6, '-', 4, 2, 1, 2, 0, '-', '-', null],
  },
  pugmill: {
    bpm: 132, root: 45, mode: 'minor', chords: [0, 0, 5, 4], lead: 'sawtooth', drums: 'chase',
    melody: [0, 0, 7, 0, 0, 6, 0, 5, 0, 0, 7, 0, 8, '-', 7, 6, 0, 0, 7, 0, 0, 6, 0, 5, 3, 4, 5, 6, 7, '-', '-', null],
  },
  director: {
    bpm: 120, root: 53, mode: 'major', chords: [0, 5, 1, 4], lead: 'square', drums: 'swing', swing: 0.33,
    melody: [4, null, 4, 5, 4, null, 2, null, 5, null, 5, 6, 5, null, 3, null, 6, null, 7, 6, 5, null, 4, null, 2, 3, 4, 2, 0, null, null, null],
  },
  kiln: {
    bpm: 104, root: 50, mode: 'phrygian', chords: [0, 1, 0, 6], lead: 'sawtooth', drums: 'toms',
    melody: [0, '-', 1, 0, 3, '-', 1, 0, 4, '-', 3, 1, 0, '-', '-', null, 0, '-', 1, 3, 4, 5, 4, 3, 1, '-', 0, 1, 0, '-', '-', null],
  },
  // Act IV, the glaze room: cool and glassy, E minor, a lilting six-feel
  act4: {
    bpm: 94, root: 64, mode: 'minor', chords: [0, 5, 2, 6], lead: 'sine', drums: 'brush', swing: 0.15,
    melody: [0, '-', 2, 4, 7, '-', 6, 4, 5, '-', 4, 2, 4, '-', '-', null, 2, '-', 4, 5, 7, '-', 9, 7, 6, 4, 5, 6, 4, '-', '-', null],
  },
  // Act V, opening night: B-flat major, a stately walk with a grin in it
  act5: {
    bpm: 108, root: 58, mode: 'major', chords: [0, 3, 1, 4], lead: 'triangle', drums: 'studio',
    melody: [0, 2, 4, 7, 9, '-', 7, 4, 8, '-', 7, 5, 4, '-', 2, null, 3, 4, 5, 7, 9, '-', 11, 9, 7, '-', 5, 4, 2, '-', 0, null],
  },
  // the slip-caster: mechanical, every fourth beat a thump, G minor
  caster: {
    bpm: 126, root: 55, mode: 'minor', chords: [0, 0, 3, 4], lead: 'square', drums: 'chase',
    melody: [0, null, 0, 3, 0, null, 0, 4, 0, null, 0, 5, 4, '-', 3, null, 0, null, 0, 3, 0, null, 0, 7, 6, '-', 5, 4, 3, '-', '-', null],
  },
  // the falling gallery: a nervous waltz-ish run in D, quickening as pots fall
  gallery: {
    bpm: 116, root: 62, mode: 'major', chords: [0, 4, 5, 3], lead: 'triangle', drums: 'drive',
    melody: [4, 3, 2, 4, 7, '-', 4, null, 5, 4, 3, 5, 8, '-', 5, null, 7, 6, 5, 7, 9, '-', 7, 4, 5, 4, 3, 2, 0, '-', '-', null],
  },
  ending: {
    bpm: 76, root: 60, mode: 'major', chords: [0, 4, 5, 3], lead: 'sine', drums: 'soft',
    melody: [4, '-', '-', 2, 4, '-', 7, '-', 6, '-', 5, 4, 4, '-', '-', null, 2, '-', 3, 4, 5, '-', 4, 2, 3, '-', 2, 1, 0, '-', '-', null],
  },
};

// one bar of eighths per pattern: k kick, s snare, h hat, t tom, b brush
const DRUMS = {
  soft: ['k', '', 'h', '', '', '', 'h', '', 'k', '', 'h', '', '', '', 'h', ''],
  studio: ['k', 'h', 'h', 'h', 's', 'h', 'h', 'h', 'k', 'h', 'k', 'h', 's', 'h', 'h', 'h'],
  brush: ['k', '', 'b', 'b', 's', '', 'b', '', 'k', '', 'b', 'b', 's', '', 'b', 'b'],
  drive: ['k', 'h', 'k', 'h', 's', 'h', 'k', 'h', 'k', 'h', 'k', 'h', 's', 'h', 's', 'h'],
  chase: ['k', 'h', 'h', 'k', 's', 'h', 'k', 'h', 'k', 'h', 'h', 'k', 's', 'h', 's', 's'],
  swing: ['k', '', 'h', 'h', 's', '', 'h', 'h', 'k', '', 'h', 'h', 's', '', 'h', 's'],
  toms: ['k', '', 't', 't', 'k', '', 't', 's', 'k', '', 't', 't', 'k', 't', 's', 's'],
};

const midi = (n) => 440 * 2 ** ((n - 69) / 12);

// The note number for scale degree `d` (which may run past the octave).
export function degree(theme, d) {
  const sc = MODES[theme.mode];
  const oct = Math.floor(d / 7);
  return theme.root + 12 * oct + sc[((d % 7) + 7) % 7];
}

export class Music {
  constructor(sound) {
    this.sound = sound;
    this.theme = null;
    this.next = 0; // audio time of the next eighth note
    this.step = 0;
    this.on = true;
    this.out = null;
    this.tension = 0;
  }

  bus() {
    const c = this.sound.ctx;
    if (!this.out && c) {
      this.out = c.createGain();
      this.out.gain.value = 0;
      this.out.connect(this.sound.master);
    }
    return this.out;
  }

  // called every frame with the theme that fits the screen
  update(id, tension = 0, duck = false) {
    const c = this.sound.ctx;
    if (!c || !this.bus()) return;
    this.tension = tension;
    const want = this.on ? id : null;
    const target = want ? (duck ? 0.12 : 0.32) : 0;
    if (want !== this.theme) {
      // fade the old piece out, start the new one on the next beat
      this.out.gain.cancelScheduledValues(c.currentTime);
      this.out.gain.setTargetAtTime(0, c.currentTime, 0.08);
      this.theme = want;
      this.step = 0;
      this.next = c.currentTime + 0.25;
      this.fadeIn = c.currentTime + 0.25;
    }
    if (this.fadeIn && c.currentTime >= this.fadeIn) {
      this.fadeIn = 0;
      this.out.gain.setTargetAtTime(target, c.currentTime, 0.15);
    } else if (!this.fadeIn && Math.abs(this.out.gain.value - target) > 0.01) {
      this.out.gain.setTargetAtTime(target, c.currentTime, 0.2);
    }
    if (!this.theme) return;
    const th = THEMES[this.theme];
    // bosses speed up a touch as they close in
    const bpm = th.bpm * (1 + 0.12 * tension);
    const eighth = 60 / bpm / 2;
    while (this.next < c.currentTime + 0.15) {
      const swing = th.swing && this.step % 2 ? th.swing * eighth : 0;
      this.play(th, this.step, this.next + swing, eighth);
      this.next += eighth;
      this.step++;
    }
  }

  play(th, step, t, eighth) {
    const s = this.sound;
    const bar = Math.floor(step / 8) % 4;
    const chord = th.chords[bar];
    const i = step % 32;
    // bass: the chord's root on the beat, its fifth on the and of three
    if (step % 4 === 0) this.note(midi(degree(th, chord) - 12), t, eighth * 1.8, 0.5, 'sine');
    if (step % 8 === 6) this.note(midi(degree(th, chord + 4) - 12), t, eighth * 0.9, 0.35, 'sine');
    // chords: a soft stab on beats two and four
    if (step % 4 === 2)
      for (const k of [0, 2, 4]) this.note(midi(degree(th, chord + k)), t, eighth * 1.2, 0.07, 'triangle');
    // melody
    const m = th.melody[i];
    if (typeof m === 'number') {
      let len = 1;
      while (th.melody[(i + len) % 32] === '-' && len < 8) len++;
      this.note(midi(degree(th, m) + 12), t, eighth * len * 0.92, 0.16, th.lead === 'sawtooth' ? 'square' : th.lead);
    }
    // drums
    const d = DRUMS[th.drums][step % 16];
    if (d === 'k') s._tone(t, 0.14, 120, 45, 0.3, 'sine', this.out);
    if (d === 's') s._noise(t, 0.12, 1800, 0.9, 0.18, 'bandpass', this.out);
    if (d === 'h') s._noise(t, 0.03, 8000, 1, 0.06, 'highpass', this.out);
    if (d === 'b') s._noise(t, 0.09, 3000, 0.5, 0.05, 'bandpass', this.out);
    if (d === 't') s._tone(t, 0.18, 160 - (step % 3) * 25, 90, 0.25, 'sine', this.out);
  }

  note(f, t, dur, gain, type) {
    const c = this.sound.ctx;
    const o = c.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.out);
    o.start(t);
    o.stop(t + dur + 0.05);
  }
}
