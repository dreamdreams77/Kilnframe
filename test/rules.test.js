import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ACTS,
  actOf,
  castBonus,
  mouldAt,
  hasGallery,
  COIL_HEAT,
  FORMS,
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
  trimLow,
  perkOffer,
  takePerk,
  PERKS,
  wagesFor,
  gradeReel,
  isFinale,
  CAMPAIGN_REELS,
  PUG_START,
  shutterFor,
  streakOf,
  conditionFor,
  finaleKind,
  hasDirector,
  APPLAUSE_START,
  APPLAUSE_MAX,
  PERFECT_HEAT,
  blastAt,
  KILN_NEED,
  REHEARSAL,
  benchCode,
  parseBench,
  EDIT_TILES,
  PHASE2_AT,
  lateIn,
  DARES,
  dareOffer,
  takeDare,
  darePay,
  FAMILIES,
  familyOf,
  hasSet,
  streakStep,
  hasCaster,
  hasPugmill,
  BODIES,
  snapshot,
  restore,
  CAN_MAX,
  canPay,
  streakBonus,
  UPGRADES,
  bossesOf,
  weekKey,
  weeklyBench,
  BENCH_MAX,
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
  const phase = (n) => phaseAt(ahead(n), s.step + n);
  if (s.air > 0) {
    // pre-pick the shape to land in
    const n = s.air + 1;
    const c = ahead(n);
    if (c.tile === T.WHEEL && wheelSpinning(phase(n))) return 'ball';
    if (c.tile === T.POLE || c.tile === T.SLOT) return 'coil';
    if (c.mould && s.caster) return c.mould;
    return 'flat';
  }
  const c1 = ahead(1);
  const c2 = ahead(2);
  const c3 = ahead(3);
  const safeLeap = () =>
    c2.tile !== T.WIRE &&
    c2.tile !== T.TRIM &&
    c2.tile !== T.POLE &&
    c3.tile !== T.GAP &&
    c3.tile !== T.TRIM &&
    !(s.caster && ((c1.mould && c1.mould !== 'spring') || (c2.mould && c2.mould !== 'spring') || c3.mould === 'spring')) &&
    !(s.gallery && (c1.fall || c2.fall)) &&
    s.soggy === 0;
  if (s.caster && c1.mould) return c1.mould;
  if (s.gallery && c1.fall) return 'flat';
  if (c1.tile === T.POLE || c1.tile === T.SLOT) return 'coil';
  if (c1.tile === T.VAT) return 'flat';
  if (c1.tile === T.GAP && c2.tile === T.GAP) return 'spring';
  if (c1.tile === T.BEETLE && !c1.dead) return 'spring';
  if (c1.tile === T.TRIM) return trimLow(phase(1)) ? 'spring' : 'flat';
  if (c1.tile === T.WHEEL && wheelSpinning(phase(1))) return 'ball';
  if (c1.tile === T.GAP || c1.tile === T.WIRE || c1.tile === T.PRESS) return 'flat';
  if (c1.tile === T.VENT && phase(1) === 2 && safeLeap()) return 'spring';
  if (c1.tile === T.PLATE && !c1.item && safeLeap() && s.heat > 30 && s.heat < 75) return 'spring';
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
    // the bot ignores water, so it eventually gets fired (or, deep in the
    // campaign, cracks itself apart riding bone-dry); it must never crumble early
    assert.ok(n >= 100 && (s.cause !== 'crumbled' || n >= 240), `seed ${seed} ended at shot ${n} (${s.cause})`);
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

// ------------------------------------------------------------------ third take

test('an ember beetle burns a lump on the ground, is cleared in the air, and squished from above', () => {
  const a = rigged([T.BEETLE]);
  shoot(a, 'ball');
  assert.equal(a.mass, 3);
  assert.ok(a.last.some((e) => e.k === 'burn'));
  assert.ok(a.heat > 10, 'a burn adds heat');

  const b = rigged([T.BEETLE]);
  shoot(b, 'flat');
  assert.equal(b.mass, 3, 'pancakes get burnt too');

  const c = rigged([T.BEETLE, T.FLOOR, T.FLOOR]);
  shoot(c, 'spring'); // over the beetle
  assert.ok(c.last.some((e) => e.k === 'hop'));
  assert.equal(c.mass, 4);

  const d = rigged([T.FLOOR, T.FLOOR, T.BEETLE, T.FLOOR]);
  shoot(d, 'spring');
  shoot(d, 'ball');
  shoot(d, null); // comes down right on it
  assert.ok(d.last.some((e) => e.k === 'squish'));
  assert.equal(d.cols[3].dead, true);
  assert.equal(d.squished, 1);
  assert.equal(d.mass, 4);
});

test('a trimming arm sweeps low (leap it) and high (go flat) on alternate frames', () => {
  // phase0 1 -> low (0) on shot 1; phase0 0 -> high (1) on shot 1
  const low = { tile: T.TRIM, phase0: 1 };
  const high = { tile: T.TRIM, phase0: 0 };
  assert.ok(trimLow(phaseAt(low, 1)));
  assert.ok(!trimLow(phaseAt(high, 1)));

  const a = rigged([low]);
  shoot(a, 'flat');
  assert.equal(a.mass, 3, 'a low sweep catches a pancake');
  const b = rigged([low, T.FLOOR, T.FLOOR]);
  shoot(b, 'spring');
  assert.equal(b.mass, 4);
  assert.ok(b.last.some((e) => e.k === 'vault'));

  const c = rigged([high]);
  shoot(c, 'flat');
  assert.equal(c.mass, 4);
  assert.ok(c.last.some((e) => e.k === 'duck'));
  const d = rigged([high]);
  shoot(d, 'spring');
  assert.equal(d.mass, 3, 'a high sweep catches a jumper');
  const e = rigged([high]);
  shoot(e, 'ball');
  assert.equal(e.mass, 3);
});

test('the pugmill grinds closer, lunges at mistakes and bites when it catches up', () => {
  const s = rigged(Array(12).fill(T.FLOOR));
  s.boss = { gap: PUG_START, bites: 0 };
  shoot(s, 'ball');
  assert.ok(s.boss.gap < PUG_START, 'it grinds forward on its own');
  const g = s.boss.gap;
  shoot(s, null);
  assert.ok(g - s.boss.gap >= 1, 'letting the shutter fire lets it lunge');

  const t = rigged([T.WIRE, T.WIRE]);
  t.boss = { gap: 1.5, bites: 0 };
  shoot(t, 'ball'); // sliced: it lunges and bites
  assert.ok(t.last.some((e) => e.k === 'bite'));
  assert.equal(t.mass, 4 - 1 - 2);
  assert.equal(t.boss.bites, 1);
  assert.ok(t.boss.gap > 3, 'it backs off after a bite');

  const u = rigged([T.WIRE]);
  u.boss = { gap: 3, bites: 0 };
  shoot(u, 'flat'); // a slide under the wire shoves it back
  assert.ok(u.boss.gap > 3 - 0.5);
});

test('every third reel is a finale with the pugmill, and outrunning it pays', () => {
  assert.ok(isFinale(3) && isFinale(6) && isFinale(9));
  assert.ok(!isFinale(1) && !isFinale(4));
  const s = newRun(5, { startReel: 3 });
  assert.ok(s.boss, 'a finale starts with the pugmill');
  const t = newRun(5, { startReel: 2 });
  assert.equal(t.boss, null);
  // fake the last frame of reel 3
  const r = rigged([T.FLOOR, T.FLOOR]);
  r.step = r.pos = 3 * SHOTS_PER_REEL - 1;
  r.cols = Array.from({ length: r.pos + 10 }, () => ({ tile: T.FLOOR, item: null, phase0: 0 }));
  r.boss = { gap: 5, bites: 0 };
  shoot(r, 'ball');
  assert.ok(r.last.some((e) => e.k === 'escape' && e.clean));
  assert.equal(r.boss, null);
  assert.equal(r.escapes, 1);
});

test('the campaign wraps after the last reel; overtime keeps going', () => {
  const end = (mode) => {
    const s = newRun(8, { mode });
    s.step = s.pos = CAMPAIGN_REELS * SHOTS_PER_REEL - 1;
    s.cols = Array.from({ length: s.pos + 10 }, () => ({ tile: T.FLOOR, item: null, phase0: 0 }));
    s.boss = null;
    shoot(s, 'ball');
    return s;
  };
  const c = end('campaign');
  assert.equal(c.won, true);
  assert.equal(c.alive, false);
  assert.equal(c.cause, 'wrapped');
  const e = end('endless');
  assert.equal(e.alive, true);
  assert.ok(e.last.some((x) => x.k === 'reel' && x.reel === CAMPAIGN_REELS + 1));
});

