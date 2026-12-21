import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  newRun,
  shoot,
  column,
  phaseAt,
  T,
  tierOf,
  comboMult,
  RUNWAY,
  MAX_MASS,
  SHOTS_PER_REEL,
  reelOf,
  potValue,
  pickCommission,
  commissionReward,
  wheelSpinning,
} from '../src/rules.js';

// Put a hand-made strip of columns in front of Slip.
function rigged(tiles) {
  const s = newRun(1);
  s.cols = [{ tile: T.FLOOR, item: null, phase0: 0 }];
  for (const t of tiles) s.cols.push({ item: null, phase0: 0, ...(typeof t === 'string' ? { tile: t } : t) });
  for (let i = 0; i < 10; i++) s.cols.push({ tile: T.FLOOR, item: null, phase0: 0 });
  return s;
}

test('same seed, same workbench', () => {
  const a = newRun(42);
  const b = newRun(42);
  column(a, 300);
  column(b, 300);
  assert.deepEqual(
    a.cols.map((c) => c.tile + c.phase0),
    b.cols.map((c) => c.tile + c.phase0),
  );
});

test('runway is clear floor', () => {
  const s = newRun(7);
  for (let i = 0; i < RUNWAY; i++) assert.equal(s.cols[i].tile, T.FLOOR);
});

test('a ball falls into a gap, a pancake bridges it', () => {
  const a = rigged([T.GAP]);
  shoot(a, 'ball');
  assert.equal(a.mass, 2);
  assert.ok(a.last.some((e) => e.k === 'fall'));

  const b = rigged([T.GAP]);
  shoot(b, 'flat');
  assert.equal(b.mass, 4);
  assert.ok(b.last.some((e) => e.k === 'bridge'));
});

test('a two-wide gap needs a jump, which lands on the third column', () => {
  const a = rigged([T.GAP, T.GAP]);
  shoot(a, 'flat');
  assert.ok(a.last.some((e) => e.k === 'fall'));

  const b = rigged([T.GAP, T.GAP, { tile: T.FLOOR, item: 'drop' }]);
  shoot(b, 'spring');
  assert.equal(b.form, 'spring');
  shoot(b, 'flat'); // pre-picks the landing shape
  assert.equal(b.inAir, true);
  shoot(b, null);
  assert.equal(b.inAir, false);
  assert.equal(b.form, 'flat');
  assert.equal(b.mass, 4);
  assert.ok(b.last.some((e) => e.k === 'drink'));
});

test('wires cut a ball and a jumper but not a pancake', () => {
  const a = rigged([T.WIRE]);
  shoot(a, 'ball');
  assert.equal(a.mass, 3);
  const b = rigged([T.WIRE]);
  shoot(b, 'flat');
  assert.equal(b.mass, 4);
  const c = rigged([T.WIRE]);
  shoot(c, 'spring');
  assert.equal(c.mass, 3);
});

test('a press stamps a pancake for points and squashes a ball', () => {
  // the press reaches its DOWN pose (phase 2) on shot 1 when phase0 is 1
  const a = rigged([{ tile: T.PRESS, phase0: 1 }]);
  assert.equal(phaseAt(a.cols[1], 1), 2);
  shoot(a, 'flat');
  assert.equal(a.stamps, 1);
  const b = rigged([{ tile: T.PRESS, phase0: 1 }]);
  shoot(b, 'ball');
  assert.equal(b.mass, 2);
});

test('pancakes soak up more heat from a hot plate', () => {
  const a = rigged([T.PLATE]);
  const b = rigged([T.PLATE]);
  shoot(a, 'ball');
  shoot(b, 'flat');
  assert.ok(b.heat > a.heat);
});

test('bone-dry clay cracks when reshaped', () => {
  const s = rigged([T.FLOOR, T.FLOOR]);
  s.heat = 80;
  shoot(s, 'ball');
  assert.equal(s.mass, 4);
  shoot(s, 'flat');
  assert.equal(s.mass, 3);
  assert.equal(s.cracks, 1);
});

test('heat 100 fires the clay and ends the run', () => {
  const s = rigged([T.PLATE]);
  s.heat = 95;
  shoot(s, 'flat');
  assert.equal(s.alive, false);
  assert.equal(s.cause, 'fired');
});

test('hotter clay and longer clean streaks score more', () => {
  assert.equal(tierOf(10), 0);
  assert.equal(tierOf(50), 1);
  assert.equal(tierOf(90), 2);
  assert.equal(comboMult(0), 1);
  assert.equal(comboMult(8), 2);
  assert.equal(comboMult(500), 5);
  const cool = rigged([T.FLOOR]);
  const hot = rigged([T.FLOOR]);
  hot.heat = 60;
  shoot(cool, 'ball');
  shoot(hot, 'ball');
  assert.ok(hot.score > cool.score);
});

