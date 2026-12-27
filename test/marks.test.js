import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newRun, shoot, T, MARK_MAX, SHOTS_PER_REEL, snapshot, restore } from '../src/rules.js';

function rigged(tiles) {
  const s = newRun(1);
  s.cols = [{ tile: T.FLOOR, item: null, phase0: 0 }];
  for (const t of tiles) s.cols.push({ item: null, phase0: 0, ...(typeof t === 'string' ? { tile: t } : t) });
  for (let i = 0; i < 10; i++) s.cols.push({ tile: T.FLOOR, item: null, phase0: 0 });
  return s;
}

test('a stamp, a burn and a crack each leave a mark that stays, up to three of each', () => {
  // a press that is down as Slip arrives
  const s = rigged([{ tile: T.PRESS, phase0: 1 }]);
  s.heat = 30;
  shoot(s, 'flat');
  assert.ok(s.last.some((e) => e.k === 'stamp'));
  assert.equal(s.marks.stamp, 1);
  assert.ok(s.last.some((e) => e.k === 'mark' && e.mark === 'stamp'));
  s.marks.stamp = MARK_MAX;
  const t = rigged([{ tile: T.PRESS, phase0: 1 }]);
  t.marks.stamp = MARK_MAX;
  shoot(t, 'flat');
  assert.equal(t.marks.stamp, MARK_MAX, 'no more than three');
  // a vent flare under Slip scorches it
  const v = rigged([{ tile: T.VENT, phase0: 1 }]);
  shoot(v, 'ball');
  assert.ok(v.last.some((e) => e.k === 'flare'));
  assert.equal(v.marks.burn, 1);
  // a leap from bone-dry clay cracks it
  const c = rigged(['floor', 'floor', 'floor']);
  c.heat = 80;
  shoot(c, 'spring');
  assert.equal(c.marks.crack, 1);
});

test('stamped clay: flat moves pay more, ball moves less', () => {
  const bridge = (st) => {
    const s = rigged([T.GAP]);
    s.marks.stamp = st;
    shoot(s, 'flat');
    return s.last.find((e) => e.k === 'bridge').pts;
  };
  assert.ok(bridge(2) > bridge(0));
  const soak = (st) => {
    const s = rigged([T.PUDDLE]);
    s.mass = s.maxMass;
    s.marks.stamp = st;
    shoot(s, 'ball');
    return s.last.find((e) => e.k === 'soak').pts;
  };
  assert.ok(soak(2) < soak(0));
});

test('scorched clay takes less heat from a vent, and less cooling from water', () => {
  const vent = (b) => {
    const s = rigged([{ tile: T.VENT, phase0: 1 }]);
    s.heat = 20;
    s.marks.burn = b;
    shoot(s, 'ball');
    return s.last.find((e) => e.k === 'flare').heat;
  };
  assert.ok(vent(2) < vent(0));
  const drink = (b, c) => {
    const s = rigged([{ tile: T.FLOOR, item: 'drop' }]);
    s.heat = 60;
    s.marks.burn = b;
    s.marks.crack = c;
    shoot(s, 'ball');
    return s.last.find((e) => e.k === 'drink').cool;
  };
  assert.ok(drink(2, 0) < drink(0, 0), 'scorched drinks less');
  assert.ok(drink(0, 2) > drink(0, 0), 'cracked soaks it up');
});

test('cracked clay starts each reel hotter', () => {
  const run = (cr) => {
    const s = newRun(3, { mode: 'campaign', startReel: 1 });
    s.pos = s.step = SHOTS_PER_REEL - 2;
    s.marks.crack = cr;
    s.heat = 30;
    s.cols[s.pos + 1] = { tile: T.FLOOR, item: null, phase0: 0 };
    s.cols[s.pos + 2] = { tile: T.FLOOR, item: null, phase0: 0 };
    shoot(s, 'ball');
    shoot(s, 'ball');
    return s.heat;
  };
  assert.ok(run(2) >= run(0) + 9);
});

test("marks come back with the take from a reshoot or the director's cut, and old takes without them still play", () => {
  const s = rigged([{ tile: T.VENT, phase0: 1 }, 'floor']);
  const snap = snapshot(s);
  shoot(s, 'ball');
  assert.equal(s.marks.burn, 1);
  restore(s, snap);
  assert.equal(s.marks.burn, 0);
  const o = rigged([{ tile: T.VENT, phase0: 1 }]);
  delete o.marks;
  shoot(o, 'ball');
  assert.equal(o.marks.burn, 1);
});