test('each reel gets a grade, and every reel owes a tool draft', () => {
  assert.equal(gradeReel({ hurts: 0, autos: 0 }, true), 'S');
  assert.equal(gradeReel({ hurts: 0, autos: 9 }, true), 'A');
  assert.equal(gradeReel({ hurts: 2, autos: 0 }, false), 'B');
  assert.equal(gradeReel({ hurts: 5, autos: 0 }, false), 'C');
  const s = newRun(4);
  s.step = s.pos = SHOTS_PER_REEL - 1;
  s.cols = Array.from({ length: s.pos + 10 }, () => ({ tile: T.FLOOR, item: null, phase0: 0 }));
  shoot(s, 'ball');
  assert.ok(s.last.some((e) => e.k === 'grade' && e.reel === 1));
  assert.equal(s.grades.length, 1);
  assert.equal(s.draftsOwed, 1);
  const offer = perkOffer(s);
  assert.equal(offer.length, 3);
  assert.equal(new Set(offer).size, 3);
  assert.deepEqual(perkOffer(s), offer, 'the same draft for the same take');
  assert.notDeepEqual(perkOffer(s, 1), offer, 'a second opinion redraws');
  assert.ok(takePerk(s, offer[0]));
  assert.equal(s.draftsOwed, 0);
  assert.ok(!perkOffer(s).includes(offer[0]), 'never offers a tool you already carry');
  assert.ok(!takePerk(s, offer[0]), 'and never takes it twice');
});

test('studio tools bend the rules', () => {
  const a = rigged([T.GAP]);
  takePerk(a, 'apron');
  shoot(a, 'ball');
  assert.equal(a.mass, 3, 'the apron softens a fall');

  const b = rigged([T.GAP]);
  takePerk(b, 'pin');
  shoot(b, 'flat');
  assert.ok(b.last.some((e) => e.k === 'bridge' && e.pts === 100));

  const c = rigged([T.FLOOR, T.FLOOR, T.FLOOR]);
  c.heat = 85;
  takePerk(c, 'knees');
  shoot(c, 'spring');
  assert.equal(c.mass, 4, 'a coil spring stops a bone-dry leap cracking');

  const d = rigged([]);
  takePerk(d, 'spare');
  assert.equal(d.mass, 5);
  assert.equal(d.maxMass, MAX_MASS + 1);

  const e = rigged([]);
  const base = shutterFor(e);
  takePerk(e, 'steady');
  assert.ok(shutterFor(e) > base);

  const f = rigged([]);
  f.clean = 6;
  assert.equal(streakOf(f), 1);
  takePerk(f, 'metronome');
  assert.equal(streakOf(f), 2);

  const g = rigged([T.BEETLE]);
  takePerk(g, 'mallet');
  shoot(g, 'flat');
  assert.equal(g.mass, 4, 'beetles scuttle past a pancake with the mallet');

  const h = rigged([]);
  takePerk(h, 'glazer');
  assert.equal(h.glaze, true);
  assert.equal(PERKS.length, new Set(PERKS.map((p) => p.id)).size);
});

test('shop upgrades shape a new take', () => {
  const s = newRun(2, { upg: { clay: 2, film: 1, cool: 1, kit: 1, box: 1, redo: 1 } });
  assert.equal(s.mass, 6);
  assert.equal(s.heat, 0);
  assert.equal(s.glaze, true);
  assert.equal(s.draftSize, 4);
  assert.equal(s.rerolls, 1);
  assert.ok(shutterFor(s) > shutterFor(newRun(2)));
  assert.equal(perkOffer(s).length, 4);
});

test('starting at a later act lays fresh runway there and owes tools for the acts skipped', () => {
  const s = newRun(11, { startReel: 4 });
  assert.equal(reelOf(s.step), 4);
  for (let i = 0; i < RUNWAY; i++) assert.equal(column(s, s.pos + i).tile, T.FLOOR);
  assert.equal(s.draftsOwed, 2);
  assert.equal(newRun(11, { startReel: 7 }).draftsOwed, 4);
  shoot(s, 'ball');
  assert.ok(s.alive);
});

test('a sponge cools a lot without ever shocking the clay', () => {
  const s = rigged([{ tile: T.FLOOR, item: 'sponge' }]);
  s.heat = 90;
  shoot(s, 'ball');
  assert.ok(s.last.some((e) => e.k === 'sponge'));
  assert.equal(s.mass, 4);
  assert.ok(s.heat < 50);
});

test('wages grow with the score, jobs, pots and finales', () => {
  const s = newRun(1);
  assert.equal(wagesFor(s), 0);
  s.score = 5000;
  s.jobs = 2;
  s.pots.push({ tier: 2 });
  s.escapes = 1;
  assert.equal(wagesFor(s), 11 + 4 + 1 + 6);
  s.won = true;
  assert.ok(wagesFor(s) > 22);
  assert.ok(wagesFor(s, { jar: 1 }) > wagesFor(s), 'the coin jar pays more');
  s.score = 100000;
  assert.ok(wagesFor(s) < 120, 'a huge score does not flood the shop');
});

test('the new hazards never leave a leap without somewhere to land', () => {
  for (let seed = 1; seed <= 30; seed++) {
    const s = newRun(seed, { mode: 'endless' });
    column(s, SHOTS_PER_REEL * 10);
    s.cols.forEach((c, i) => {
      if (c.tile !== T.BEETLE && c.tile !== T.TRIM) return;
      assert.equal(s.cols[i + 1].tile, T.FLOOR, `seed ${seed} col ${i}`);
      assert.equal(s.cols[i + 2].tile, T.FLOOR, `seed ${seed} col ${i}`);
    });
  }
});

// ------------------------------------------------------------------ fourth take

test('conditions: none on reel 1 or a finale, replayable, and most reels get one', () => {
  let got = 0;
  for (let seed = 1; seed <= 50; seed++) {
    assert.equal(conditionFor(seed, 1), null);
    assert.equal(conditionFor(seed, 3), null);
    assert.equal(conditionFor(seed, 6), null);
    assert.equal(conditionFor(seed, 4), conditionFor(seed, 4));
    if (conditionFor(seed, 2)) got++;
  }
  assert.ok(got > 25 && got < 50);
});

test('a rush job pays more but shoots faster; a critic tuts at every hit', () => {
  const calm = rigged([T.FLOOR]);
  const rush = rigged([T.FLOOR]);
  rush.cond = 'rush';
  assert.ok(shutterFor(rush) < shutterFor(calm));
  shoot(calm, 'ball');
  shoot(rush, 'ball');
  assert.ok(rush.score > calm.score);

  const c = rigged([T.FLOOR, T.WIRE]);
  c.cond = 'critic';
  shoot(c, 'ball');
  const before = c.score;
  shoot(c, 'ball');
  assert.ok(c.last.some((e) => e.k === 'tut'));
  assert.ok(c.score < before + 30);
});

test('humid air cools more; a draught cools the kiln but cheapens pots', () => {
  const a = rigged([{ tile: T.FLOOR, item: 'drop' }]);
  const b = rigged([{ tile: T.FLOOR, item: 'drop' }]);
  a.heat = b.heat = 60;
  b.cond = 'humid';
  shoot(a, 'ball');
  shoot(b, 'ball');
  assert.ok(b.heat < a.heat);

  const pot = (cond) => {
    const s = rigged([T.BOARD]);
    s.heat = 80;
    s.cond = cond;
    s.form = s.ground = 'flat';
    shoot(s, 'flat');
    return s.last.find((e) => e.k === 'bank').pts;
  };
  assert.ok(pot('draught') < pot(null));
  assert.ok(pot('heatwave') > pot(null));
});

test('the finales go pugmill, director, great kiln, slip-caster, falling gallery, then round again', () => {
  assert.equal(finaleKind(3), 'pugmill');
  assert.equal(finaleKind(6), 'director');
  assert.equal(finaleKind(9), 'kiln');
  assert.equal(finaleKind(12), 'caster');
  assert.equal(finaleKind(15), 'gallery');
  assert.equal(finaleKind(18), 'pugmill');
  assert.equal(finaleKind(5), null);
  const s = newRun(3, { startReel: 6 });
  assert.ok(s.director && !s.boss);
});

