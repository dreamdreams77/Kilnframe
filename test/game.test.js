import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game, SKINS, skinUnlocked } from '../src/game.js';
import { SHOTS_PER_REEL, T } from '../src/rules.js';

// A Game with no page: a fake clock, a memory store, and silent stand-ins for
// the renderer and the speaker.
function rig(saved = {}) {
  const mem = { ...saved };
  const store = { get: (k, d) => (k in mem ? mem[k] : d), set: (k, v) => (mem[k] = v) };
  const sounds = [];
  const sound = { wake() {}, play: (n) => sounds.push(n), shot() {}, setMuted() {} };
  const view = { reset() {}, onShot() {}, wipe() {}, nudge() {}, onPerk() {} };
  let now = 1;
  const game = new Game({ store, view, sound, seed: 5, clock: () => now });
  const wait = (sec) => {
    for (let i = 0; i < sec * 20; i++) {
      now += 0.05;
      game.tick(0.05);
    }
  };
  return { game, mem, sounds, wait, tick: (dt) => ((now += dt), game.tick(dt)) };
}

// fill the bench ahead with plain floor so a test can shoot without dying
function flatten(s, n = 200) {
  for (let i = s.pos + 1; i < s.pos + n; i++) s.cols[i] = { tile: T.FLOOR, item: null, phase0: 0 };
}

test('the title starts a take after the clapper', () => {
  const { game, wait } = rig();
  assert.equal(game.mode, 'title');
  game.press('ball'); // Act I is selected
  assert.equal(game.mode, 'clapping');
  wait(0.5);
  assert.equal(game.mode, 'play');
  assert.equal(game.run.startReel, 1);
});

test('locked acts and overtime refuse, and say so', () => {
  const { game, sounds } = rig();
  game.choose('act2');
  assert.equal(game.mode, 'title');
  game.choose('endless');
  assert.equal(game.mode, 'title');
  assert.equal(sounds.filter((s) => s === 'nope').length, 2);
});

test('the shutter fires on its own when you wait', () => {
  const { game, wait } = rig();
  game.choose('act1');
  wait(0.5);
  flatten(game.run);
  game.press('ball');
  const step = game.run.step;
  wait(1.5);
  assert.ok(game.run.step > step, 'the camera kept shooting');
});

test('finishing a reel opens a tool draft, and taking a tool resumes the take', () => {
  const { game, wait } = rig();
  game.choose('act1');
  wait(0.5);
  const s = game.run;
  flatten(s, 300);
  while (s.step < SHOTS_PER_REEL) game.press('ball');
  assert.equal(game.mode, 'draft');
  const m = game.menu();
  assert.equal(m.items.filter((i) => i.perk).length, 3);
  game.press('ball'); // too soon: the draft is still sliding in
  assert.equal(game.mode, 'draft');
  wait(1);
  game.press('flat');
  game.press('ball');
  assert.equal(game.mode, 'play');
  assert.equal(Object.keys(s.perks).length, 1);
  assert.equal(game.waiting, true, 'the shutter holds until your next pick');
});

test('pausing stops the shutter, and quitting goes back to the title', () => {
  const { game, wait } = rig();
  game.choose('act1');
  wait(0.5);
  flatten(game.run);
  game.press('ball');
  game.back();
  assert.equal(game.mode, 'paused');
  const step = game.run.step;
  wait(3);
  assert.equal(game.run.step, step);
  game.choose('resume');
  assert.equal(game.mode, 'play');
  game.back();
  game.choose('quit');
  assert.equal(game.mode, 'title');
});

test('a finished take pays kiln coins into the save, and the shop spends them', () => {
  const { game, wait, mem } = rig();
  game.choose('act1');
  wait(0.5);
  const s = game.run;
  s.score = 20000;
  s.mass = 1;
  s.cols[s.pos + 1] = { tile: T.WIRE, item: null, phase0: 0 };
  game.press('ball'); // sliced to nothing
  assert.equal(game.mode, 'over');
  assert.ok(game.earned >= 40);
  assert.equal(mem.save.coins, game.earned);
  assert.equal(mem.save.best, s.score);
  game.press('ball'); // too soon after the cut
  assert.equal(game.mode, 'over');
  wait(1.5);
  game.choose('shop');
  assert.equal(game.mode, 'shop');
  const before = mem.save.coins;
  game.choose('buy_clay');
  assert.equal(mem.save.upg.clay, 1);
  assert.equal(mem.save.coins, before - 30);
  game.choose('back');
  assert.equal(game.mode, 'over', 'back to the cut slate it came from');
  game.choose('again');
  wait(0.5);
  assert.equal(game.run.mass, 5, 'the upgrade is in the next take');
});

test('reaching reel 4 unlocks Act II for good, and a later act starts with tools to pick', () => {
  const { game, wait, mem } = rig();
  game.choose('act1');
  wait(0.5);
  const s = game.run;
  s.step = s.pos = 3 * SHOTS_PER_REEL - 1;
  s.boss = null;
  flatten(s, 60);
  game.press('ball');
  assert.equal(mem.save.act, 2);
  assert.ok(game.toasts.some((t) => /Act II/.test(t.text)));
  assert.ok(skinUnlocked(mem.save, 'porcelain'));
  game.back(); // in the draft, back does nothing harmful
  wait(1);
  // start over from Act II
  game.mode = 'title';
  game.choose('act2');
  wait(0.5);
  assert.equal(game.mode, 'draft');
  assert.equal(game.run.startReel, 4);
  wait(1);
  game.press('ball');
  game.press('ball'); // a double tap doesn't skip the second pick
  assert.equal(game.mode, 'draft');
  wait(0.3);
  game.press('ball');
  assert.equal(game.mode, 'play');
  assert.equal(Object.keys(game.run.perks).length, 2);
});

test('the clay colour cycles through what you have unlocked', () => {
  const { game, mem } = rig({ save: { act: 3, kiln: 30, won: false, cleanEscape: false, upg: {} } });
  const seen = new Set();
  for (let i = 0; i < 6; i++) {
    game.choose('skin');
    seen.add(mem.save.skin);
  }
  assert.deepEqual([...seen].sort(), ['porcelain', 'stoneware', 'terracotta']);
  assert.equal(SKINS.length, 5);
});

test('an old save from the second take carries over', () => {
  const { game } = rig({ best: 4321, kiln: 7, take: 9 });
  assert.equal(game.save.best, 4321);
  assert.equal(game.save.kiln, 7);
  assert.equal(game.save.take, 9);
  assert.equal(game.save.coins, 0);
});

test('help pages flip and close back to the title', () => {
  const { game } = rig();
  game.choose('help');
  assert.equal(game.mode, 'help');
  game.press('flat');
  assert.equal(game.page, 1);
  game.press('spring');
  assert.equal(game.page, 0);
  game.press('ball');
  assert.equal(game.mode, 'title');
});
