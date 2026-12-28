// Wires the game to the page: keys, buttons, swipes and taps, and the frame loop.

import { Game } from './game.js';
import { View, W, H } from './render.js';
import { Sound } from './audio.js';
import { Flipbook } from './flipbook.js';
import { lateIn } from './rules.js';

const canvas = document.getElementById('game');
const params = new URLSearchParams(location.search);
const seedParam = params.has('seed') ? Number(params.get('seed')) >>> 0 : null;

// Size the picture's pixels to the screen it's shown on: a small phone gets
// fewer pixels to fill every frame, a big screen gets sharp ones. Phones with
// few cores are capped lower, so the game stays smooth on them.
// `sharpCap` drops further if the phone can't keep up (see the frame loop).
let sharpCap = (navigator.hardwareConcurrency || 8) <= 4 ? 1.5 : 2;
function fitCanvas() {
  const dpr = globalThis.devicePixelRatio || 1;
  const shown = canvas.getBoundingClientRect?.().width || W;
  const cap = sharpCap;
  const scale = Math.max(1, Math.min(cap, (shown * dpr) / W));
  const w = Math.round(W * scale);
  if (canvas.width === w) return;
  canvas.width = w;
  canvas.height = Math.round(H * scale);
}
fitCanvas();
// A phone's address bar sliding in and out resizes the page, and a new canvas
// size means every kept picture is drawn again: in a take that waits for a still
// moment, while the picture is simply scaled to fit
let fitDue = false;
addEventListener('resize', () =>
  setTimeout(() => {
    if (globalThis.kilnframe?.game?.mode === 'play') fitDue = true;
    else fitCanvas();
  }, 60),
);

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
const flip = new Flipbook();
const calm = !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const game = new Game({ store, view, sound, seed: seedParam, clock: now, today, intro: !params.has('nointro'), leader: !params.has('noleader'), flip, calm });

const muteBtn = document.getElementById('mute');
const pauseBtn = document.getElementById('pause');
// the little button under the picture (and M) turns all sound off or on;
// the options keep effects and music apart
const silent = () => game.muted && !game.save.music;
const syncMute = () => {
  muteBtn.textContent = silent() ? 'sound off' : 'sound on';
  muteBtn.setAttribute('aria-pressed', String(silent()));
};
function toggleAll() {
  const on = silent();
  if (game.muted === on) game.toggleMute();
  if (game.save.music !== on) game.toggleMusic();
  syncMute();
}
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
  ArrowLeft: 'coil',
  KeyA: 'coil',
  KeyH: 'coil',
  KeyC: 'coil',
  Digit4: 'coil',
};
// on the slates the keys move the way you'd expect: up/down (left/right for
// the tool cards), and Enter, Space or → to pick
const MENU_KEYS = { Enter: 'ball', Space: 'ball', ArrowLeft: 'spring', KeyA: 'spring', KeyC: 'coil', KeyO: 'coil' };
const DRAFT_KEYS = { ArrowLeft: 'spring', ArrowRight: 'flat', Enter: 'ball', Space: 'ball', ArrowUp: 'spring', ArrowDown: 'flat' };
// a side quest under way: left and right for the wheel and the cat, the play keys
// for the glazes, and H or Enter for a hint in the hidden-things game
const SIDE_LR = { ArrowLeft: 'coil', KeyA: 'coil', ArrowRight: 'flat', KeyD: 'flat' };
const SIDE_FIND = { KeyH: 'ball', Enter: 'ball', Space: 'ball' };
const sideKey = (code) => {
  const k = game.side?.kind;
  return k === 'glaze' ? KEYS[code] : k === 'find' ? SIDE_FIND[code] : SIDE_LR[code];
};
const EDITOR_KEYS = { ArrowLeft: 'flat', ArrowRight: 'spring', KeyA: 'flat', KeyD: 'spring', Enter: 'ball', Space: 'ball' };
addEventListener('keydown', (e) => {
  // typing a bench code: leave the keys alone
  if (document.activeElement && document.activeElement.tagName === 'INPUT') {
    if (e.code === 'Escape') game.back();
    if (e.code === 'Enter' && game.codeBox?.mode === 'load') loadTyped();
    return;
  }
  if (e.code === 'KeyM') {
    toggleAll();
    return;
  }
  // behind the scenes: B hands the take to the autopilot and back
  if (e.code === 'KeyB' && game.save.studio && game.mode === 'play') {
    game.toggleAutopilot();
    return;
  }
  // Z (or Q) winds the film back one frame
  if ((e.code === 'KeyZ' || e.code === 'KeyQ') && game.mode === 'play') {
    e.preventDefault();
    if (!e.repeat) game.stepBack();
    return;
  }
  if (e.code === 'KeyP' || e.code === 'Escape' || e.code === 'Backspace') {
    e.preventDefault();
    game.back();
    return;
  }
  const f =
    game.mode === 'side' && game.side && !game.side.done
      ? sideKey(e.code)
      : game.mode === 'play'
      ? KEYS[e.code]
      : game.mode === 'editor'
        ? EDITOR_KEYS[e.code]
        : (game.mode === 'draft' ? DRAFT_KEYS : MENU_KEYS)[e.code] || KEYS[e.code];
  if (!f) return;
  e.preventDefault();
  if (e.repeat) return;
  if (game.mode === 'play') {
    game.pressDown(f, 'key' + e.code);
    flashButton(f);
  } else game.press(f);
});
addEventListener('keyup', (e) => game.pressUp('key' + e.code));