// A simple bot that looks a few columns ahead. If the generator ever made an
// impossible stretch, the bot would crumble early on some seed.
function bot(s) {
  const ahead = (n) => column(s, s.pos + n);
  if (s.air > 0) return 'flat';
  const c1 = ahead(1);
  const c2 = ahead(2);
  if (c1.tile === T.GAP && c2.tile === T.GAP) return 'spring';
  if (c1.tile === T.WHEEL && wheelSpinning(phaseAt(c1, s.step + 1))) return 'ball';
  if (c1.tile === T.GAP || c1.tile === T.WIRE || c1.tile === T.PRESS) return 'flat';
  if (c1.tile === T.VENT && phaseAt(c1, s.step + 1) === 2 && c2.tile !== T.WIRE && ahead(3).tile !== T.GAP) return 'spring';
  if (c1.tile === T.PLATE && !c1.item && c2.tile !== T.WIRE && ahead(3).tile !== T.GAP && s.heat > 30 && s.heat < 75)
    return 'spring';
  if (s.heat >= 75) return s.ground; // don't reshape bone-dry clay
  return 'ball';
}

test('every generated run can be survived for a long time', () => {
  for (let seed = 1; seed <= 40; seed++) {
    const s = newRun(seed);
    let n = 0;
    while (s.alive && n < 400) {
      shoot(s, bot(s), 0.5);
      n++;
    }
    // the bot ignores water, so it eventually gets fired; it must never crumble early
    assert.ok(n >= 100 && s.cause !== 'crumbled', `seed ${seed} ended at shot ${n} (${s.cause})`);
  }
});

// ------------------------------------------------------------------ second take

test('a slip puddle feeds a ball clay but leaves it too soggy to spring', () => {
  const s = rigged([T.PUDDLE, T.FLOOR, T.FLOOR, T.FLOOR]);
  shoot(s, 'ball');
  assert.equal(s.mass, 5);
  assert.ok(s.last.some((e) => e.k === 'soak'));
  shoot(s, 'spring');
  assert.ok(s.last.some((e) => e.k === 'soggy'));
  assert.equal(s.air, 0);
  shoot(s, 'spring');
  assert.ok(s.last.some((e) => e.k === 'soggy'));
  shoot(s, 'spring'); // dried off enough
  assert.ok(s.last.some((e) => e.k === 'jump'));
});

test('a pancake skims a puddle for points and stays light', () => {
  const s = rigged([T.PUDDLE, T.FLOOR]);
  s.heat = 30;
  shoot(s, 'flat');
  assert.equal(s.mass, 4);
  assert.equal(s.soggy, 0);
  assert.ok(s.last.some((e) => e.k === 'skim'));
  assert.ok(s.heat < 30);
});

test('a spinning wheel centres a ball and flings a pancake', () => {
  // phase0 1 reaches a spinning pose (2) on shot 1
  const a = rigged([{ tile: T.WHEEL, phase0: 1 }]);
  assert.ok(wheelSpinning(phaseAt(a.cols[1], 1)));
  shoot(a, 'ball');
  assert.equal(a.mass, 4);
  assert.ok(a.last.some((e) => e.k === 'center'));
  const b = rigged([{ tile: T.WHEEL, phase0: 1 }]);
  shoot(b, 'flat');
  assert.equal(b.mass, 3);
  assert.ok(b.last.some((e) => e.k === 'flung'));
  const c = rigged([{ tile: T.WHEEL, phase0: 3 }]); // still on shot 1
  shoot(c, 'flat');
  assert.equal(c.mass, 4);
});

test('the ware board fires a pot only from hardened clay, pressed flat', () => {
  const wet = rigged([T.BOARD]);
  shoot(wet, 'flat');
  assert.equal(wet.pots.length, 0);
  assert.ok(wet.last.some((e) => e.k === 'toowet'));

  const rolled = rigged([T.BOARD]);
  rolled.heat = 80;
  shoot(rolled, 'ball');
  assert.equal(rolled.pots.length, 0);

  const s = rigged([T.FLOOR, T.BOARD]);
  s.heat = 80;
  s.form = s.ground = 'flat';
  shoot(s, 'flat');
  const before = s.score;
  shoot(s, 'flat');
  assert.equal(s.pots.length, 1);
  assert.equal(s.pots[0].tier, 2);
  assert.equal(s.mass, 3);
  assert.ok(s.heat < 60, 'firing a pot sheds heat');
  assert.ok(s.score - before >= potValue(2, false, 1));
});