test('the director pays for a hit cue and boos you off a pellet when the applause runs out', () => {
  const s = rigged([{ tile: T.FLOOR, cue: 'flat' }, { tile: T.FLOOR, cue: 'ball' }, { tile: T.FLOOR, cue: 'flat' }, { tile: T.FLOOR, cue: 'flat' }]);
  s.director = { applause: APPLAUSE_START, hits: 0, misses: 0 };
  shoot(s, 'flat');
  assert.ok(s.last.some((e) => e.k === 'cue'));
  assert.equal(s.director.applause, APPLAUSE_START + 1);
  shoot(s, 'flat'); // wanted a ball
  assert.ok(s.last.some((e) => e.k === 'miss'));
  s.director.applause = 1;
  shoot(s, 'ball'); // wanted flat: applause runs out
  assert.ok(s.last.some((e) => e.k === 'booed'));
  assert.equal(s.mass, 3);
  assert.equal(s.director.applause, 2);

  const air = rigged([T.FLOOR, { tile: T.FLOOR, cue: 'spring' }, T.FLOOR]);
  air.director = { applause: 3, hits: 0, misses: 0 };
  shoot(air, 'spring');
  shoot(air, 'ball');
  assert.ok(air.last.some((e) => e.k === 'cue' && e.pose === 'spring'), 'in the air counts as a leap');
});

test('a full house at the end of a director reel is a standing ovation', () => {
  const s = newRun(4, { startReel: 6 });
  s.step = s.pos = 6 * SHOTS_PER_REEL - 1;
  s.cols = Array.from({ length: s.pos + 10 }, () => ({ tile: T.FLOOR, item: null, phase0: 0 }));
  s.director.applause = APPLAUSE_MAX;
  shoot(s, 'ball');
  const o = s.last.find((e) => e.k === 'ovation');
  assert.ok(o && o.standing && o.pts > 0);
  assert.equal(s.ovations, 1);
  assert.equal(s.director, null);
});

test('cue cards only sit on plain floor in director reels, never on the runway', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const s = newRun(seed, { mode: 'endless' });
    column(s, SHOTS_PER_REEL * 22);
    let cues = 0;
    s.cols.forEach((c, i) => {
      if (!c.cue) return;
      cues++;
      assert.ok(hasDirector(reelOf(i)), `seed ${seed} col ${i}`);
      assert.equal(c.tile, T.FLOOR);
      assert.equal(c.item, null);
    });
    assert.ok(cues > 6, `seed ${seed} has ${cues} cues`);
  }
});

test('a perfect pot fired near the top of the heat pays half again', () => {
  const pot = (heat, perks = []) => {
    const s = rigged([T.BOARD]);
    s.heat = heat;
    perks.forEach((p) => takePerk(s, p));
    s.form = s.ground = 'flat';
    shoot(s, 'flat');
    return s.last.find((e) => e.k === 'bank');
  };
  assert.equal(pot(80).perfect, false);
  assert.equal(pot(PERFECT_HEAT + 1).perfect, true);
  assert.ok(pot(PERFECT_HEAT + 1).pts > pot(80).pts);
  assert.equal(pot(84, ['gloves']).perfect, true, 'kiln gloves widen the window');
});

test('three different bonuses inside six frames make a flourish', () => {
  const s = rigged([T.WIRE, T.GAP, T.FLOOR, { tile: T.PRESS, phase0: 1 }]);
  shoot(s, 'flat'); // under
  shoot(s, 'flat'); // bridge
  shoot(s, 'ball');
  shoot(s, 'flat'); // stamped
  assert.ok(s.last.some((e) => e.k === 'flourish'));
  assert.equal(s.flourishes, 1);
  const t = rigged([T.WIRE, T.WIRE, T.WIRE]);
  shoot(t, 'flat');
  shoot(t, 'flat');
  shoot(t, 'flat');
  assert.equal(t.flourishes, 0, 'the same trick three times is not a flourish');
});

test('the clay cushion soaks one hit a reel; the megaphone keeps the applause', () => {
  const s = rigged([T.WIRE, T.WIRE]);
  takePerk(s, 'cushion');
  shoot(s, 'ball');
  assert.equal(s.mass, 4);
  shoot(s, 'ball');
  assert.equal(s.mass, 3);

  const m = rigged([{ tile: T.FLOOR, cue: 'flat' }]);
  m.director = { applause: 3, hits: 0, misses: 0 };
  takePerk(m, 'megaphone');
  shoot(m, 'ball');
  assert.equal(m.director.applause, 3);
});

// ------------------------------------------------------------------ fifth take

test('the great kiln blasts every sixth frame: flat braces, airborne rides it, a ball gets scorched', () => {
  const at = (form) => {
    const s = rigged(Array(12).fill(T.FLOOR));
    s.kiln = { pots: 0, blasts: 0 };
    s.step = s.pos = 0;
    s.step = 5; // the next shot lands on a blast frame
    s.pos = 0;
    assert.ok(blastAt(6));
    if (form === 'air') {
      s.step = 4;
      shoot(s, 'spring');
    }
    shoot(s, form === 'air' ? 'ball' : form);
    return s;
  };
  const ball = at('ball');
  assert.ok(ball.last.some((e) => e.k === 'blast'));
  assert.equal(ball.mass, 3);
  const flat = at('flat');
  assert.ok(flat.last.some((e) => e.k === 'brace'));
  assert.equal(flat.mass, 4);
  const air = at('air');
  assert.ok(air.last.some((e) => e.k === 'updraft'));
  assert.equal(air.mass, 4);
});

test('the kiln finale brings extra ware boards and pays for the great firing', () => {
  const s = newRun(9, { startReel: 7 });
  column(s, SHOTS_PER_REEL * 9);
  const boards = s.cols.filter((c, i) => c.tile === T.BOARD && reelOf(i) === 9).length;
  assert.ok(boards >= KILN_NEED, `reel 9 has ${boards} boards`);

  const r = newRun(9, { startReel: 9 });
  assert.ok(r.kiln);
  r.step = r.pos = 9 * SHOTS_PER_REEL - 1;
  r.cols = Array.from({ length: r.pos + 10 }, () => ({ tile: T.FLOOR, item: null, phase0: 0 }));
  r.kiln.pots = KILN_NEED;
  shoot(r, 'flat');
  const f = r.last.find((e) => e.k === 'firing');
  assert.ok(f && f.success && f.pts > 0);
  assert.equal(r.firings, 1);
  assert.ok(r.last.some((e) => e.k === 'reel' && e.reel === 10), 'Act IV follows');
});

test('the rehearsal costs nothing and winds the film back to the lesson', () => {
  const s = newRun(1, { mode: 'rehearsal' });
  assert.equal(s.commission, null);
  const wire = s.start + 3 + REHEARSAL.findIndex((c) => c.tile === T.WIRE);
  while (s.pos < wire - 1) shoot(s, 'ball');
  shoot(s, 'ball'); // into the wire
  assert.ok(s.last.some((e) => e.k === 'rewind'));
  assert.equal(s.mass, 4, 'nothing lost');
  assert.ok(s.pos < wire);
  while (s.pos < wire - 1) shoot(s, 'ball');
  shoot(s, 'flat');
  assert.ok(s.last.some((e) => e.k === 'under'));
});

test('a careful player finishes the rehearsal', () => {
  const s = newRun(1, { mode: 'rehearsal' });
  let n = 0;
  while (s.alive && n < 400) {
    shoot(s, bot(s), 0.5);
    n++;
  }
  assert.equal(s.cause, 'rehearsed');
  assert.equal(wagesFor(s), 0);
});

test('bench codes round-trip, and junk is refused', () => {
  const cols = [
    { tile: T.FLOOR, item: 'drop', phase0: 0 },
    { tile: T.PRESS, item: null, phase0: 2 },
    { tile: T.GAP, item: null, phase0: 0 },
    { tile: T.TRIM, item: null, phase0: 1 },
    { tile: T.PLATE, item: 'drop', phase0: 0 },
    { tile: T.BEETLE, item: null, phase0: 0 },
  ];
  const code = benchCode(cols);
  assert.match(code, /^KF1-/);
  assert.deepEqual(parseBench(code), cols);
  assert.equal(parseBench('hello'), null);
  assert.equal(parseBench('KF1-R9'), null, 'a press only has four poses');
  assert.equal(parseBench('KF1-Wd'), null, 'nothing sits on a wire');
  assert.equal(parseBench('KF1-' + 'F'.repeat(80)), null, 'too long');
  assert.equal(EDIT_TILES.length, 16);
  assert.deepEqual(parseBench('KF1-FOFL'), [{ tile: T.FLOOR, item: null, phase0: 0 }, { tile: T.POLE, item: null, phase0: 0 }, { tile: T.FLOOR, item: null, phase0: 0 }, { tile: T.SLOT, item: null, phase0: 0 }]);
});

test('a custom bench plays between a runway and a finish line', () => {
  const bench = parseBench('KF1-FGFFWFF');
  const s = newRun(3, { mode: 'custom', bench });
  assert.equal(column(s, s.pos + RUNWAY + 1).tile, T.GAP);
  let n = 0;
  while (s.alive && n < 100) {
    shoot(s, bot(s), 0.5);
    n++;
  }
  assert.equal(s.cause, 'cleared');
  assert.equal(s.won, true);
});

