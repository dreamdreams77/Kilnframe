import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newRun, shoot, column, phaseAt, T, tierOf, comboMult, RUNWAY } from '../src/rules.js';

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
