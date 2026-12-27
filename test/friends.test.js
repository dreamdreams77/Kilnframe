import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newRun, shoot, generate, T, SHOTS_PER_REEL, OILS, SHIMS, ORIGINALS, BOW_FROM, PUG_MAX, APPLAUSE_START, hasFriend, PERFECT_HEAT } from '../src/rules.js';

function rigged(tiles) {
  const s = newRun(1);
  s.cols = [{ tile: T.FLOOR, item: null, phase0: 0 }];
  for (const t of tiles) s.cols.push({ item: null, phase0: 0, ...(typeof t === 'string' ? { tile: t } : t) });
  for (let i = 0; i < 10; i++) s.cols.push({ tile: T.FLOOR, item: null, phase0: 0 });
  return s;
}
const reelCols = (s, r) => s.cols.slice((r - 1) * SHOTS_PER_REEL, r * SHOTS_PER_REEL);

test('a campaign bench lays out the kinder way past every boss', () => {
  for (let seed = 1; seed <= 40; seed++) {
    const s = newRun(seed, { mode: 'campaign', startReel: 1 });
    generate(s, 15 * SHOTS_PER_REEL + 4);
    const count = (r, f) => reelCols(s, r).filter(f).length;
    assert.equal(count(3, (c) => c.kind === 'oil'), OILS, `seed ${seed} oil`);
    assert.equal(count(6, (c) => c.kind === 'bow'), 1, `seed ${seed} bow`);
    assert.equal(count(9, (c) => c.kind === 'maud'), 1, `seed ${seed} pot`);
    assert.equal(count(12, (c) => c.kind === 'blank'), ORIGINALS, `seed ${seed} blank moulds`);
    assert.equal(count(15, (c) => c.kind === 'shim'), SHIMS, `seed ${seed} shims`);
    // only in their own reels, never on a keepsake, and always on plain bench
    for (let i = 0; i < s.cols.length; i++) {
      const c = s.cols[i];
      if (!c.kind) continue;
      assert.equal(c.tile, T.FLOOR, `seed ${seed} col ${i}`);
      assert.ok(!c.item && !c.keep && !c.cue && !c.fall && !c.mould, `seed ${seed} col ${i} is clear`);
    }
    // the bow is Ivo's last cue card: in the last frames of night class, with no cue after it
    const bow = reelCols(s, 6).findIndex((c) => c.kind === 'bow');
    assert.ok(bow >= BOW_FROM, `seed ${seed} bow at ${bow}`);
    assert.ok(!reelCols(s, 6).slice(bow).some((c) => c.cue), `seed ${seed} cue after the bow`);
  }
});

test('no kinder ways on the shared or remixed benches', () => {
  for (const opts of [{ mode: 'campaign', daily: true }, { mode: 'encore' }, { mode: 'endless' }, { mode: 'marathon' }]) {
    const s = newRun(5, { startReel: 1, ...opts });
    generate(s, 15 * SHOTS_PER_REEL);
    assert.ok(!s.cols.some((c) => c && c.kind), JSON.stringify(opts));
  }
});

test('three oil cans rolled over as a ball win Mungo over, and it stops chasing', () => {
  const s = rigged([{ tile: T.FLOOR, kind: 'oil' }, { tile: T.FLOOR, kind: 'oil' }, { tile: T.FLOOR, kind: 'oil' }, 'floor', 'floor']);
  s.boss = { gap: 3, bites: 0 };
  shoot(s, 'flat');
  assert.equal(s.boss.oil, undefined, 'flat leaves the can');
  shoot(s, 'ball');
  shoot(s, 'ball');
  assert.equal(s.boss.oil, 2);
  assert.ok(!hasFriend(s, 'mungo'));
  // a can can't be taken twice
  const again = rigged([{ tile: T.FLOOR, kind: 'oil', took: true }]);
  again.boss = { gap: 3, bites: 0 };
  shoot(again, 'ball');
  assert.equal(again.boss.oil, undefined);
  const t = rigged([{ tile: T.FLOOR, kind: 'oil' }, { tile: T.FLOOR, kind: 'oil' }, { tile: T.FLOOR, kind: 'oil' }, 'floor', 'floor', 'floor', 'floor']);
  t.boss = { gap: 3, bites: 0 };
  for (let i = 0; i < 3; i++) shoot(t, 'ball');
  assert.ok(hasFriend(t, 'mungo'));
  assert.ok(t.last.some((e) => e.k === 'friend' && e.who === 'mungo'));
  for (let i = 0; i < 4; i++) shoot(t, null);
  assert.equal(t.boss.gap, PUG_MAX);
  assert.equal(t.boss.bites, 0);
});

test("Ivo is won over by a bow with the house behind you, and not without", () => {
  const bow = (applause, form) => {
    const s = rigged(['floor', { tile: T.FLOOR, kind: 'bow' }]);
    s.director = { applause, hits: 0, misses: 0 };
    shoot(s, 'ball');
    shoot(s, form);
    return s;
  };
  assert.ok(hasFriend(bow(APPLAUSE_START, 'flat'), 'ivo'));
  assert.ok(!hasFriend(bow(APPLAUSE_START - 1, 'flat'), 'ivo'));
  const s = bow(5, 'ball');
  assert.ok(!hasFriend(s, 'ivo'));
  assert.ok(s.last.some((e) => e.k === 'bowMiss' && e.why === 'pose'));
});

