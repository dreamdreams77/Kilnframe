// Side quests: four little games that leave the base game alone.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SIDES, newSide, sideInput, sideTick, WHEEL_SHAPES, WHEEL_ROWS, WHEEL_POTS, glazeLit, FIND_N, FIND_SECS, FIND_MISS, FIND_HINT_SECS } from '../src/side.js';
import { Game } from '../src/game.js';

// run a side quest on a fake clock, calling `play` each tick
function playOut(st, play, secs = 120, dt = 0.05) {
  let t = 0;
  while (!st.done && t < secs) {
    t += dt;
    sideTick(st, t);
    play(st, t);
  }
  return t;
}

test('throwing a pot scores how close the wall stays to the line', () => {
  const idle = newSide('wheel', 5, 0);
  playOut(idle, () => {});
  const careful = newSide('wheel', 5, 0);
  let k = 0;
  playOut(careful, (st, t) => {
    if (st.phase !== 'throw' || k++ % 2) return;
    const want = WHEEL_SHAPES.find((x) => x.id === st.shape).r(Math.min(1, st.rows.length / (WHEEL_ROWS - 1)));
    if (st.r < want - 0.05) sideInput(st, 'right', t);
    else if (st.r > want + 0.05) sideInput(st, 'left', t);
  });
  assert.equal(careful.scores.length, WHEEL_POTS);
  assert.ok(careful.score >= 85, `careful ${careful.score}`);
  assert.ok(idle.score < careful.score - 20, `idle ${idle.score}`);
});

test('the cat game counts catches, and three slips end it', () => {
  const lazy = newSide('cat', 7, 0);
  playOut(lazy, () => {});
  assert.equal(lazy.done, true);
  assert.equal(lazy.misses, 3);
  const quick = newSide('cat', 7, 0);
  playOut(quick, (st, t) => {
    const next = st.pots.filter((p) => !p.landed && !p.yarn).sort((a, b) => a.at + a.fall - (b.at + b.fall))[0];
    if (next) sideInput(st, next.lane, t);
  }, 30);
  assert.ok(quick.caught > 15, `caught ${quick.caught}`);
  assert.equal(quick.score, quick.caught);
});

test('glaze memory grows a dip a round and ends on a wrong one', () => {
  const st = newSide('glaze', 3, 0);
  let lit = 0;
  playOut(st, (s, t) => {
    if (glazeLit(s, t)) lit++;
    if (s.phase !== 'input') return;
    if (s.seq.length > 6) sideInput(s, s.seq[s.got] === 'ball' ? 'flat' : 'ball', t);
    else sideInput(s, s.seq[s.got], t);
  });
  assert.ok(lit > 0, 'the potter shows the recipe');
  assert.equal(st.done, true);
  assert.equal(st.score, 6);
});

test('lost in the studio: taps find things, misses cost time, hints wait', () => {
  const st = newSide('find', 11, 0);
  assert.equal(st.things.length, FIND_N);
  // every thing is in the picture and clear of the others
  for (const a of st.things) {
    assert.ok(a.x > 40 && a.x < 920 && a.y > 90 && a.y < 440, `${a.kind} at ${a.x},${a.y}`);
    for (const b of st.things) if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= 90);
  }
  assert.equal(sideInput(st, 'hint', 1)[0].k, 'notYet');
  assert.equal(sideInput(st, 'hint', FIND_HINT_SECS + 1)[0].k, 'hint');
  const end = st.end;
  assert.equal(sideInput(st, { x: 5, y: 5 }, 2)[0].k, 'miss');
  assert.equal(st.end, end - FIND_MISS);
  for (const x of st.things) assert.equal(sideInput(st, { x: x.x + 10, y: x.y - 12 }, 20)[0].k, 'found');
  assert.equal(st.done, true);
  assert.equal(st.score, FIND_N * 10 + Math.floor(end - FIND_MISS - 20));
  // time up, with some left to find
  const late = newSide('find', 12, 0);
  sideInput(late, { x: late.things[0].x, y: late.things[0].y }, 1);
  sideTick(late, FIND_SECS + 1);
  assert.equal(late.done, true);
  assert.equal(late.score, 10);
});

// the game around them
function rig(save = {}) {
  const mem = { save: { letters: { act1: true }, coins: 40, act: 2, best: 1234, goals: { pot: true }, ...save } };
  const store = { get: (k, d) => (k in mem ? mem[k] : d), set: (k, v) => (mem[k] = v) };
  const view = { reset() {}, onShot() {}, wipe() {}, nudge() {}, onPerk() {}, onSide() {} };
  let now = 1;
  const game = new Game({ store, view, sound: { wake() {}, play() {}, shot() {}, setMuted() {} }, seed: 5, clock: () => now, today: () => '2026-12-26' });
  const wait = (sec) => {
    for (let i = 0; i < sec * 20; i++) {
      now += 0.05;
      game.tick(0.05);
    }
  };
  return { game, mem, wait };
}

test('side quests keep their own best, and touch nothing else in the save', () => {
  const { game, wait } = rig();
  const before = JSON.stringify({ ...game.save, sides: undefined });
  game.choose('takes');
  assert.ok(game.menu().items.some((i) => i.id === 'sides'));
  game.choose('sides');
  assert.equal(game.mode, 'sides');
  assert.equal(game.menu().items.length, SIDES.length + 1);
  for (const x of SIDES) {
    game.choose('side_' + x.id);
    assert.equal(game.mode, 'side');
    for (let k = 0; k < 400 && !game.side.done; k++) {
      // (in the hidden-things game the COIL button stops it, so only taps and hints there)
      if (x.id === 'find') {
        game.press('ball');
        game.sideTapAt(game.side.things[k % FIND_N].x, game.side.things[k % FIND_N].y);
      } else game.press(['coil', 'flat', 'ball', 'spring'][k % 4]);
      wait(0.3);
    }
    assert.equal(game.side.done, true, x.id);
    assert.equal(game.save.sides[x.id] || 0, game.side.score);
    wait(1.5);
    game.choose('sides');
  }
  assert.equal(JSON.stringify({ ...game.save, sides: undefined }), before, 'coins, goals, acts and records are as they were');
  game.back();
  assert.equal(game.mode, 'takes');
});

test('the buttons drive a side quest, and BACK leaves it', () => {
  const { game, wait } = rig();
  game.choose('side_cat');
  const lane = game.side.lane;
  game.press('coil');
  assert.equal(game.side.lane, lane - 1);
  game.press('flat');
  game.press('flat');
  assert.equal(game.side.lane, lane + 1);
  game.choose('lane0');
  assert.equal(game.side.lane, 0);
  wait(0.2);
  game.back();
  assert.equal(game.mode, 'sides');
});