test('the apprentice owes a free tool at the start of a take', () => {
  assert.equal(newRun(2, { upg: { apprentice: 1 } }).draftsOwed, 1);
  assert.equal(newRun(2).draftsOwed, 0);
});

// ------------------------------------------------------------------ seventh take: the coil

test('the coil is the fourth shape', () => {
  assert.deepEqual(FORMS, ['ball', 'flat', 'spring', 'coil']);
  const s = rigged([T.FLOOR]);
  shoot(s, 'coil');
  assert.equal(s.form, 'coil');
  assert.ok(s.last.some((e) => e.k === 'morph' && e.to === 'coil'));
});

test('only a coil gets past a drying post, by wrapping round it', () => {
  const a = rigged([T.POLE]);
  shoot(a, 'coil');
  assert.equal(a.mass, 4);
  assert.ok(a.last.some((e) => e.k === 'wrap' && e.pts === 60));
  for (const pick of ['ball', 'flat']) {
    const b = rigged([T.POLE]);
    shoot(b, pick);
    assert.equal(b.mass, 3, pick);
    assert.ok(b.last.some((e) => e.k === 'bonk'));
  }
  // a post is too tall to leap
  const c = rigged([T.FLOOR, T.POLE, T.FLOOR]);
  shoot(c, 'spring');
  shoot(c, null);
  assert.equal(c.mass, 3);
  assert.ok(c.last.some((e) => e.k === 'bonk' && e.air));
});

test('a brick slot is threaded as a coil or leapt', () => {
  const a = rigged([T.SLOT]);
  shoot(a, 'coil');
  assert.ok(a.last.some((e) => e.k === 'thread'));
  assert.equal(a.mass, 4);
  const b = rigged([T.FLOOR, T.SLOT, T.FLOOR]);
  shoot(b, 'spring');
  shoot(b, null);
  assert.equal(b.mass, 4);
  assert.ok(b.last.some((e) => e.k === 'clear'));
  const c = rigged([T.SLOT]);
  shoot(c, 'ball');
  assert.equal(c.mass, 3);
});

test('a coil stretches over a gap up to two wide, but not three', () => {
  const a = rigged([T.GAP, T.GAP, T.FLOOR]);
  shoot(a, 'coil');
  shoot(a, 'coil');
  assert.equal(a.mass, 4);
  assert.ok(a.last.some((e) => e.k === 'stretch'));
  const b = rigged([T.GAP, T.GAP, T.GAP, T.FLOOR]);
  shoot(b, 'coil');
  assert.ok(b.last.some((e) => e.k === 'fall'));
});

test('a coil slips under wires and high sweeps, and skims slip without going soggy', () => {
  const a = rigged([T.WIRE, { tile: T.TRIM, phase0: 1 }, T.PUDDLE]);
  shoot(a, 'coil');
  shoot(a, 'coil');
  shoot(a, 'coil');
  assert.equal(a.mass, 4);
  assert.equal(a.soggy, 0);
  assert.ok(a.last.some((e) => e.k === 'slither'));
  // a press coming down catches a coil, but only takes one pellet
  const b = rigged([{ tile: T.PRESS, phase0: 1 }]);
  shoot(b, 'coil');
  assert.equal(b.mass, 3);
});

test('thin clay dries fast: staying coiled adds heat every frame', () => {
  const a = rigged([T.FLOOR, T.FLOOR, T.FLOOR]);
  const b = rigged([T.FLOOR, T.FLOOR, T.FLOOR]);
  for (let i = 0; i < 3; i++) {
    shoot(a, 'coil');
    shoot(b, 'ball');
  }
  assert.ok(Math.abs(a.heat - b.heat - 3 * COIL_HEAT) < 1e-9);
});

test('a bone-dry coil does not crack when quenched', () => {
  const s = rigged([{ tile: T.FLOOR, item: 'drop' }]);
  s.heat = 80;
  s.form = s.ground = 'coil';
  shoot(s, 'coil');
  assert.equal(s.mass, 4);
  assert.ok(s.last.some((e) => e.k === 'quench'));
});

test('rope work fills a reel with posts and slots and pays double for coil moves', () => {
  let seed = 1;
  while (conditionFor(seed, 2) !== 'ropework') seed++;
  const s = newRun(seed);
  column(s, 2 * SHOTS_PER_REEL);
  const posts = s.cols.slice(SHOTS_PER_REEL, 2 * SHOTS_PER_REEL).filter((c) => c.tile === T.POLE || c.tile === T.SLOT).length;
  assert.ok(posts >= 3, `only ${posts} posts and slots`);
  const r = rigged([T.POLE]);
  r.cond = 'ropework';
  shoot(r, 'coil');
  assert.ok(r.last.some((e) => e.k === 'wrap' && e.pts === 120));
});

test('the slower shutter setting stretches the wait', () => {
  const a = newRun(3);
  const b = newRun(3, { slow: 1.5 });
  assert.ok(Math.abs(shutterFor(b) - 1.5 * shutterFor(a)) < 1e-9);
});

// ------------------------------------------------------------------ eighth take: cleanup

test("every reel's job can be done on the bench it comes with", async () => {
  const { jobFor } = await import('../src/rules.js');
  const count = {
    under3: (c) => c.tile === T.WIRE,
    stamp2: (c, i) => c.tile === T.PRESS && phaseAt(c, i) === 2,
    center2: (c, i) => c.tile === T.WHEEL && wheelSpinning(phaseAt(c, i)),
    skim2: (c) => c.tile === T.PUDDLE,
    squish2: (c) => c.tile === T.BEETLE,
    trim3: (c) => c.tile === T.TRIM,
    wrap2: (c) => c.tile === T.POLE,
    dip2: (c) => c.tile === T.VAT,
    pose3: (c) => c.tile === T.SPOT,
  };
  for (let seed = 1; seed <= 80; seed++) {
    for (const startReel of [1, 4, 7, 10, 13]) {
      const s = newRun(seed, { startReel });
      column(s, 15 * SHOTS_PER_REEL + 2);
      for (let reel = startReel; reel <= 15; reel++) {
        const job = jobFor(s, reel);
        if (!count[job.id]) continue;
        let n = 0;
        for (let i = (reel - 1) * SHOTS_PER_REEL; i < reel * SHOTS_PER_REEL; i++) if (count[job.id](s.cols[i], i)) n++;
        assert.ok(n >= job.need, `seed ${seed} from ${startReel}: reel ${reel} job ${job.id} has ${n} of ${job.need}`);
      }
      if (startReel === 1) {
        // the job chain the generator follows is the one the take really sets
        assert.equal(s.commission.id, jobFor(s, 1).id);
      }
    }
  }
});

test('the great kiln still gets enough ware boards', () => {
  for (let seed = 1; seed <= 80; seed++) {
    const s = newRun(seed, { startReel: 7 });
    column(s, 9 * SHOTS_PER_REEL + 2);
    const boards = s.cols.slice(8 * SHOTS_PER_REEL, 9 * SHOTS_PER_REEL).filter((c) => c.tile === T.BOARD).length;
    assert.ok(boards >= KILN_NEED + 1, `seed ${seed}: ${boards} boards`);
  }
});

// ------------------------------------------------------------------ ninth take: Acts IV and V

test('five acts of three reels, and the campaign now wraps after reel 15', () => {
  assert.equal(ACTS.length, 5);
  assert.equal(CAMPAIGN_REELS, 15);
  assert.deepEqual(ACTS.map((a) => a.start), [1, 4, 7, 10, 13]);
  assert.equal(actOf(12), 4);
  assert.equal(actOf(15), 5);
  const s = newRun(4, { startReel: 15 });
  assert.ok(s.gallery);
  s.cols = Array.from({ length: 15 * SHOTS_PER_REEL + 10 }, () => ({ tile: T.FLOOR, item: null, phase0: 0 }));
  s.step = s.pos = 15 * SHOTS_PER_REEL - 1;
  shoot(s, 'ball');
  assert.equal(s.won, true);
  assert.equal(s.cause, 'wrapped');
});

test('a dipping vat: a ball comes out glazed, flat floats, a coil sinks, a leap clears it', () => {
  const a = rigged([T.VAT]);
  a.heat = 40;
  shoot(a, 'ball');
  assert.equal(a.glaze, true);
  assert.ok(a.last.some((e) => e.k === 'dip'));
  const b = rigged([T.VAT]);
  shoot(b, 'flat');
  assert.ok(b.last.some((e) => e.k === 'float'));
  assert.equal(b.mass, 4);
  const c = rigged([T.VAT]);
  shoot(c, 'coil');
  assert.equal(c.mass, 3);
  assert.ok(c.last.some((e) => e.k === 'sunk'));
  const d = rigged([T.FLOOR, T.VAT, T.FLOOR]);
  shoot(d, 'spring');
  shoot(d, null);
  assert.equal(d.mass, 4);
});

