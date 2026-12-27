import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newRun, shoot, generate, T, SHOTS_PER_REEL, ROAD_LEN, ROAD_HEAT, isFinale, wagesFor, ROAD_COIN, laneCol, advise } from '../src/rules.js';

function forked(high, low = null) {
  // a take with a fork starting at column 3: Slip at 2, ready to take off
  const s = newRun(1);
  s.cols = [];
  for (let i = 0; i < 20; i++) s.cols.push({ tile: T.FLOOR, item: null, phase0: 0 });
  high.forEach((t, k) => {
    const c = s.cols[3 + k];
    c.hTile = t === 'coin' ? T.FLOOR : t;
    c.hItem = t === 'coin' ? 'coin' : null;
    if (k === 0) c.hStart = true;
    if (low && low[k]) c.tile = low[k];
  });
  s.pos = s.step = 2;
  return s;
}

test('most ordinary reels have a fork, with plain bench to take off from and land on', () => {
  let forks = 0;
  let reels = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const s = newRun(seed, { mode: 'campaign', startReel: 1 });
    generate(s, 15 * SHOTS_PER_REEL + 4);
    for (let r = 2; r <= 15; r++) {
      const base = (r - 1) * SHOTS_PER_REEL;
      const starts = [];
      for (let i = base; i < base + SHOTS_PER_REEL; i++) if (s.cols[i].hStart) starts.push(i);
      if (isFinale(r)) {
        assert.equal(starts.length, 0, `seed ${seed} reel ${r} is a finale`);
        continue;
      }
      reels++;
      assert.ok(starts.length <= 1);
      if (!starts.length) continue;
      forks++;
      const f = starts[0];
      assert.equal(s.cols[f - 1].tile, T.FLOOR);
      assert.equal(s.cols[f + ROAD_LEN].tile, T.FLOOR);
      for (let k = 0; k < ROAD_LEN; k++) assert.ok(s.cols[f + k].hTile, `seed ${seed} reel ${r} frame ${k}`);
      assert.ok(!s.cols[f + ROAD_LEN].hTile);
      // the first frames up there are plain shelf, so a leap from the bench lands safely
      assert.equal(s.cols[f].hTile, T.FLOOR);
      assert.equal(s.cols[f + 2].hTile, T.FLOOR);
    }
  }
  assert.ok(forks / reels > 0.6, `${forks} forks in ${reels} reels`);
});

test('no forks on scripted benches', () => {
  for (const mode of ['rehearsal', 'puzzle']) {
    const s = newRun(3, { mode, puzzle: 'first' });
    generate(s, 200);
    assert.ok(!s.cols.some((c) => c && c.hTile), mode);
  }
});

test('springing over the first frame of the fork takes the high road; anything else stays below', () => {
  const low = forked(['floor', 'floor', 'floor', 'gap', 'floor', 'floor']);
  shoot(low, 'ball');
  shoot(low, 'ball');
  assert.ok(!low.lane);
  const s = forked(['floor', 'floor', 'floor', 'gap', 'floor', 'floor']);
  shoot(s, 'spring'); // takes off from 2, over 3 and 4, lands on 5
  assert.equal(s.lane, 'high');
  assert.ok(s.last.some((e) => e.k === 'roadUp'));
  shoot(s, null);
  shoot(s, null);
  assert.equal(s.lane, 'high');
  // the break at 6: bridge it flat
  shoot(s, 'flat');
  assert.ok(s.last.some((e) => e.k === 'bridge'));
  shoot(s, 'ball');
  shoot(s, 'ball');
  shoot(s, 'ball'); // 9: off the end of the shelf
  assert.ok(!s.lane);
  assert.ok(s.last.some((e) => e.k === 'roadDown'));
});

test('the high road ignores the bench below it, pays double, runs hot, and has coins', () => {
  const s = forked(['floor', 'coin', 'floor', 'floor', 'floor', 'floor'], [T.WIRE, T.WIRE, T.WIRE, T.WIRE, T.WIRE, T.WIRE]);
  const b = forked(['floor', 'coin', 'floor', 'floor', 'floor', 'floor']);
  s.heat = b.heat = 20;
  shoot(s, 'spring');
  shoot(s, 'ball');
  shoot(s, 'ball');
  assert.equal(s.mass, b.mass, 'the wires below never touch it');
  assert.equal(s.coinsFound, undefined, 'a coin passed over in the air stays put');
  // a coin on the shelf where Slip lands
  const c = forked(['floor', 'floor', 'coin', 'floor', 'floor', 'floor']);
  shoot(c, 'spring');
  shoot(c, 'ball');
  shoot(c, 'ball');
  assert.equal(c.coinsFound, 1);
  assert.equal(c.cols[5].hItem, null, 'and it is gone from the shelf');
  assert.equal(c.cols[5].item, null, 'the bench below is untouched');
  // heat and points on the shelf, against the same frames on the bench
  const up = forked(['floor', 'floor', 'floor', 'floor', 'floor', 'floor']);
  const down = forked(['floor', 'floor', 'floor', 'floor', 'floor', 'floor']);
  up.heat = down.heat = 20;
  shoot(up, 'spring');
  shoot(down, 'spring');
  down.lane = null;
  const h0 = up.heat;
  const d0 = down.heat;
  const s0 = up.score;
  const ds0 = down.score;
  shoot(up, 'ball');
  shoot(down, 'ball');
  assert.ok(up.heat - h0 >= down.heat - d0 + ROAD_HEAT - 0.01);
  assert.ok(up.score - s0 > (down.score - ds0) * 1.5);
  assert.equal(wagesFor({ ...c, grades: [], pots: [], jobs: 0, escapes: 0, score: 0 }) - wagesFor({ ...c, coinsFound: 0, grades: [], pots: [], jobs: 0, escapes: 0, score: 0 }), ROAD_COIN);
});

test('falling through a break in the shelf drops Slip back to the bench, a pellet down', () => {
  const s = forked(['floor', 'floor', 'floor', 'gap', 'floor', 'floor']);
  shoot(s, 'spring');
  const m = s.mass;
  shoot(s, 'ball');
  shoot(s, 'ball');
  shoot(s, 'ball');
  assert.ok(s.mass < m);
  assert.ok(!s.lane);
  assert.ok(s.last.some((e) => e.k === 'roadFall'));
  assert.equal(laneCol(s, s.pos + 1), s.cols[s.pos + 1], 'and it reads the bench again');
});

test('the shape hint reads the high road while Slip is on it', () => {
  const s = forked(['floor', 'floor', 'floor', 'gap', 'floor', 'floor']);
  shoot(s, 'spring');
  shoot(s, 'ball');
  shoot(s, 'ball');
  const a = advise(s);
  assert.ok(a.need, 'a break is coming');
  assert.ok(!a.safe.includes('ball'));
});
