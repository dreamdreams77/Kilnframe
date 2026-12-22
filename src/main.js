// Wires the game to the page: keys, buttons, swipes and taps, and the frame loop.

import { Game } from './game.js';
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

const now = () => performance.now() / 1000;
const touch = matchMedia('(pointer: coarse)').matches;
const view = new View(canvas);
const sound = new Sound();
// the player's own calendar day, for the daily take
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const game = new Game({ store, view, sound, seed: seedParam, clock: now, today });

const muteBtn = document.getElementById('mute');
const pauseBtn = document.getElementById('pause');
const syncMute = () => {
  muteBtn.textContent = game.muted ? 'sound off' : 'sound on';
  muteBtn.setAttribute('aria-pressed', String(game.muted));
};
game.onMute = syncMute;
syncMute();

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
// on the slates the keys move the way you'd expect: up/down (left/right for
// the tool cards), and Enter, Space or → to pick
const MENU_KEYS = { Enter: 'ball', Space: 'ball', ArrowLeft: 'spring' };
const DRAFT_KEYS = { ArrowLeft: 'spring', ArrowRight: 'flat', Enter: 'ball', Space: 'ball', ArrowUp: 'spring', ArrowDown: 'flat' };
const EDITOR_KEYS = { ArrowLeft: 'flat', ArrowRight: 'spring', KeyA: 'flat', KeyD: 'spring', Enter: 'ball', Space: 'ball' };
addEventListener('keydown', (e) => {
  // typing a bench code: leave the keys alone
  if (document.activeElement && document.activeElement.tagName === 'INPUT') {
    if (e.code === 'Escape') game.back();
    if (e.code === 'Enter' && game.codeBox?.mode === 'load') loadTyped();
    return;
  }
  if (e.code === 'KeyM') {
    game.toggleMute();
    return;
  }
  if (e.code === 'KeyP' || e.code === 'Escape' || e.code === 'Backspace') {
    e.preventDefault();
    game.back();
    return;
  }
  const f =
    game.mode === 'play'
      ? KEYS[e.code]
      : game.mode === 'editor'
        ? EDITOR_KEYS[e.code]
        : (game.mode === 'draft' ? DRAFT_KEYS : MENU_KEYS)[e.code] || KEYS[e.code];
  if (!f) return;
  e.preventDefault();
  if (e.repeat) return;
  game.press(f);
  if (game.mode === 'play') flashButton(f);
});

// ------------------------------------------------------------------ touch

const buttons = {};
for (const b of document.querySelectorAll('[data-form]')) {
  buttons[b.dataset.form] = b;
  b.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    game.press(b.dataset.form);
    flashButton(b.dataset.form);
  });
}
function flashButton(f) {
  const b = buttons[f];
  if (!b) return;
  b.classList.add('hit');
  setTimeout(() => b.classList.remove('hit'), 120);
}
let labelled = '';
function syncButtons() {
  const key = game.mode;
  if (key === labelled) return;
  labelled = key;
  const L = game.buttons();
  for (const [f, b] of Object.entries(buttons)) {
    b.firstChild.textContent = L[f][0];
    b.querySelector('small').textContent = touch ? '' : L[f][1];
  }
  document.body.dataset.mode = game.mode;
}

pauseBtn.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  sound.wake();
  game.back();
});

// the picture: in a take, swipe up = spring, down = flat, tap = ball;
// on the slates, a tap picks whatever it lands on
let swipe = null;
const toCanvas = (e) => {
  const r = canvas.getBoundingClientRect();
  return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H };
};
canvas.addEventListener('pointerdown', (e) => {
  swipe = { x: e.clientX, y: e.clientY };
});
canvas.addEventListener('pointerup', (e) => {
  if (!swipe) return;
  const dy = e.clientY - swipe.y;
  const dx = e.clientX - swipe.x;
  swipe = null;
  sound.wake();
  if (game.mode === 'play') {
    if (Math.abs(dy) > 30 && Math.abs(dy) > Math.abs(dx)) game.press(dy < 0 ? 'spring' : 'flat');
    else game.press('ball');
    return;
  }
  if (game.mode === 'notebook' || game.mode === 'ending') {
    game.press('ball');
    return;
  }
  if (game.mode === 'help') {
    game.press(dx > 40 ? 'spring' : 'flat');
    return;
  }
  const p = toCanvas(e);
  const hit = view.hitAt(p.x, p.y);
  if (hit) game.choose(hit);
});

// the bench code box: shows a code to copy, or takes one to load
const box = document.getElementById('codebox');
const codeIn = document.getElementById('code');
const codeMsg = document.getElementById('codemsg');
const codeGo = document.getElementById('codego');
let boxShown = null;
function syncCodeBox() {
  const cb = game.mode === 'editor' ? game.codeBox : null;
  if (cb === boxShown) return;
  boxShown = cb;
  box.hidden = !cb;
  if (!cb) {
    codeIn.blur();
    return;
  }
  if (cb.mode === 'share') {
    codeMsg.textContent = 'Your bench as a code. Copy it and send it to a friend.';
    codeIn.value = cb.code;
    codeIn.readOnly = true;
    codeGo.textContent = 'Copy';
  } else {
    codeMsg.textContent = 'Paste a bench code (it starts KF1-).';
    codeIn.value = '';
    codeIn.readOnly = false;
    codeGo.textContent = 'Load';
    codeIn.focus();
  }
}
function loadTyped() {
  if (!game.loadCode(codeIn.value)) codeMsg.textContent = "That isn't a bench code. It should start KF1-.";
}
codeGo.addEventListener('click', () => {
  if (game.codeBox?.mode === 'load') return loadTyped();
  codeIn.select();
  const done = () => (codeMsg.textContent = 'Copied.');
  const fail = () => (codeMsg.textContent = 'Select the code above and copy it.');
  try {
    navigator.clipboard.writeText(codeIn.value).then(done, fail);
  } catch {
    fail();
  }
});
document.getElementById('codeclose').addEventListener('click', () => game.closeCode());

muteBtn.addEventListener('click', () => {
  sound.wake();
  game.toggleMute();
  muteBtn.blur(); // so Space goes back to the game
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden && game.mode === 'play') game.back();
});

// ------------------------------------------------------------------ loop

let last = now();
function frame() {
  const t = now();
  const dt = Math.min(0.1, t - last);
  last = t;
  game.tick(dt);
  syncButtons();
  syncCodeBox();
  view.draw(game.run, t, game.ui(touch));
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// handy when poking at the game from the console
globalThis.kilnframe = { game, view };