test('a spotlight pays well for a pose you have not struck in the last three', () => {
  const s = rigged([T.SPOT, T.SPOT, T.SPOT, T.SPOT]);
  shoot(s, 'ball');
  assert.ok(s.last.some((e) => e.k === 'pose' && e.fresh && e.pts === 60));
  shoot(s, 'flat');
  assert.ok(s.last.some((e) => e.k === 'pose' && e.fresh));
  shoot(s, 'flat');
  assert.ok(s.last.some((e) => e.k === 'pose' && !e.fresh && e.pts === 15));
  shoot(s, 'coil');
  assert.ok(s.last.some((e) => e.k === 'pose' && e.fresh));
});

test("the slip-caster: be the shape in the mould, or lose a pellet; a clean reel pays big", () => {
  const s = rigged([{ tile: T.FLOOR, mould: 'coil' }, { tile: T.FLOOR, mould: 'ball' }]);
  s.caster = { cast: 0, missed: 0 };
  shoot(s, 'coil');
  assert.ok(s.last.some((e) => e.k === 'cast'));
  shoot(s, 'flat');
  assert.ok(s.last.some((e) => e.k === 'moulded' && e.want === 'ball'));
  assert.equal(s.mass, 3);
  // a whole reel with no misses
  const r = newRun(5, { startReel: 12 });
  assert.ok(r.caster);
  r.cols = Array.from({ length: 12 * SHOTS_PER_REEL + 10 }, () => ({ tile: T.FLOOR, item: null, phase0: 0 }));
  r.step = r.pos = 12 * SHOTS_PER_REEL - 1;
  shoot(r, 'ball');
  const e = r.last.find((x) => x.k === 'castEnd');
  assert.ok(e && e.pts === castBonus(12, 0) && e.pts > 0);
  assert.equal(r.perfectCasts, 1);
});

test("the slip-caster's moulds come every fourth frame, in a shape that can get through the bench there", () => {
  for (let seed = 1; seed <= 60; seed++) {
    const s = newRun(seed, { startReel: 10 });
    column(s, 12 * SHOTS_PER_REEL + 4);
    let moulds = 0;
    for (let i = 11 * SHOTS_PER_REEL; i < 12 * SHOTS_PER_REEL; i++) {
      const c = s.cols[i];
      if (!c.mould) continue;
      moulds++;
      assert.ok(mouldAt(i), `seed ${seed} col ${i}`);
      if (c.mould === 'spring') {
        for (const k of [i - 1, i + 1, i + 2]) assert.equal(s.cols[k].tile, T.FLOOR, `a leap mould at ${i} needs plain bench around it`);
      }
      if (c.tile === T.WIRE) assert.notEqual(c.mould, 'ball');
      if (c.tile === T.POLE) assert.equal(c.mould, 'coil');
    }
    assert.ok(moulds >= 9, `seed ${seed} has ${moulds} moulds`);
    // and none outside its reel
    assert.ok(!s.cols.slice(0, 11 * SHOTS_PER_REEL).some((c) => c.mould));
  }
});

test('the falling gallery: flat catches a pot, a coil slips aside, anything else gets hit', () => {
  const s = rigged([{ tile: T.FLOOR, fall: true }, { tile: T.FLOOR, fall: true }, { tile: T.FLOOR, fall: true }]);
  s.gallery = { saved: 0, smashed: 0 };
  shoot(s, 'flat');
  assert.ok(s.last.some((e) => e.k === 'catch'));
  shoot(s, 'coil');
  assert.ok(s.last.some((e) => e.k === 'dodge'));
  assert.equal(s.mass, 4);
  shoot(s, 'ball');
  assert.ok(s.last.some((e) => e.k === 'smashed'));
  assert.equal(s.mass, 3);
  assert.deepEqual(s.gallery, { saved: 1, smashed: 2 });
});

test('falling pots only land on plain bench in the gallery reels', () => {
  for (let seed = 1; seed <= 30; seed++) {
    const s = newRun(seed, { startReel: 13 });
    column(s, 16 * SHOTS_PER_REEL);
    let falls = 0;
    s.cols.forEach((c, i) => {
      if (!c.fall) return;
      falls++;
      assert.ok(hasGallery(reelOf(i)));
      assert.equal(c.tile, T.FLOOR);
      assert.equal(c.item, null);
    });
    assert.ok(falls >= 6, `seed ${seed} has ${falls} falls`);
  }
});

test('Acts IV and V can be survived by a simple bot, from their own starts', () => {
  for (const startReel of [10, 13]) {
    for (let seed = 1; seed <= 20; seed++) {
      const s = newRun(seed, { startReel });
      s.draftsOwed = 0;
      let n = 0;
      while (s.alive && n < 140) {
        shoot(s, bot(s), 0.5);
        n++;
      }
      assert.ok(n >= 96 || s.cause !== 'crumbled', `act from reel ${startReel}, seed ${seed}: crumbled at shot ${n}`);
    }
  }
});

test('old bench codes still read, and the new tiles have codes', () => {
  assert.deepEqual(
    parseBench('KF1-FQZ').map((c) => c.tile),
    [T.FLOOR, T.VAT, T.SPOT],
  );
  assert.ok(parseBench('KF1-FFWFFGFFUFFFR2FFFEFFFFH1FFFB'));
});


// ------------------------------------------------------------ tenth take: the last stretch, dares, tool families

const plainCols = (n) => Array.from({ length: n }, () => ({ tile: T.FLOOR, item: null, phase0: 0 }));

test('the last stretch: moulds every third frame and blasts every fourth in a finale reel\'s last third', () => {
  const moulds = [];
  const blasts = [];
  for (let f = 0; f < SHOTS_PER_REEL; f++) {
    if (mouldAt(11 * SHOTS_PER_REEL + f)) moulds.push(f);
    if (blastAt(8 * SHOTS_PER_REEL + f)) blasts.push(f);
  }
  assert.deepEqual(moulds, [4, 8, 12, 16, 20, 24, 28, 33, 36, 39, 42, 45]);
  assert.deepEqual(blasts, [6, 12, 18, 24, 30, 32, 36, 40, 44]);
  assert.ok(!lateIn(PHASE2_AT - 1) && lateIn(PHASE2_AT) && lateIn(SHOTS_PER_REEL - 1) && !lateIn(SHOTS_PER_REEL));
});

test('the boss announces the last stretch once, and only in a finale reel', () => {
  for (const reel of [3, 5, 12]) {
    const s = newRun(3, { startReel: reel });
    s.cols = plainCols(reel * SHOTS_PER_REEL + 10);
    s.step = s.pos = (reel - 1) * SHOTS_PER_REEL + PHASE2_AT - 3;
    let n = 0;
    for (let k = 0; k < 6; k++) {
      shoot(s, 'ball');
      n += s.last.filter((e) => e.k === 'phase2').length;
    }
    assert.equal(n, isFinale(reel) ? 1 : 0, `reel ${reel}`);
  }
});

test('the last stretch crowds in more cues and falling pots, and the pugmill grinds faster', () => {
  let cueEarly = 0, cueLate = 0, fallEarly = 0, fallLate = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const s = newRun(seed, { startReel: 4 });
    column(s, 6 * SHOTS_PER_REEL + 4);
    const g = newRun(seed, { startReel: 13 });
    column(g, 15 * SHOTS_PER_REEL + 4);
    for (let f = 8; f < SHOTS_PER_REEL; f++) {
      const late = f >= PHASE2_AT;
      if (s.cols[5 * SHOTS_PER_REEL + f].cue) late ? cueLate++ : cueEarly++;
      if (g.cols[14 * SHOTS_PER_REEL + f].fall) late ? fallLate++ : fallEarly++;
    }
  }
  // the late third is 16 frames, the early part 24: compare rates
  assert.ok(cueLate / 16 > (cueEarly / 24) * 1.3, `cues ${cueEarly} early, ${cueLate} late`);
  assert.ok(fallLate / 16 > (fallEarly / 24) * 1.2, `falls ${fallEarly} early, ${fallLate} late`);
  const grind = (pos) => {
    const s = newRun(2, { startReel: 3 });
    s.cols = plainCols(4 * SHOTS_PER_REEL);
    s.step = s.pos = pos;
    s.boss.gap = 5;
    shoot(s, 'ball');
    return 5 - s.boss.gap;
  };
  assert.ok(grind(2 * SHOTS_PER_REEL + PHASE2_AT + 2) > grind(2 * SHOTS_PER_REEL + 10) * 1.4);
});

