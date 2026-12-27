// The story: the potter's keepsakes on the bench, and Ivo's notes before each finale.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newRun, shoot, generate, reelOf, advise, T, SHOTS_PER_REEL, CAMPAIGN_REELS, FINALES } from '../src/rules.js';
import { KEEPSAKES, LETTERS } from '../src/words.js';
import { Game, NOTEBOOK_PAGES } from '../src/game.js';

const keepsOf = (s) => s.cols.map((c, i) => (c?.keep ? { reel: c.keep, i } : null)).filter(Boolean);

test('a campaign take has one keepsake in each reel, on plain bench, and no other take has any', () => {
  const s = newRun(4, { mode: 'campaign', startReel: 1 });
  generate(s, CAMPAIGN_REELS * SHOTS_PER_REEL + 20);
  const ks = keepsOf(s);
  assert.equal(ks.length, CAMPAIGN_REELS);
  for (const k of ks) {
    assert.equal(reelOf(k.i), k.reel);
    assert.equal(s.cols[k.i].tile, T.FLOOR);
    assert.equal(s.cols[k.i].item, null);
  }
  assert.equal(KEEPSAKES.length, CAMPAIGN_REELS);
  for (const opts of [{ mode: 'campaign', daily: true }, { mode: 'encore' }, { mode: 'endless' }, { mode: 'marathon' }, { mode: 'rehearsal' }]) {
    const o = newRun(4, { startReel: 1, ...opts });
    generate(o, 4 * SHOTS_PER_REEL);
    assert.equal(keepsOf(o).length, 0, opts.mode);
  }
});

test('keepsakes change nothing about the bench or the play', () => {
  const a = newRun(8, { mode: 'campaign', startReel: 1 });
  const b = newRun(8, { mode: 'campaign', startReel: 1 });
  b.story = false;
  generate(a, 6 * SHOTS_PER_REEL);
  generate(b, 6 * SHOTS_PER_REEL);
  assert.ok(keepsOf(a).length > keepsOf(b).length);
  for (let i = 0; i < b.cols.length; i++) {
    const x = { ...a.cols[i] };
    const y = { ...b.cols[i] };
    delete x.keep;
    delete y.keep;
    assert.deepEqual(x, y);
  }
  // land on one: an event, and the score is just as it would have been
  const s = newRun(8, { mode: 'campaign', startReel: 1 });
  const k = keepsOf(s)[0];
  for (let i = s.pos + 1; i <= k.i + 2; i++) s.cols[i] = { ...s.cols[i], tile: T.FLOOR, item: null, cue: null, mould: null, fall: null };
  const t = JSON.parse(JSON.stringify({ ...s, rng: null }));
  let ev = [];
  while (s.pos < k.i) ev = shoot(s, 'ball');
  assert.ok(ev.some((e) => e.k === 'keepsake' && e.reel === 1));
  assert.deepEqual(s.keepsTaken, [1]);
  assert.equal(s.cols[k.i].keep, null);
  assert.ok(t.score <= s.score);
});

test('the shape hint never changes the bench (moulds near the edge included)', () => {
  for (const seed of [2, 9, 15]) {
    const a = newRun(seed, { mode: 'campaign', startReel: 10 });
    const b = newRun(seed, { mode: 'campaign', startReel: 10 });
    for (let i = 0; i < 140 && a.alive && b.alive; i++) {
      a.mass = b.mass = 6;
      a.heat = b.heat = 30;
      a.draftsOwed = b.draftsOwed = 0;
      const h = advise(a);
      const pick = h?.need ? h.safe[0] : 'ball';
      shoot(a, pick);
      shoot(b, pick);
    }
    for (let i = 0; i < Math.min(a.cols.length, b.cols.length); i++) assert.deepEqual(a.cols[i], b.cols[i], `seed ${seed} column ${i}`);
  }
});

test('Ivo has a note for every boss, and M. still has her six letters', () => {
  for (const f of FINALES) assert.ok(LETTERS.some((l) => l.id === 'boss_' + f && l.from === 'ivo' && l.title && l.lines.length));
  assert.equal(LETTERS.filter((l) => !l.from).length, 6);
});

function rig(save = {}) {
  const mem = { save: { letters: { act1: true, act2: true }, act: 5, ...save } };
  const store = { get: (k, d) => (k in mem ? mem[k] : d), set: (k, v) => (mem[k] = v) };
  const view = { reset() {}, onShot() {}, wipe() {}, nudge() {}, onPerk() {} };
  let now = 1;
  const game = new Game({ store, view, sound: { wake() {}, play() {}, shot() {}, setMuted() {} }, seed: 5, clock: () => now, today: () => '2026-12-27' });
  const wait = (sec) => {
    for (let i = 0; i < sec * 20; i++) {
      now += 0.05;
      game.tick(0.05);
    }
  };
  return { game, mem, wait };
}

test('a finale opens with Ivo slating the scene, once', () => {
  const { game, wait } = rig();
  game.choose('act1');
  wait(0.5);
  const s = game.run;
  s.step = s.pos = 2 * SHOTS_PER_REEL - 1;
  for (let i = s.pos + 1; i < s.pos + 60; i++) s.cols[i] = { tile: T.FLOOR, item: null, phase0: 0 };
  game.press('ball');
  // the tool draft and the bench choice come first, then the note
  for (let k = 0; k < 6 && game.mode !== 'letter'; k++) {
    wait(1);
    if (game.mode === 'draft' || game.mode === 'branch') game.choose(game.menu().items[0].id);
  }
  assert.equal(game.mode, 'letter');
  assert.equal(game.letter.id, 'boss_pugmill');
  assert.equal(game.ui(true).letter.from, 'ivo');
  wait(1);
  game.press('ball');
  assert.equal(game.mode, 'play');
  assert.ok(game.save.letters.boss_pugmill);
  assert.equal(game.ui(true).letters.some((l) => l.from), false, "the notebook keeps to M.'s letters");
});

test("a keepsake found is kept in the save and read on the notebook's last page", () => {
  const { game, wait } = rig();
  game.choose('act1');
  wait(0.5);
  const s = game.run;
  const k = keepsOf(s)[0];
  for (let i = s.pos + 1; i <= k.i + 4; i++) s.cols[i] = { ...s.cols[i], tile: T.FLOOR, item: null, cue: null, mould: null, fall: null };
  while (s.pos < k.i) game.press('ball');
  assert.equal(game.save.keeps[1], true);
  const ui = game.ui(true);
  assert.equal(ui.keeps.filter((x) => x.found).length, 1);
  assert.equal(NOTEBOOK_PAGES, 4);
  game.choose('quit');
  game.choose('notebook');
  for (let p = 0; p < 3; p++) game.press('flat');
  assert.equal(game.page, 3);
  game.choose('keep_1');
  assert.equal(game.keepSel, 1);
});

test('an older save, with no keepsakes in it, still loads', () => {
  const { game } = rig({ v: 4, keeps: undefined, letters: { act1: true, end: true } });
  assert.deepEqual(game.save.keeps, {});
  const bad = rig({ keeps: { 1: true, 99: true, 2: 'yes' } }).game;
  assert.deepEqual(bad.save.keeps, { 1: true });
});