// ------------------------------------------------------------------ touch

const buttons = {};
for (const b of document.querySelectorAll('[data-form]')) {
  buttons[b.dataset.form] = b;
  b.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    b.setPointerCapture?.(e.pointerId);
    if (game.mode === 'play') game.pressDown(b.dataset.form, 'btn' + e.pointerId);
    else game.press(b.dataset.form);
    flashButton(b.dataset.form);
  });
  const up = (e) => game.pressUp('btn' + e.pointerId);
  b.addEventListener('pointerup', up);
  b.addEventListener('pointercancel', up);
}
function flashButton(f) {
  const b = buttons[f];
  if (!b) return;
  b.classList.add('hit');
  setTimeout(() => b.classList.remove('hit'), 120);
}
let labelled = '';
function syncButtons() {
  const key = game.mode + (game.mode === 'flipbook' ? String(game.flipPlay) + game.canPlayOn() : '');
  if (key === labelled) return;
  labelled = key;
  const L = game.buttons();
  const shaping = game.mode === 'play' || game.mode === 'clapping';
  for (const [f, b] of Object.entries(buttons)) {
    const [label, key] = L[f] || ['', ''];
    // on the bench the pebble carries its shape's mark, so the word drops its glyph
    (b.querySelector('.lbl') || b.firstChild).textContent = b.dataset.word = shaping ? label.replace(/^[●▼▲◆]\s*/, '') : label;
    marked = '';
    b.querySelector('small').textContent = touch ? '' : key;
    b.classList.toggle('blank', !label);
  }
  document.body.dataset.mode = game.mode;
}
// which pebble is Slip's shape now, and which one the chalk hint suggests
let marked = '';
const FORM_LIST = ['ball', 'flat', 'spring', 'coil'];
function markButtons(ui) {
  const on = game.mode === 'play' ? game.run.form : '';
  const hint = game.mode === 'play' && ui.advice?.need && !ui.advice.safe.includes(game.run.form) ? ui.advice.safe : [];
  // a combo this shape would make now (only the ones that do something here)
  const combos = game.mode === 'play' ? ui.advice?.combos || {} : {};
  const chip = (f) => ({ superleap: 'SUPER LEAP', whip: 'ROPE WHIP', spin: 'SPIN-OUT' })[combos[f]] || '';
  // in mid-leap SPRING lets go: Slip drops onto the next frame, if it's floor
  const s = game.run;
  const drop = game.mode === 'play' && s?.inAir && s.air > 0 && (s.rope === null || s.rope === undefined);
  const backs = game.mode === 'play' ? (ui.backsLeft === null ? '∞' : String(ui.backsLeft ?? '')) : '';
  if (backs !== shownBacks) {
    shownBacks = backs;
    backCount.textContent = backs;
    backBtn.classList.toggle('spent', backs === '0');
  }
  const key = on + '|' + hint.join() + '|' + FORM_LIST.map(chip).join() + '|' + drop;
  if (key === marked) return;
  marked = key;
  const sp = buttons.spring?.querySelector('.lbl');
  if (sp && buttons.spring.dataset.word) sp.textContent = drop ? 'LET GO' : buttons.spring.dataset.word;
  buttons.spring?.classList.toggle('drop', !!drop);
  for (const [f, b] of Object.entries(buttons)) {
    b.classList.toggle('on', f === on);
    b.classList.toggle('suggest', hint.includes(f));
    let cb = b.querySelector('.cb');
    if (!cb) {
      cb = document.createElement('span');
      cb.className = 'cb';
      b.appendChild(cb);
    }
    cb.textContent = chip(f);
    b.classList.toggle('combo', !!chip(f));
  }
}