test('a dare is offered on campaign drafts, never "stay round" against the caster or the gallery', () => {
  assert.equal(dareOffer(newRun(1, { mode: 'rehearsal' })), null);
  for (let seed = 1; seed <= 80; seed++) {
    for (const reel of [2, 9, 12, 15]) {
      const s = newRun(seed, { startReel: reel });
      const id = dareOffer(s);
      assert.ok(DARES.some((d) => d.id === id));
      if (hasCaster(reel) || hasGallery(reel)) assert.notEqual(id, 'round');
    }
  }
});

// run a dare through one plain reel, with `play` choosing each shot
function dareReel(id, play, setup = () => {}) {
  const s = newRun(7, { startReel: 2 });
  s.cols = plainCols(3 * SHOTS_PER_REEL + 10);
  s.step = s.pos = SHOTS_PER_REEL;
  s.draftsOwed = 0;
  s.dare = { id, reel: 2, broken: false, pots: 0 };
  setup(s);
  const ev = [];
  while (reelOf(s.step) === 2 && s.alive) {
    shoot(s, play(s), 0.5);
    ev.push(...s.last);
  }
  return { s, ev, result: ev.find((e) => e.k === 'dare'), reel: ev.find((e) => e.k === 'reel') };
}

test('dares: keep one and it pays; break one and you miss the tool pick after the reel', () => {
  const kept = dareReel('quick', () => 'ball');
  assert.ok(kept.result.won);
  assert.equal(kept.result.pts, darePay(2, 'quick'));
  assert.ok(darePay(2, 'clean') > darePay(2, 'quick') && darePay(2, 'quick') > darePay(2, 'round'));
  assert.equal(kept.s.daresWon, 1);
  assert.equal(kept.s.draftsOwed, 1);
  // the shutter fired on its own once
  const auto = dareReel('quick', (s) => (s.pos === SHOTS_PER_REEL + 20 ? null : 'ball'));
  assert.ok(!auto.result.won);
  assert.ok(auto.ev.some((e) => e.k === 'dareBroken'));
  assert.equal(auto.s.draftsOwed, 0);
  assert.equal(auto.reel.forfeit, true);
  // going flat breaks "stay round"
  assert.ok(!dareReel('round', (s) => (s.pos === SHOTS_PER_REEL + 5 ? 'flat' : 'ball')).result.won);
  assert.ok(dareReel('round', () => 'ball').result.won);
  // drinking a drop breaks "no water"
  const wet = dareReel('dry', () => 'ball', (s) => (s.cols[SHOTS_PER_REEL + 6].item = 'drop'));
  assert.ok(!wet.result.won);
  // a hit breaks "untouched"
  const hit = dareReel('clean', () => 'ball', (s) => (s.cols[SHOTS_PER_REEL + 6] = { tile: T.WIRE, item: null, phase0: 0 }));
  assert.ok(!hit.result.won);
  // "run hot" is judged on the last frame
  assert.ok(dareReel('hot', () => 'ball', (s) => (s.heat = 45)).result.won);
  assert.ok(!dareReel('hot', () => 'ball', (s) => (s.coolStudio = true, s.heat = 0, s.perks.brick = 1)).result.won);
  // "fire a pot" needs a pot from the ware board
  assert.ok(!dareReel('potter', () => 'ball').result.won);
});

test('taking and dropping a dare on the draft', () => {
  const s = newRun(4, { startReel: 4 });
  assert.ok(takeDare(s));
  assert.equal(s.dare.reel, 4);
  assert.equal(s.dare.id, dareOffer(s));
  takeDare(s, false);
  assert.equal(s.dare, null);
  assert.equal(takeDare(newRun(4, { mode: 'rehearsal' })), false);
});

test('every tool is in exactly one family, and families make sets', () => {
  for (const p of PERKS) assert.ok(familyOf(p.id), p.id);
  const all = Object.values(FAMILIES).flatMap((f) => f.tools);
  assert.equal(all.length, PERKS.length);
  assert.equal(new Set(all).size, PERKS.length);
  const s = newRun(1);
  s.perks.pin = 1;
  assert.ok(!hasSet(s, 'flair'));
  s.perks.stamp = 1;
  assert.ok(hasSet(s, 'flair') && !hasSet(s, 'flair', 3));
  assert.equal(streakStep(s), 8);
  s.perks.metronome = 1;
  assert.equal(streakStep(s), 5);
});

test('set bonuses: wet hands cools the kiln, the trade pays jobs more, tough clay glazes you for finales', () => {
  const heatAfter = (perks) => {
    const s = newRun(1, { startReel: 4 });
    s.cols = plainCols(5 * SHOTS_PER_REEL);
    s.step = s.pos = 3 * SHOTS_PER_REEL + 10;
    Object.assign(s.perks, perks);
    s.heat = 10;
    shoot(s, 'ball');
    return s.heat;
  };
  assert.ok(heatAfter({ sponge: 1, gloves: 1 }) < heatAfter({ sponge: 1 }));
  // the trade: the job pays half again
  const job = (perks) => {
    const s = newRun(1, { startReel: 2 });
    Object.assign(s.perks, perks);
    s.cols = plainCols(3 * SHOTS_PER_REEL);
    s.step = s.pos = SHOTS_PER_REEL + 5;
    s.commission = { ...s.commission, ev: 'clean', need: 1, prog: 0, done: false, reel: 2 };
    shoot(s, 'ball');
    return s.last.find((e) => e.k === 'commission').pts;
  };
  assert.equal(job({ steady: 1, thumb: 1 }), Math.round(job({ steady: 1 }) * 1.5));
  // tough clay: a glaze coat for the finale, and with three, a pellet back as an act begins
  const s = newRun(1, { startReel: 2 });
  Object.assign(s.perks, { apron: 1, knees: 1, cushion: 1 });
  s.cols = plainCols(4 * SHOTS_PER_REEL);
  s.step = s.pos = 3 * SHOTS_PER_REEL - 1;
  s.mass = 2;
  s.glaze = false;
  shoot(s, 'ball');
  assert.ok(s.last.some((e) => e.k === 'mend'));
  assert.equal(s.mass, 3);
  const f = newRun(1, { startReel: 2 });
  Object.assign(f.perks, { apron: 1, knees: 1 });
  f.cols = plainCols(4 * SHOTS_PER_REEL);
  f.step = f.pos = 2 * SHOTS_PER_REEL - 1;
  f.glaze = false;
  shoot(f, 'ball');
  assert.ok(f.glaze, 'glazed going into the pugmill reel');
});

test("a boss's tool is only offered while that boss is still to come", () => {
  for (let seed = 1; seed <= 120; seed++) {
    const late = newRun(seed, { startReel: 7 });
    late.draftsOwed = 1;
    const offers = perkOffer(late);
    assert.ok(!offers.includes('oilcan') && !offers.includes('megaphone'), `seed ${seed}: ${offers}`);
  }
  let seen = false;
  for (let seed = 1; seed <= 60 && !seen; seed++) seen = perkOffer(newRun(seed, { startReel: 1 })).includes('oilcan');
  assert.ok(seen, 'the oil can still turns up before the pugmill');
  assert.ok(hasPugmill(3));
});

test('the new bosses and dares pay kiln coins too', () => {
  const s = newRun(1);
  const base = wagesFor(s);
  s.perfectCasts = 1;
  s.showsSaved = 1;
  s.daresWon = 2;
  assert.equal(wagesFor(s), base + 8 + 8 + 6);
});


// ------------------------------------------------------------ eleventh take: clay bodies, film cans, S streaks

test('each clay body plays differently', () => {
  for (const id of ['terracotta', 'porcelain', 'stoneware', 'raku', 'celadon']) assert.ok(BODIES[id].trait, id);
  assert.equal(newRun(1, { body: 'porcelain' }).mass, newRun(1).mass - 1);
  assert.equal(newRun(1, { body: 'nonsense' }).body, 'terracotta');
  const heat = (body) => {
    const s = newRun(1, { body, startReel: 4 });
    s.cols = plainCols(5 * SHOTS_PER_REEL);
    s.step = s.pos = 3 * SHOTS_PER_REEL + 10;
    s.heat = 10;
    shoot(s, 'ball');
    return s.heat;
  };
  assert.ok(heat('stoneware') < heat('terracotta') && heat('terracotta') < heat('raku'));
  // porcelain: every point pays 15% more
  const pts = (body) => {
    const s = newRun(1, { body });
    s.cols = plainCols(200);
    s.step = s.pos = 20;
    shoot(s, 'ball');
    return s.last.find((e) => e.k === 'shot').pts;
  };
  assert.equal(pts('porcelain'), Math.round(pts('terracotta') * 1.15));
  // celadon drinks through its glaze; stoneware drinks less
  const cool = (body, glaze) => {
    const s = rigged([{ tile: T.FLOOR, item: 'drop' }]);
    s.body = body;
    s.glaze = glaze;
    s.heat = 60;
    shoot(s, 'ball');
    return s.last.find((e) => e.k === 'drink').cool;
  };
  assert.equal(cool('celadon', true), cool('terracotta', false));
  assert.equal(cool('terracotta', true), Math.round(cool('terracotta', false) / 2));
  assert.ok(cool('stoneware', false) < cool('terracotta', false));
});