test("M.'s pot: lift it flat, carry it unhurt to a ware board, and the kiln is won over", () => {
  const s = rigged([{ tile: T.FLOOR, kind: 'maud' }, 'floor', { tile: T.BOARD }]);
  s.kiln = { pots: 0, blasts: 0 };
  s.heat = 50;
  shoot(s, 'flat');
  assert.equal(s.kiln.maud, 'carried');
  shoot(s, 'ball');
  shoot(s, 'flat');
  assert.equal(s.kiln.maud, 'fired');
  assert.ok(hasFriend(s, 'kiln'));
  // a knock on the way breaks it
  const k = rigged([{ tile: T.FLOOR, kind: 'maud' }, T.WIRE, { tile: T.BOARD }]);
  k.kiln = { pots: 0, blasts: 0 };
  k.heat = 50;
  shoot(k, 'flat');
  shoot(k, 'ball');
  assert.equal(k.kiln.maud, 'broken');
  shoot(k, 'flat');
  assert.ok(!hasFriend(k, 'kiln'));
  // and as a friend it fires perfect pots a little cooler
  const p = rigged([{ tile: T.BOARD }]);
  p.friends = ['kiln'];
  p.heat = PERFECT_HEAT - 3;
  shoot(p, 'flat');
  assert.ok(p.pots[0].perfect);
});

test('three blank moulds given three different shapes win the caster over, and it spares you after', () => {
  const s = rigged([{ tile: T.FLOOR, kind: 'blank' }, { tile: T.FLOOR, kind: 'blank' }, { tile: T.FLOOR, kind: 'blank' }, { tile: T.FLOOR, mould: 'ball' }]);
  s.caster = { cast: 0, missed: 0 };
  const mass = s.mass;
  shoot(s, 'flat');
  shoot(s, 'flat');
  assert.ok(s.last.some((e) => e.k === 'copy'), 'the same shape twice is only a copy');
  assert.equal(s.mass, mass, 'a blank mould never hurts');
  shoot(s, 'coil');
  assert.ok(!hasFriend(s, 'caster'));
  const t = rigged([{ tile: T.FLOOR, kind: 'blank' }, { tile: T.FLOOR, kind: 'blank' }, { tile: T.FLOOR, kind: 'blank' }, { tile: T.FLOOR, mould: 'ball' }]);
  t.caster = { cast: 0, missed: 0 };
  const m0 = t.mass;
  const max0 = t.maxMass;
  shoot(t, 'flat');
  shoot(t, 'coil');
  shoot(t, 'ball');
  assert.ok(hasFriend(t, 'caster'));
  assert.equal(t.maxMass, max0 + 1);
  assert.equal(t.mass, m0 + 1);
  shoot(t, 'flat');
  assert.equal(t.mass, m0 + 1, 'a friend lifts the mould');
  assert.equal(t.caster.missed, 0);
});

test('three shims under the shelves steady them, and the pots stop falling', () => {
  const s = rigged([{ tile: T.FLOOR, kind: 'shim' }, { tile: T.FLOOR, kind: 'shim' }, { tile: T.FLOOR, kind: 'shim' }, { tile: T.FLOOR, fall: true }]);
  s.gallery = { saved: 0, smashed: 0 };
  shoot(s, 'coil');
  shoot(s, 'coil');
  shoot(s, 'coil');
  assert.ok(hasFriend(s, 'town'));
  const mass = s.mass;
  shoot(s, 'ball');
  assert.equal(s.mass, mass);
  assert.equal(s.gallery.smashed, 0);
});

test('friends help in later reels: Mungo with clay as an act begins, Ivo with a film can at each finale', () => {
  const s = newRun(3, { mode: 'campaign', startReel: 1 });
  s.friends = ['mungo', 'ivo'];
  s.mass = s.maxMass - 1;
  s.cans = 0;
  let got = [];
  while (s.alive && s.step < 9 * SHOTS_PER_REEL - 1) {
    s.mass = s.maxMass - 1;
    s.heat = 30;
    s.cans = 0;
    const ev = shoot(s, null);
    got = got.concat(ev.filter((e) => e.k === 'friendHelp').map((e) => e.who + (Math.floor(s.step / SHOTS_PER_REEL) + 1)));
  }
  assert.ok(got.includes('mungo4') && got.includes('mungo7'), got.join());
  assert.ok(got.includes('ivo3') && got.includes('ivo6') && got.includes('ivo9'), got.join());
});

test('an old take with no friends list still plays', () => {
  const s = rigged([{ tile: T.FLOOR, kind: 'oil' }, { tile: T.BOARD }]);
  delete s.friends;
  s.boss = { gap: 3, bites: 0 };
  shoot(s, 'ball');
  shoot(s, 'flat');
  assert.ok(s.alive);
});