pauseBtn.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  sound.wake();
  game.back();
});
// BACK: wind the film back one frame (three a reel)
const backBtn = document.getElementById('back');
const backCount = backBtn.querySelector('b') || backBtn;
let shownBacks = null;
backBtn.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  sound.wake();
  if (game.mode === 'play') game.stepBack();
});

// the picture: in a take, swipe up = spring, down = flat, tap = ball;
// on the slates, a tap picks whatever it lands on
// every finger is tracked on its own, so a tap with one thumb while the other is
// still lifting off isn't lost
const fingers = new Map();
// on the bench, how far a finger has to travel to count as a swipe, in screen pixels
const SWIPE = 22;
const swipeForm = (dx, dy) => {
  if (Math.abs(dy) > SWIPE && Math.abs(dy) > Math.abs(dx)) return dy < 0 ? 'spring' : 'flat';
  if (dx < -SWIPE && Math.abs(dx) > Math.abs(dy)) return 'coil';
  return null;
};
const toCanvas = (e) => {
  const r = canvas.getBoundingClientRect();
  return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H };
};
canvas.addEventListener('pointerdown', (e) => {
  fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, done: false });
  canvas.setPointerCapture?.(e.pointerId);
  // with Tap or hold on, a finger down on the bench is a ball waiting to be a tap or a hold
  if (game.mode === 'play' && game.save.hold) {
    fingers.get(e.pointerId).held = true;
    game.pressDown('ball', 'ptr' + e.pointerId);
  }
  // a side quest under way answers the moment a finger lands, not when it lifts
  if (game.mode === 'side' && game.side && !game.side.done) {
    fingers.get(e.pointerId).done = true;
    sound.wake();
    const p = toCanvas(e);
    if (game.sideTapAt(p.x, p.y)) return;
    const hit = view.hitAt(p.x, p.y);
    if (hit) game.choose(hit);
  }
});
// a swipe counts the moment the finger has travelled far enough, not when it lifts
canvas.addEventListener('pointermove', (e) => {
  const f = fingers.get(e.pointerId);
  if (f && game.mode === 'flipbook') {
    const p = toCanvas(e);
    const at = view.scrubAt(p.x, p.y);
    if (at !== null) game.seekFlip(at);
    return;
  }
  if (!f || f.done || (game.mode !== 'play' && game.mode !== 'clapping')) return;
  const form = swipeForm(e.clientX - f.x, e.clientY - f.y);
  if (!form) return;
  f.done = true;
  sound.wake();
  if (f.held) {
    // the waiting ball becomes the swipe's shape, unless it has already gone as a hold
    if (game.held?.src === 'ptr' + e.pointerId) game.pressDown(form, 'ptr' + e.pointerId);
  } else game.press(form);
  flashButton(form);
});
const lift = (e) => fingers.delete(e.pointerId);
canvas.addEventListener('pointercancel', (e) => {
  if (fingers.get(e.pointerId)?.held) game.pressUp('ptr' + e.pointerId);
  lift(e);
});
canvas.addEventListener('pointerup', (e) => {
  const swipe = fingers.get(e.pointerId);
  lift(e);
  if (swipe?.held) {
    game.pressUp('ptr' + e.pointerId);
    return;
  }
  if (!swipe || swipe.done) return;
  const dy = e.clientY - swipe.y;
  const dx = e.clientX - swipe.x;
  sound.wake();
  if (game.mode === 'play' || game.mode === 'clapping') {
    const form = swipeForm(dx, dy) || 'ball';
    game.press(form);
    flashButton(form);
    return;
  }
  if (game.mode === 'notebook') {
    const p = toCanvas(e);
    const hit = view.hitAt(p.x, p.y);
    if (Math.abs(dx) > 40) game.press(dx > 0 ? 'spring' : 'flat');
    else if (hit) game.choose(hit);
    else game.press('coil'); // a tap anywhere else closes it
    return;
  }
  if (game.mode === 'bonus') {
    game.press('ball');
    return;
  }
  if (game.mode === 'ending' || game.mode === 'intro' || game.mode === 'letter' || game.mode === 'leader') {
    game.press('ball');
    return;
  }
  if (game.mode === 'flipbook') {
    const p = toCanvas(e);
    const at = view.scrubAt(p.x, p.y);
    if (at !== null) {
      game.seekFlip(at);
      return;
    }
    const hit = view.hitAt(p.x, p.y);
    if (hit) game.choose(hit);
    else game.press('ball');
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
  const cb = ['editor', 'ghosts', 'over'].includes(game.mode) ? game.codeBox : null;
  if (cb === boxShown) return;
  boxShown = cb;
  box.hidden = !cb;
  if (!cb) {
    codeIn.blur();
    return;
  }
  const ghost = cb.what === 'ghost';
  codeIn.setAttribute('aria-label', ghost ? 'Ghost code' : 'Bench code');
  if (cb.mode === 'share') {
    codeMsg.textContent = ghost
      ? 'This take as a ghost. Send the code to a friend to race it on the same bench.'
      : 'Your bench as a code. Copy it and send it to a friend.';
    codeIn.value = cb.code;
    codeIn.readOnly = true;
    codeGo.textContent = 'Copy';
  } else {
    codeMsg.textContent = ghost ? 'Paste a ghost code (it starts KG1-).' : 'Paste a bench code (it starts KF1-).';
    codeIn.value = '';
    codeIn.readOnly = false;
    codeGo.textContent = 'Load';
    codeIn.focus();
  }
}
function loadTyped() {
  const ghost = game.codeBox?.what === 'ghost';
  if (!game.loadCode(codeIn.value)) codeMsg.textContent = ghost ? "That isn't a ghost code. It should start KG1-." : "That isn't a bench code. It should start KF1-.";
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

// ------------------------------------------------------------------ the flipbook's GIF

const gifBox = document.getElementById('gifbox');
const gifImg = document.getElementById('gifimg');
const gifMsg = document.getElementById('gifmsg');
const gifSave = document.getElementById('gifsave');
let gifFile = null;
function makeGif() {
  game.gifWanted = false;
  gifMsg.textContent = 'Developing the film...';
  gifBox.hidden = false;
  gifImg.removeAttribute('src');
  // let the message paint before the (short) encode
  setTimeout(() => {
    try {
      const bytes = flip.gif();
      const blob = new Blob([bytes], { type: 'image/gif' });
      gifFile = new File([blob], 'kilnframe-take.gif', { type: 'image/gif' });
      gifImg.src = URL.createObjectURL(blob);
      gifMsg.textContent = 'Your take as a GIF. Save or share it, or long-press the picture to save it.';
    } catch {
      gifMsg.textContent = "The GIF couldn't be made here.";
    }
  }, 30);
}
gifSave.addEventListener('click', async () => {
  if (!gifFile) return;
  try {
    if (navigator.canShare && navigator.canShare({ files: [gifFile] })) {
      await navigator.share({ files: [gifFile], title: 'Kilnframe' });
      return;
    }
  } catch {
    /* fall through to a download */
  }
  try {
    const a = document.createElement('a');
    a.href = gifImg.src;
    a.download = 'kilnframe-take.gif';
    document.body.appendChild(a);
    a.click();
    a.remove();
    gifMsg.textContent = 'Saved, if your browser allows downloads here. If not, long-press the picture.';
  } catch {
    gifMsg.textContent = 'Long-press the picture to save it.';
  }
});
document.getElementById('gifclose').addEventListener('click', () => {
  gifBox.hidden = true;
});

// ------------------------------------------------------------------ feel: vibration and controllers

// short buzzes: a knock for a hit, a heavier one for a bite, a flourish for a perfect pot
const BUZZ = { hit: 40, bite: [60, 40, 90], pot: 25, perfect: [30, 50, 30, 50, 80], over: [90, 60, 140], test: [40, 60, 40] };
let pad = null;
game.onHaptic = (kind) => {
  const p = BUZZ[kind];
  if (!p) return;
  try {
    navigator.vibrate?.(p);
  } catch {
    /* no vibration motor */
  }
  const act = pad?.vibrationActuator;
  if (act?.playEffect) {
    const ms = Array.isArray(p) ? p.reduce((a, b) => a + b, 0) : p;
    act.playEffect('dual-rumble', { duration: Math.min(ms, 300), strongMagnitude: kind === 'hit' || kind === 'pot' ? 0.4 : 0.8, weakMagnitude: 0.6 }).catch(() => {});
  }
};

// A game controller: A ball, B flat, Y spring, X coil (or the d-pad), Start
// pauses, the left shoulder winds back a frame.
// On the slates the d-pad moves and A picks.
const PAD_PLAY = { 0: 'ball', 1: 'flat', 3: 'spring', 2: 'coil', 15: 'ball', 13: 'flat', 12: 'spring', 14: 'coil' };
const PAD_MENU = { 0: 'ball', 13: 'flat', 12: 'spring', 15: 'flat', 14: 'spring', 2: 'coil' };
let padHeld = {};
function pollPad() {
  const pads = navigator.getGamepads ? [...navigator.getGamepads()].filter(Boolean) : [];
  pad = pads[0] || null;
  if (!pad) return;
  const map = game.mode === 'play' ? PAD_PLAY : PAD_MENU;
  const held = {};
  pad.buttons.forEach((b, i) => {
    if (!b.pressed) return;
    held[i] = true;
    if (padHeld[i]) return;
    sound.wake();
    if (i === 9 || (i === 1 && game.mode !== 'play')) game.back();
    else if (i === 4 && game.mode === 'play') game.stepBack();
    else if (map[i]) {
      if (game.mode === 'play') {
        game.pressDown(map[i], 'pad' + i);
        flashButton(map[i]);
      } else game.press(map[i]);
    }
  });
  // a button let go: the end of a tap
  for (const i of Object.keys(padHeld)) if (!held[i]) game.pressUp('pad' + i);
  padHeld = held;
}

// ------------------------------------------------------------------ full screen and install

game.onFullscreen = () => {
  const el = document.documentElement;
  const req = el.requestFullscreen || el.webkitRequestFullscreen;
  if (!req) return;
  Promise.resolve(req.call(el))
    .then(() => screen.orientation?.lock?.('landscape'))
    .catch(() => {});
};
// installable and playable offline when served from a normal site (GitHub Pages)
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  try {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  } catch {
    /* a sandboxed frame: no offline play here */
  }
}

muteBtn.addEventListener('click', () => {
  sound.wake();
  toggleAll();
  muteBtn.blur(); // so Space goes back to the game
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden && game.mode === 'play') game.back();
});

// ------------------------------------------------------------------ loop

let last = now();
let shotSeen = -1;
// frame pacing: count the frames that came late (slower than 40 a second) while
// a take runs; if a lot do for a few seconds running, draw fewer pixels so the
// glide stays steady. The change itself waits for a still moment (a tool card,
// a pause, a letter): changing the canvas size redraws every kept picture, and
// doing that mid-take was itself a stall.
let paced = 0;
let lagged = 0;
let strained = 0;
let sharpenDue = false;
function pace(gap) {
  if ((sharpenDue || fitDue) && game.mode !== 'play' && game.mode !== 'clapping') {
    if (sharpenDue) sharpCap = Math.max(1, sharpCap - 0.25);
    sharpenDue = fitDue = false;
    fitCanvas();
    return;
  }
  if (game.mode !== 'play' || gap > 0.25 || sharpCap <= 1 || sharpenDue) return;
  paced++;
  // a frame that took longer than a fifth past its slot (on a 60 Hz screen)
  if (gap > 1 / 50) lagged++;
  if (paced < 90) return;
  strained = lagged > paced * 0.25 ? strained + 1 : 0;
  if (strained >= 2) {
    sharpenDue = true;
    strained = 0;
  }
  paced = lagged = 0;
}
function frame() {
  const t = now();
  pace(t - last);
  const dt = Math.min(0.1, t - last);
  last = t;
  pollPad();
  game.tick(dt);
  syncButtons();
  if (muteBtn.textContent !== (silent() ? 'sound off' : 'sound on')) syncMute();
  syncCodeBox();
  if (game.gifWanted) makeGif();
  const ui = game.ui(touch);
  markButtons(ui);
  const d0 = performance.now();
  view.draw(game.run, t, ui);
  // behind the scenes shows how long a frame takes to draw, and the frame rate
  if (ui.studio) view.timing(performance.now() - d0, dt, canvas.width / W);
  // one flipbook frame per shot, once the shot has settled
  // (copying the picture can make a phone stall for a moment, so it waits for
  // the camera to slow, or half a second at most)
  if ((game.mode === 'play' || game.mode === 'over' || game.mode === 'draft') && view.sprocket !== shotSeen && view.shotProgress(t) >= 1 && (view.camQuiet() || t - view.shotT0 > 0.5)) {
    shotSeen = view.sprocket;
    if (game.run.step > game.run.start) flip.capture(canvas, (game.cuts?.length || 0) - 1);
  }
  const s = game.run;
  // the music presses on harder through a finale's last stretch
  const late = (s.boss || s.director || s.kiln || s.caster || s.gallery) && lateIn(s.pos) ? 0.3 : 0;
  const tension = Math.min(1, (s.boss ? Math.max(0, 1 - s.boss.gap / 7) : s.kiln || s.caster || s.gallery ? 0.4 : 0) + late);
  sound.score(ui.theme, tension, game.mode === 'paused');
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// handy when poking at the game from the console
globalThis.kilnframe = { game, view };