test('a snapshot brings a take back exactly, so a reshoot replays the frame', () => {
  const s = newRun(3, { startReel: 4 });
  column(s, s.pos + 20);
  s.cols[s.pos + 1] = { tile: T.WIRE, item: null, phase0: 0 };
  const snap = snapshot(s);
  const before = JSON.stringify({ ...s, cols: null, rng: null });
  shoot(s, 'ball');
  assert.ok(s.last.some((e) => e.k === 'cut'));
  restore(s, snap);
  assert.equal(JSON.stringify({ ...s, cols: null, rng: null }), before);
  shoot(s, 'flat');
  assert.ok(!s.last.some((e) => e.k === 'cut'), 'reshot flat, the wire passes overhead');
});

test('film cans: earned by an S grade or a perfect pot, two at most, and unused ones pay at the wrap', () => {
  const s = newRun(1, { startReel: 2 });
  s.cols = plainCols(4 * SHOTS_PER_REEL);
  s.step = s.pos = 2 * SHOTS_PER_REEL - 1;
  s.reelStats = { hurts: 0, autos: 0 };
  s.commission.done = true;
  shoot(s, 'ball');
  assert.ok(s.last.some((e) => e.k === 'can'));
  assert.equal(s.cans, 1);
  s.cans = CAN_MAX;
  s.step = s.pos = 3 * SHOTS_PER_REEL - 1;
  s.reelStats = { hurts: 0, autos: 0 };
  s.commission.done = true;
  shoot(s, 'ball');
  assert.equal(s.cans, CAN_MAX);
  // the wrap pays for what's left
  const w = newRun(1, { startReel: 15 });
  w.cols = plainCols(16 * SHOTS_PER_REEL);
  w.step = w.pos = 15 * SHOTS_PER_REEL - 1;
  w.cans = 2;
  shoot(w, 'ball');
  assert.equal(w.last.find((e) => e.k === 'cansPaid').pts, 2 * canPay(15));
  // a shop upgrade starts a take with one
  assert.ok(UPGRADES.some((u) => u.id === 'can'));
  assert.equal(newRun(1, { upg: { can: 1 } }).cans, 1);
});

test('S grades in a row pay more each time, up to triple', () => {
  assert.equal(streakBonus(1), 1);
  assert.equal(streakBonus(2), 1.5);
  assert.equal(streakBonus(3), 2);
  assert.equal(streakBonus(9), 3);
  const s = newRun(1, { startReel: 2 });
  s.cols = plainCols(5 * SHOTS_PER_REEL);
  const grades = [];
  for (const reel of [2, 3, 4]) {
    s.step = s.pos = reel * SHOTS_PER_REEL - 1;
    s.reelStats = { hurts: 0, autos: 0 };
    s.commission.done = true;
    s.boss = s.director = null;
    shoot(s, 'ball');
    grades.push(s.last.find((e) => e.k === 'grade'));
  }
  assert.deepEqual(grades.map((g) => g.streak), [1, 2, 3]);
  assert.equal(grades[2].pts, 250 * 4 * 2);
});


// ------------------------------------------------------------ twelfth take: encore, endless kiln, weekly bench

test('the encore pairs the bosses up; the endless kiln has none', () => {
  assert.deepEqual(bossesOf(3), ['pugmill']);
  assert.deepEqual(bossesOf(3, 'encore'), ['pugmill', 'director']);
  assert.deepEqual(bossesOf(15, 'encore'), ['gallery', 'pugmill']);
  assert.deepEqual(bossesOf(3, 'marathon'), []);
  assert.deepEqual(bossesOf(4, 'encore'), []);
  const s = newRun(1, { mode: 'encore', startReel: 6 });
  assert.ok(s.director && s.kiln && !s.boss);
  // a harder shutter than the campaign's at the same reel
  assert.ok(shutterFor(s) < shutterFor(newRun(1, { startReel: 6 })));
});

test("in the encore, two bosses never ask for clashing shapes on one frame", () => {
  for (let seed = 1; seed <= 60; seed++) {
    const s = newRun(seed, { mode: 'encore' });
    column(s, 15 * SHOTS_PER_REEL + 4);
    for (let i = 0; i < 15 * SHOTS_PER_REEL; i++) {
      const c = s.cols[i];
      assert.ok(!(c.cue && c.mould), `seed ${seed} col ${i}: a cue and a mould`);
      assert.ok(!(c.fall && (c.mould || c.cue)), `seed ${seed} col ${i}: a falling pot on a cue or mould`);
      const kiln = bossesOf(reelOf(i), 'encore').includes('kiln');
      if (kiln && blastAt(i)) {
        assert.notEqual(c.cue, 'ball', `seed ${seed} col ${i}: a ball cue on a blast`);
        assert.notEqual(c.mould, 'ball', `seed ${seed} col ${i}: a ball mould on a blast`);
      }
    }
  }
});

test('the encore wraps after reel 15, and a bot can get through its acts', () => {
  const w = newRun(1, { mode: 'encore', startReel: 15 });
  w.cols = plainCols(16 * SHOTS_PER_REEL);
  w.boss = w.gallery = null;
  w.step = w.pos = 15 * SHOTS_PER_REEL - 1;
  shoot(w, 'ball');
  assert.ok(w.won && w.cause === 'wrapped');
  let cleared = 0;
  for (let seed = 1; seed <= 30; seed++) {
    const s = newRun(seed, { mode: 'encore', startReel: 13 });
    s.mass = s.maxMass = 9;
    let n = 0;
    while (s.alive && n++ < 400) {
      if (s.draftsOwed > 0) takePerk(s, perkOffer(s)[0]);
      if (s.heat > 80) s.heat = 60;
      shoot(s, bot(s));
    }
    if (s.won) cleared++;
  }
  assert.ok(cleared >= 18, `the bot wrapped ${cleared} of 30 Act V encores`);
});

test('the endless kiln: one long reel with no grades or jobs, two tools to start, hotter as it goes', () => {
  const s = newRun(2, { mode: 'marathon' });
  assert.equal(s.commission, null);
  assert.equal(s.draftsOwed, 2);
  s.cols = plainCols(6 * SHOTS_PER_REEL);
  s.draftsOwed = 0;
  const ev = [];
  s.heat = 0;
  for (let k = 0; k < 2 * SHOTS_PER_REEL + 2; k++) {
    s.heat = Math.min(s.heat, 40);
    shoot(s, 'ball');
    ev.push(...s.last);
  }
  assert.ok(!ev.some((e) => e.k === 'grade' || e.k === 'reel'));
  assert.equal(ev.filter((e) => e.k === 'faster').length, 2);
  assert.ok(s.alive);
  const heatGain = (step) => {
    const r = newRun(2, { mode: 'marathon' });
    r.cols = plainCols(20 * SHOTS_PER_REEL);
    r.step = r.pos = step;
    r.heat = 10;
    shoot(r, 'ball');
    return r.heat - 10;
  };
  assert.ok(heatGain(10 * SHOTS_PER_REEL + 5) > heatGain(4 * SHOTS_PER_REEL + 5));
});

test('the weekly bench: ISO weeks, the same bench for everyone in a week, a fresh one the next', () => {
  assert.equal(weekKey('2026-12-25'), '2026-W52');
  assert.equal(weekKey('2027-01-01'), '2026-W53');
  assert.equal(weekKey('2027-01-04'), '2027-W01');
  assert.equal(weekKey('2026-01-01'), '2026-W01');
  const a = weeklyBench('2026-W52');
  assert.equal(a.length, BENCH_MAX);
  assert.equal(benchCode(a), benchCode(weeklyBench('2026-W52')));
  assert.notEqual(benchCode(a), benchCode(weeklyBench('2026-W53')));
  assert.ok(parseBench(benchCode(a)));
  let cleared = 0;
  for (let w = 1; w <= 40; w++) {
    const s = newRun(5, { mode: 'custom', bench: weeklyBench(`2027-W${String(w).padStart(2, '0')}`), weekly: true });
    let n = 0;
    while (s.alive && n++ < 400) shoot(s, bot(s));
    if (s.won) cleared++;
  }
  assert.ok(cleared >= 36, `the bot cleared ${cleared} of 40 weekly benches`);
});

