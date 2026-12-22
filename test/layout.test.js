// Draws real slates with a stand-in canvas that records nothing, then checks
// that every menu row was drawn where it can be tapped: inside the picture,
// between the film strips. (A row drawn off the slate can't be tapped on a phone.)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setCanvasFactory } from '../src/textures.js';

// a 2D context that accepts every call and returns harmless stand-ins
function fakeContext(canvas) {
  const stub = { addColorStop() {} };
  const state = {};
  return new Proxy(state, {
    get(t, k) {
      if (k === 'canvas') return canvas;
      if (k === 'measureText') return (s) => ({ width: String(s).length * 8 });
      if (k === 'getImageData') return (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h });
      if (k in t) return t[k];
      return () => stub;
    },
    set(t, k, v) {
      t[k] = v;
      return true;
    },
  });
}
function fakeCanvas(w, h) {
  const c = { width: w, height: h };
  const g = fakeContext(c);
  c.getContext = () => g;
  return c;
}
setCanvasFactory(fakeCanvas);
const { View, W, H } = await import('../src/render.js');
const { Game } = await import('../src/game.js');
const { T } = await import('../src/rules.js');

function rig(save) {
  const mem = { save };
  const store = { get: (k, d) => (k in mem ? mem[k] : d), set: (k, v) => (mem[k] = v) };
  const sound = { wake() {}, play() {}, shot() {}, setMuted() {}, setMusic() {} };
  const view = new View(fakeCanvas(W, H));
  let now = 1;
  const game = new Game({ store, view, sound, seed: 9, clock: () => now });
  const wait = (s) => {
    for (let i = 0; i < s * 20; i++) {
      now += 0.05;
      game.tick(0.05);
    }
  };
  const flip = { frames: [1, 2, 3, 4, 5, 6], count: 6, reset() {} };
  game.flip = flip;
  return { game, view, wait, draw: () => view.draw(game.run, now, game.ui(true)) };
}

function tappable(r, label) {
  r.draw();
  const m = r.game.menu();
  for (const it of m.items) {
    const hit = r.view.hits.find((x) => x.id === it.id);
    assert.ok(hit, `${label}: ${it.id} is drawn`);
    assert.ok(hit.x >= 0 && hit.x + hit.w <= W && hit.y >= 24 && hit.y + hit.h <= H - 22, `${label}: ${it.id} is inside the picture (${JSON.stringify(hit)})`);
  }
}

const READ = { act1: true, act2: true, act3: true };
const die = (r) => {
  const g = r.game;
  g.run.mass = 1;
  g.run.cols[g.run.pos + 1] = { tile: T.WIRE, item: null, phase0: 0 };
  g.press('ball');
  r.wait(2);
};

test('every row of the tool rack fits on its slate', () => {
  const r = rig({ letters: READ, coins: 500 });
  r.game.choose('shop');
  tappable(r, 'tool rack');
});

test('every row of the cut slate fits, with the flipbook and ghost rows added', () => {
  const r = rig({ letters: READ });
  r.game.choose('act1');
  r.wait(0.5);
  for (let i = 0; i < 12; i++) r.game.press('ball');
  die(r);
  assert.equal(r.game.menu().items.length, 5);
  tappable(r, 'cut slate');
});

test('the title, pause, options and ghost race slates fit', () => {
  const r = rig({ letters: READ, act: 3, won: true });
  tappable(r, 'title');
  r.game.choose('options');
  tappable(r, 'options');
  r.game.choose('back');
  r.game.choose('ghosts');
  tappable(r, 'ghosts');
  r.game.choose('back');
  r.game.choose('act1');
  r.wait(0.5);
  r.game.back();
  tappable(r, 'pause');
  r.game.choose('options');
  tappable(r, 'options from pause');
});

test('the whole opening film draws, frame by frame, then hands over to the clay pinch', () => {
  const mem = { save: { letters: READ } };
  const store = { get: (k, d) => (k in mem ? mem[k] : d), set: (k, v) => (mem[k] = v) };
  const sound = { wake() {}, play() {}, shot() {}, setMuted() {}, setMusic() {} };
  const view = new View(fakeCanvas(W, H));
  let now = 1;
  const game = new Game({ store, view, sound, seed: 9, clock: () => now, intro: true, leader: true });
  let frames = 0;
  for (let i = 0; i < 20 * 20 && game.mode === 'leader'; i++) {
    now += 0.05;
    game.tick(0.05);
    view.draw(game.run, now, game.ui(true));
    frames++;
  }
  assert.equal(game.mode, 'intro');
  assert.ok(frames > 200);
  view.draw(game.run, now, game.ui(true));
});
