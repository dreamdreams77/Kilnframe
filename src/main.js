// Wires the rules, the renderer and the sound to the page: input, the shutter
// clock, and the title / play / cut screens.

import { newRun, shoot, shutterTime, reelOf } from './rules.js';
import { View, W, H } from './render.js';
import { Sound } from './audio.js';

const canvas = document.getElementById('game');
const params = new URLSearchParams(location.search);
const seedParam = params.has('seed') ? Number(params.get('seed')) >>> 0 : null;

function fitCanvas() {
  const dpr = Math.min(globalThis.devicePixelRatio || 1, 2);
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
}
fitCanvas();

const view = new View(canvas);
const sound = new Sound();
const store = {
  get(k, d) {
    try {
      const v = localStorage.getItem('kilnframe.' + k);
      return v === null ? d : JSON.parse(v);
    } catch {
      return d;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem('kilnframe.' + k, JSON.stringify(v));
    } catch {
      /* private mode: keep going without saving */
    }
  },
};

const touch = matchMedia('(pointer: coarse)').matches;
const game = {
  mode: 'title',
  run: newRun(seedParam ?? undefined),
  wait: 0,
  waiting: true, // shutter holds open until the first shape of a take
  best: store.get('best', 0),
  kiln: store.get('kiln', 0), // pots fired across every take
  take: store.get('take', 1),
  newBest: false,
  clapT: -10,
  startAt: 0,
  ticked: 0,
  muted: store.get('muted', false),
};
sound.setMuted(game.muted);
const muteBtn = document.getElementById('mute');
const syncMute = () => {
  muteBtn.textContent = game.muted ? 'sound off' : 'sound on';
  muteBtn.setAttribute('aria-pressed', String(game.muted));
};
syncMute();

const now = () => performance.now() / 1000;

function startTake() {
  game.run = newRun(seedParam ?? undefined);
  game.mode = 'play';
  game.wait = 0;
  game.waiting = true;
  game.newBest = false;
  view.reset(now());
}

function takeShot(choice) {
  const s = game.run;
  const T = shutterTime(reelOf(s.step));
  const quick = choice ? 1 - game.wait / T : 0;
  const ev = shoot(s, choice, quick);
  view.onShot(s, ev, now());
  sound.shot(ev);
  game.wait = 0;
  game.ticked = 0;
  if (ev.some((e) => e.k === 'bank')) {
    game.kiln += 1;
    store.set('kiln', game.kiln);
  }
  if (!s.alive) {
    game.mode = 'over';
    game.overAt = now();
    if (s.score > game.best) {
      game.best = s.score;
      game.newBest = true;
      store.set('best', game.best);
    }
  }
}

function input(choice) {
  sound.wake();
  const t = now();
  if (game.mode === 'title') {
    game.clapT = t;
    sound.play('clap');
    game.mode = 'clapping';
    setTimeout(() => startTake(), 380);
    return;
  }
  if (game.mode === 'clapping') return;
  if (game.mode === 'over') {
    if (t - game.overAt < 1.3) return;
    game.take += 1;
    store.set('take', game.take);
    sound.play('clap');
    startTake();
    return;
  }
  if (game.mode === 'paused') {
    game.mode = 'play';
    game.waiting = true;
    return;
  }
  game.waiting = false;
  takeShot(choice);
  flashButton(choice);
}

// ------------------------------------------------------------------ keys

const KEYS = {
  ArrowDown: 'flat',
  KeyS: 'flat',
  KeyJ: 'flat',
  Digit2: 'flat',
  ArrowUp: 'spring',
  KeyW: 'spring',
  KeyK: 'spring',
  Space: 'spring',
  Digit3: 'spring',
  ArrowRight: 'ball',
  KeyD: 'ball',
  KeyL: 'ball',
  Enter: 'ball',
  Digit1: 'ball',
};
addEventListener('keydown', (e) => {
  if (e.code === 'KeyM') {
    toggleMute();
    return;
  }
  if (e.code === 'KeyP' || e.code === 'Escape') {
    if (game.mode === 'play') game.mode = 'paused';
    return;
  }
  const f = KEYS[e.code];
  if (!f) return;
  e.preventDefault();
  if (e.repeat) return;
  input(f);
});

// ------------------------------------------------------------------ touch

const buttons = {};
for (const b of document.querySelectorAll('[data-form]')) {
  buttons[b.dataset.form] = b;
  b.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    input(b.dataset.form);
  });
}
function flashButton(f) {
  const b = buttons[f];
  if (!b) return;
  b.classList.add('hit');
  setTimeout(() => b.classList.remove('hit'), 120);
}

// swipe on the picture: up = spring, down = flat, tap = ball
let swipe = null;
canvas.addEventListener('pointerdown', (e) => {
  swipe = { x: e.clientX, y: e.clientY };
});
canvas.addEventListener('pointerup', (e) => {
  if (!swipe) return;
  const dy = e.clientY - swipe.y;
  const dx = e.clientX - swipe.x;
  swipe = null;
  if (Math.abs(dy) > 30 && Math.abs(dy) > Math.abs(dx)) input(dy < 0 ? 'spring' : 'flat');
  else input('ball');
});

function toggleMute() {
  game.muted = !game.muted;
  sound.setMuted(game.muted);
  store.set('muted', game.muted);
  syncMute();
}
muteBtn.addEventListener('click', () => {
  sound.wake();
  toggleMute();
  muteBtn.blur(); // so Space goes back to the game
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden && game.mode === 'play') game.mode = 'paused';
});

// ------------------------------------------------------------------ loop

let last = now();
function frame() {
  const t = now();
  const dt = Math.min(0.1, t - last);
  last = t;
  const s = game.run;
  let frac = 0;
  if (game.mode === 'play' && !game.waiting) {
    const T = shutterTime(reelOf(s.step));
    game.wait += dt;
    frac = game.wait / T;
    // the camera ticks as the shutter is about to fire on its own
    const marks = [0.55, 0.75, 0.9];
    while (game.ticked < marks.length && frac >= marks[game.ticked]) {
      sound.play('tick');
      game.ticked++;
    }
    if (game.wait >= T) takeShot(null);
  }
  const mode = game.mode === 'clapping' ? 'title' : game.mode;
  view.draw(s, t, {
    mode,
    shutter: frac,
    waiting: game.waiting,
    best: game.best,
    take: game.take,
    kiln: game.kiln,
    newBest: game.newBest,
    clapT: game.clapT,
    touch,
    hints: touch ? 'swipe up to leap, down to flatten, tap to roll' : '→ ball   ↓ flat   ↑ / space spring   ·   M mute   P pause',
  });
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// handy when poking at the game from the console
globalThis.kilnframe = { game, view };
