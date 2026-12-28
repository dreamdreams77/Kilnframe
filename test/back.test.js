import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game, BACKS_PER_REEL, BACK_COST } from '../src/game.js';
import { newRun, shoot, T } from '../src/rules.js';

const READ = { act1: true, act2: true, act3: true };
function inPlay(save = {}) {
  const mem = { save: { letters: READ, ...save } };
  const store = { get: (k, d) => (k in mem ? mem[k] : d), set: (k, v) => (mem[k] = v) };
  const sound = { wake() {}, play() {}, shot() {}, setMuted() {} };
  const seen = [];
  const view = { reset() {}, onShot() {}, wipe() {}, nudge() {}, onPerk() {}, onBack: (s, now, left) => seen.push(left) };
  let now = 1;
  const game = new Game({ store, view, sound, seed: 5, clock: () => now });
  const tick = (sec) => {
    for (let i = 0; i < Math.round(sec / 0.02); i++) {
      now += 0.02;
      game.tick(0.02);
    }
  };
  game.choose('act1');
  tick(0.5);
  const s = game.run;
  for (let i = s.pos + 1; i < s.pos + 200; i++) s.cols[i] = { tile: T.FLOOR, item: null, phase0: 0 };
  return { game, tick, seen };
}
function rigged(tiles) {
  const s = newRun(1);
  s.cols = [{ tile: T.FLOOR, item: null, phase0: 0 }];
  for (const t of tiles) s.cols.push({ item: null, phase0: 0, tile: t });
  for (let i = 0; i < 10; i++) s.cols.push({ tile: T.FLOOR, item: null, phase0: 0 });
  return s;
}

test('SPRING again in mid-leap lets go: Slip lands on the next frame, in the shape picked for landing', () => {
  const s = rigged([T.FLOOR, T.FLOOR, T.FLOOR, T.FLOOR]);
  shoot(s, 'spring');
  assert.ok(s.inAir);
  shoot(s, 'flat'); // pre-pick the landing
  assert.ok(s.inAir, 'a pre-pick still lands where it would have');
  const t = rigged([T.FLOOR, T.FLOOR, T.FLOOR, T.FLOOR]);
  shoot(t, 'spring');
  t.ground = 'flat';
  shoot(t, 'spring');
  assert.ok(!t.inAir, 'down a frame early');
  assert.equal(t.pos, 2);
  assert.equal(t.form, 'flat');
  assert.ok(t.last.some((e) => e.k === 'drop'));
  assert.ok(t.last.some((e) => e.k === 'land'));
});

test('letting go over a gap is refused, so a double tap never drops Slip in', () => {
  const s = rigged([T.FLOOR, T.GAP, T.FLOOR, T.FLOOR]);
  shoot(s, 'spring');
  const lives = s.lives;
  shoot(s, 'spring');
  assert.ok(s.inAir, 'still leaping');
  assert.ok(s.last.some((e) => e.k === 'nodrop'));
  shoot(s, 'ball');
  assert.equal(s.lives, lives);
  assert.ok(!s.inAir);
});

test('on the rope SPRING still climbs; it never lets go of the rope', () => {
  const s = rigged([T.ROPE, T.GAP, T.GAP, T.GAP, T.FLOOR]);
  shoot(s, 'ball');
  shoot(s, 'spring');
  assert.notEqual(s.rope, null);
  shoot(s, 'spring');
  assert.ok(s.inAir);
  assert.ok(s.last.some((e) => e.k === 'climb'));
});

test('BACK winds the take back one frame, for 25 points, three times a reel', () => {
  const { game, seen } = inPlay();
  const s = game.run;
  game.press('ball');
  game.press('ball');
  s.score = 500;
  const pos = s.pos;
  game.press('flat');
  assert.equal(s.pos, pos + 1);
  assert.ok(game.stepBack());
  assert.equal(s.pos, pos);
  assert.equal(s.form, 'ball');
  assert.equal(s.score, 500 - BACK_COST);
  assert.equal(game.ui().backsLeft, BACKS_PER_REEL - 1);
  assert.ok(game.stepBack());
  assert.ok(game.stepBack());
  assert.equal(game.ui().backsLeft, 0);
  assert.ok(!game.stepBack(), 'none left this reel');
  assert.equal(seen.at(-1), 'none');
});

test('BACK in mid-leap goes back to before the take-off', () => {
  const { game } = inPlay();
  const s = game.run;
  game.press('ball');
  const pos = s.pos;
  game.press('spring');
  game.press('ball');
  assert.ok(s.inAir);
  game.stepBack();
  assert.equal(s.pos, pos);
  assert.ok(!s.inAir);
  assert.equal(game.ui().backsLeft, BACKS_PER_REEL - 1, 'one back, though it wound two frames');
});

test('BACK takes the frames out of the ghost and the director\'s cut as well', () => {
  const { game } = inPlay();
  for (let i = 0; i < 5; i++) game.press(['ball', 'flat'][i % 2]);
  const forms = game.rec?.forms.length;
  const cuts = game.cuts.length;
  game.stepBack();
  if (game.rec) assert.equal(game.rec.forms.length, forms - 1);
  assert.equal(game.cuts.length, cuts - 1);
});

test('nothing to wind back at the start of a take, and BACK refills at a new reel', () => {
  const { game, seen } = inPlay();
  assert.ok(!game.stepBack());
  assert.equal(seen.at(-1), 'start');
  game.press('ball');
  game.stepBack();
  assert.equal(game.ui().backsLeft, BACKS_PER_REEL - 1);
  game.backsLeft = 0;
  const s = game.run;
  // run to the next reel
  for (let i = 0; i < 80 && game.ui().backsLeft === 0; i++) {
    s.heat = 0;
    if (game.mode === 'draft') game.press('ball');
    else if (game.mode !== 'play') game.tick?.(0.5);
    else game.press('ball');
  }
  assert.equal(game.backsLeft, BACKS_PER_REEL);
});

test('in the puzzle box BACK is free and gives back the shape change it undoes', async () => {
  const { PUZZLES } = await import('../src/rules.js');
  const { game, tick } = inPlay();
  game.clap({ mode: 'puzzle', startReel: 1, puzzle: PUZZLES[0].id });
  tick(1);
  const s = game.run;
  assert.equal(s.mode, 'puzzle');
  const budget = s.budget;
  const score = s.score;
  game.press(s.form === 'flat' ? 'coil' : 'flat');
  assert.equal(s.budget, budget - 1);
  assert.ok(game.stepBack());
  assert.equal(s.budget, budget);
  assert.equal(s.score, score);
  assert.equal(game.ui().backsLeft, null, 'shown as unlimited');
});

test('an old save without the new hint loads and shows the mid-leap hint once', () => {
  const { game } = inPlay({ kindSeen: { road: true } });
  assert.equal(game.save.kindSeen.leap, undefined);
  game.press('spring');
  assert.equal(game.save.kindSeen.leap, true);
  assert.ok(game.toasts.some((t) => /mid-leap/.test(t.text)));
});
