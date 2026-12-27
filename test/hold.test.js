import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game, HOLD_SECS } from '../src/game.js';
import { newRun, shoot, T, BIG_HEAT } from '../src/rules.js';

const READ = { act1: true, act2: true, act3: true };
function rig(save = {}) {
  const mem = { save: { letters: READ, ...save } };
  const store = { get: (k, d) => (k in mem ? mem[k] : d), set: (k, v) => (mem[k] = v) };
  const sound = { wake() {}, play() {}, shot() {}, setMuted() {} };
  const view = { reset() {}, onShot() {}, wipe() {}, nudge() {}, onPerk() {} };
  let now = 1;
  const game = new Game({ store, view, sound, seed: 5, clock: () => now });
  const tick = (sec) => {
    for (let i = 0; i < Math.round(sec / 0.02); i++) {
      now += 0.02;
      game.tick(0.02);
    }
  };
  return { game, tick };
}
function inPlay(save) {
  const r = rig(save);
  r.game.choose('act1');
  r.tick(0.5);
  const s = r.game.run;
  for (let i = s.pos + 1; i < s.pos + 200; i++) s.cols[i] = { tile: T.FLOOR, item: null, phase0: 0 };
  return r;
}
function rigged(tiles) {
  const s = newRun(1);
  s.cols = [{ tile: T.FLOOR, item: null, phase0: 0 }];
  for (const t of tiles) s.cols.push({ item: null, phase0: 0, ...(typeof t === 'string' ? { tile: t } : t) });
  for (let i = 0; i < 10; i++) s.cols.push({ tile: T.FLOOR, item: null, phase0: 0 });
  return s;
}

test('Tap or hold is off unless you turn it on, and then a press shoots at once as always', () => {
  const { game } = inPlay();
  assert.equal(game.save.hold, false);
  const step = game.run.step;
  game.pressDown('flat', 'key1');
  assert.equal(game.run.step, step + 1, 'no waiting');
  game.pressUp('key1');
  assert.equal(game.run.step, step + 1);
});

test('with Tap or hold on, a tap is the usual shape and a hold is the big one', () => {
  const { game, tick } = inPlay({ hold: true });
  const step = game.run.step;
  game.pressDown('spring', 'k');
  assert.equal(game.run.step, step, 'waiting to see');
  tick(0.06);
  game.pressUp('k');
  assert.equal(game.run.step, step + 1);
  assert.equal(game.run.air, 1, 'a plain leap');
  assert.ok(!game.run.last.some((e) => e.k === 'big'));
  // land, then hold for a high leap
  tick(0.3);
  game.pressDown('ball', 'k');
  game.pressUp('k');
  tick(0.3);
  game.pressDown('ball', 'k');
  game.pressUp('k');
  const s2 = game.run.step;
  game.pressDown('spring', 'k');
  tick(HOLD_SECS + 0.04);
  assert.equal(game.run.step, s2 + 1, 'the hold went on its own');
  assert.ok(game.run.last.some((e) => e.k === 'big' && e.form === 'spring'));
  assert.equal(game.run.air, 2, 'a frame longer in the air');
  game.pressUp('k');
  assert.equal(game.run.step, s2 + 1, 'and letting go does nothing more');
});

test('the shutter waits while a press is being read, and a second press makes the first a tap', () => {
  const { game, tick } = inPlay({ hold: true });
  const step = game.run.step;
  game.pressDown('flat', 'a');
  const wait = game.wait;
  tick(0.1);
  assert.equal(game.wait, wait);
  game.pressDown('coil', 'b');
  assert.equal(game.run.step, step + 1);
  assert.equal(game.run.form, 'flat');
  game.pressUp('b');
  assert.equal(game.run.step, step + 2);
  assert.equal(game.run.form, 'coil');
});

test('a finger that swipes while it waits becomes that shape', () => {
  const { game } = inPlay({ hold: true });
  const step = game.run.step;
  game.pressDown('ball', 'ptr1');
  game.pressDown('flat', 'ptr1');
  game.pressUp('ptr1');
  assert.equal(game.run.step, step + 1);
  assert.equal(game.run.form, 'flat');
});

test('big moves: a spread pancake bridges two, a long rope three, a tucked ball bowls a beetle', () => {
  const two = rigged([T.GAP, T.GAP]);
  shoot(two, 'flat', 0, true);
  assert.ok(two.last.some((e) => e.k === 'bridge'));
  const plain = rigged([T.GAP, T.GAP]);
  shoot(plain, 'flat');
  assert.ok(plain.last.some((e) => e.k === 'fall'));
  const three = rigged([T.GAP, T.GAP, T.GAP]);
  shoot(three, 'coil', 0, true);
  assert.ok(three.last.some((e) => e.k === 'stretch'));
  const b = rigged([{ tile: T.BEETLE }]);
  const m = b.mass;
  shoot(b, 'ball', 0, true);
  assert.ok(b.last.some((e) => e.k === 'bowl'));
  assert.equal(b.mass, m);
  // each costs a little heat
  const h = rigged(['floor']);
  const g = rigged(['floor']);
  h.heat = g.heat = 20;
  shoot(h, 'ball', 0, true);
  shoot(g, 'ball');
  assert.ok(Math.abs(h.heat - g.heat - BIG_HEAT.ball) < 0.01);
  // a landing is never big: the shape was picked in the air
  const l = rigged(['floor', 'floor', 'floor']);
  shoot(l, 'spring');
  shoot(l, null);
  shoot(l, 'flat', 0, true);
  assert.ok(!l.last.some((e) => e.k === 'big'));
});