test('the weekly bench pays kiln coins; your own benches still do not', () => {
  const w = newRun(1, { mode: 'custom', bench: weeklyBench('2026-W52'), weekly: true });
  w.score = 9000;
  assert.ok(wagesFor(w) > 0);
  const c = newRun(1, { mode: 'custom', bench: weeklyBench('2026-W52') });
  c.score = 9000;
  assert.equal(wagesFor(c), 0);
});

test('a beetle that stings Slip scuttles off instead of walking on through', () => {
  const s = rigged([T.BEETLE, T.FLOOR]);
  shoot(s, 'ball');
  assert.ok(s.last.some((e) => e.k === 'burn'));
  assert.ok(s.cols[1].fled);
  // the film winds back in a reshoot or the rehearsal: the beetle is back
  const snap = { ...s.cols[1] };
  assert.equal(snap.fled, true);
  const m = rigged([T.BEETLE]);
  m.perks.mallet = 1;
  shoot(m, 'flat');
  assert.ok(m.last.some((e) => e.k === 'skitter') && m.cols[1].fled);
});

test('the first reels give extra shutter time, except on Brisk', async () => {
  const { shutterFor, shutterTime, warmUp } = await import('../src/rules.js');
  const s = rigged([T.FLOOR]);
  s.step = 0;
  assert.ok(Math.abs(shutterFor(s) - (shutterTime(1) + 0.3)) < 1e-9);
  assert.equal(warmUp(5), 0);
  s.diff = 'brisk';
  assert.ok(shutterFor(s) < shutterTime(1));
  s.diff = 'beginner';
  assert.ok(shutterFor(s) > shutterTime(1) + 0.3);
});

test('a rope: SPRING onto it or from it to climb across a three-wide gap', () => {
  // leap onto the rope from the frame before
  const a = rigged([T.ROPE, T.GAP, T.GAP, T.GAP, T.FLOOR]);
  const m0 = a.mass;
  shoot(a, 'spring');
  assert.equal(a.rope, 1);
  shoot(a, 'spring'); // climbing pays a little
  assert.ok(a.last.some((e) => e.k === 'climb'));
  shoot(a, 'flat');
  shoot(a, 'ball');
  shoot(a, 'ball');
  assert.equal(a.pos, 5);
  assert.equal(a.mass, m0);
  assert.equal(a.inAir, false);
  assert.equal(a.rope, null);
  // leap from the rope's own frame
  const b = rigged([T.ROPE, T.GAP, T.GAP, T.GAP, T.FLOOR]);
  shoot(b, 'ball');
  shoot(b, 'spring');
  assert.ok(b.last.some((e) => e.k === 'grab'));
  for (let i = 0; i < 3; i++) shoot(b, 'ball');
  assert.equal(b.mass, m0);
  assert.equal(b.pos, 5);
  // without the rope, a three-wide gap swallows a ball, a leap and a coil
  for (const f of ['ball', 'coil']) {
    const c = rigged([T.ROPE, T.GAP, T.GAP, T.GAP, T.FLOOR]);
    shoot(c, 'ball');
    shoot(c, f);
    assert.ok(c.mass < m0, `${f} falls`);
  }
});

test('a clay heart gives back two hearts of clay, or points when full', () => {
  const s = rigged([{ tile: T.FLOOR, item: 'heart' }, { tile: T.FLOOR, item: 'heart' }]);
  s.mass = 1;
  shoot(s, 'ball');
  assert.equal(s.mass, 3);
  s.mass = s.maxMass;
  shoot(s, 'ball');
  assert.ok(s.last.some((e) => e.k === 'heart' || e.pts));
  assert.equal(s.mass, s.maxMass);
});

test('ropes turn up from reel 3, and hearts from reel 2', () => {
  let ropes = 0;
  let early = 0;
  let hearts = 0;
  for (let seed = 1; seed < 30; seed++) {
    const s = newRun(seed);
    column(s, SHOTS_PER_REEL * 6);
    s.cols.forEach((c, i) => {
      if (c.tile === T.ROPE) {
        ropes++;
        if (i < SHOTS_PER_REEL * 2) early++;
        assert.equal(s.cols[i + 1].tile, T.GAP);
        assert.equal(s.cols[i + 3].tile, T.GAP);
        assert.notEqual(s.cols[i + 4].tile, T.GAP);
      }
      if (c.item === 'heart') hearts++;
    });
  }
  assert.ok(ropes > 5, `ropes ${ropes}`);
  assert.equal(early, 0);
  assert.ok(hearts > 5, `hearts ${hearts}`);
});

test('beginner: the first hit of a reel is caught, the second is not', () => {
  const s = rigged([T.WIRE, T.FLOOR, T.WIRE]);
  s.diff = 'beginner';
  const m0 = s.mass;
  shoot(s, 'ball');
  assert.ok(s.last.some((e) => e.caught));
  assert.equal(s.mass, m0);
  shoot(s, 'ball');
  shoot(s, 'ball');
  assert.equal(s.mass, m0 - 1);
});

test('the shape hint names a shape that gets through, and never a hurtful one', async () => {
  const { advise } = await import('../src/rules.js');
  const s = rigged([T.WIRE]);
  const a = advise(s);
  assert.ok(a.need);
  assert.ok(!a.safe.includes('ball'));
  assert.ok(a.safe.includes('flat'));
  const before = JSON.stringify({ ...s, rng: null, cols: s.cols });
  advise(s);
  assert.equal(JSON.stringify({ ...s, rng: null, cols: s.cols }), before, 'the take is untouched');
  const p = rigged([T.POLE]);
  assert.deepEqual(advise(p).safe, ['coil']);
});

test('when nothing gets through untouched, the hint names the shape that costs least', async () => {
  const { advise } = await import('../src/rules.js');
  // bone-dry clay cracks as it leaps, but a two-wide gap swallows anything else
  const s = rigged([T.GAP, T.GAP, T.FLOOR]);
  s.heat = 90;
  const a = advise(s);
  assert.equal(a.least, true);
  assert.deepEqual(a.safe, ['spring']);
});

test('the endless kiln gives a beginner a fresh catch at every speed-up', () => {
  const s = newRun(3, { mode: 'marathon', diff: 'beginner' });
  s.caught = true;
  for (let i = 0; i < SHOTS_PER_REEL + 2 && s.alive; i++) {
    s.heat = 20;
    s.mass = 5;
    shoot(s, 'ball');
    if (s.last.some((e) => e.k === 'faster')) {
      assert.equal(s.caught, false);
      return;
    }
  }
  assert.fail('no speed-up came');
});

test('bosses learn the shape you lean on', async () => {
  const { leanOf } = await import('../src/rules.js');
  // the director: a ball cue just out of sight is recut once you lean on ball
  const s = newRun(4, { startReel: 6 });
  assert.ok(s.director, 'the Act II finale has the director');
  for (let i = s.pos + 1; i < s.pos + 30; i++) s.cols[i] = { tile: T.FLOOR, item: null, phase0: 0 };
  const at = s.pos + 16;
  s.cols[at] = { tile: T.FLOOR, item: null, phase0: 0, cue: 'ball' };
  let noticed = false;
  for (let k = 0; k < 8; k++) {
    shoot(s, 'ball');
    if (s.last.some((e) => e.k === 'noticed' && e.form === 'ball')) noticed = true;
  }
  assert.equal(leanOf(s), 'ball');
  assert.ok(noticed);
  assert.notEqual(s.cols[at].cue, 'ball');
  assert.ok(s.cols[at].learned);
  // mixing it up: no single shape is leaned on any more
  for (const f of ['flat', 'ball', 'flat', 'spring', 'spring', 'flat', 'coil', 'coil', 'flat', 'ball']) shoot(s, f);
  assert.equal(leanOf(s), null);
});

test('the great kiln learns a flat brace', () => {
  const s = newRun(4, { startReel: 9 });
  assert.ok(s.kiln);
  s.habit = { ball: 0, flat: 9, spring: 0, coil: 0 };
  for (let i = s.pos + 1; i < s.pos + 40; i++) s.cols[i] = { tile: T.FLOOR, item: null, phase0: 0 };
  let seen = false;
  for (let k = 0; k < 30 && !seen; k++) {
    shoot(s, 'flat');
    s.heat = 20;
    s.mass = 5;
    if (s.last.some((e) => e.k === 'brace' && e.learned)) seen = true;
  }
  assert.ok(seen);
});