test('glaze takes a hit for you, then seals out the water', () => {
  const s = rigged([{ tile: T.FLOOR, item: 'glaze' }, T.WIRE, { tile: T.FLOOR, item: 'drop' }]);
  shoot(s, 'ball');
  assert.equal(s.glaze, true);
  shoot(s, 'ball'); // wire: the glaze shatters instead
  assert.equal(s.mass, 4);
  assert.equal(s.glaze, false);
  assert.ok(s.last.some((e) => e.k === 'shatter'));

  const a = rigged([{ tile: T.FLOOR, item: 'drop' }]);
  const b = rigged([{ tile: T.FLOOR, item: 'drop' }]);
  a.heat = b.heat = 60;
  b.glaze = true;
  shoot(a, 'ball');
  shoot(b, 'ball');
  assert.ok(b.heat > a.heat, 'glazed clay cools less');
});

test('a glazed pot is worth double', () => {
  assert.equal(potValue(2, true, 3), 2 * potValue(2, false, 3));
  assert.ok(potValue(2, false, 1) > potValue(1, false, 1));
  assert.equal(potValue(0, true, 5), 0);
});

test('quenching bone-dry clay pays, and cracks a ball but not a pancake', () => {
  const a = rigged([{ tile: T.FLOOR, item: 'drop' }]);
  a.heat = 85;
  shoot(a, 'ball');
  assert.ok(a.last.some((e) => e.k === 'quench'));
  assert.equal(a.mass, 3);
  const b = rigged([{ tile: T.FLOOR, item: 'drop' }]);
  b.heat = 85;
  b.form = b.ground = 'flat';
  shoot(b, 'flat');
  assert.ok(b.last.some((e) => e.k === 'quench'));
  assert.equal(b.mass, 4);
});

test('a commission pays out once, inside its reel', () => {
  const s = rigged([T.GAP, T.FLOOR, T.GAP, T.FLOOR, T.GAP]);
  s.commission = { id: 'bridge2', text: 'x', need: 2, ev: 'bridge', prog: 0, done: false, reel: 1 };
  shoot(s, 'flat');
  shoot(s, 'ball');
  const before = s.score;
  shoot(s, 'flat');
  assert.equal(s.commission.done, true);
  assert.equal(s.jobs, 1);
  assert.ok(s.last.some((e) => e.k === 'commission'));
  assert.ok(s.score - before >= commissionReward(1));
  shoot(s, 'ball');
  shoot(s, 'flat');
  assert.equal(s.jobs, 1);
});

test('commissions are replayable and only ask for what the reel has', () => {
  assert.deepEqual(pickCommission(9, 3), pickCommission(9, 3));
  for (let seed = 1; seed < 60; seed++) {
    assert.ok(['bridge2', 'under3', 'skim2'].includes(pickCommission(seed, 1).id));
    assert.notEqual(pickCommission(seed, 2, 'bank').id, 'bank');
    assert.notEqual(pickCommission(seed, 2).id, 'bankHot');
  }
});

test('every reel has a ware board before it ends, with floor around it', () => {
  const s = newRun(3);
  column(s, SHOTS_PER_REEL * 5);
  for (let reel = 1; reel <= 4; reel++) {
    const idx = s.cols.findIndex((c, i) => c.tile === T.BOARD && reelOf(i) === reel);
    assert.ok(idx > 0, `reel ${reel} has a board`);
    assert.equal(s.cols[idx - 1].tile, T.FLOOR);
    assert.equal(s.cols[idx + 1].tile, T.FLOOR);
  }
});

test('nothing after a puddle ever needs a leap while soggy', () => {
  for (let seed = 1; seed <= 30; seed++) {
    const s = newRun(seed);
    column(s, 400);
    s.cols.forEach((c, i) => {
      if (c.tile !== T.PUDDLE) return;
      for (const k of [1, 2]) {
        const a = s.cols[i + k];
        const b = s.cols[i + k + 1];
        assert.ok(!(a.tile === T.GAP && b.tile === T.GAP), `seed ${seed} col ${i}`);
      }
    });
  }
});

test('mass never climbs past the maximum', () => {
  const s = rigged([T.PUDDLE, { tile: T.FLOOR, item: 'scrap' }]);
  s.mass = MAX_MASS;
  shoot(s, 'ball');
  shoot(s, 'ball');
  assert.equal(s.mass, MAX_MASS);
});
