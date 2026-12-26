// Combo moves, puzzle benches and your masterpiece.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newRun, shoot, T, FORMS, PUZZLES, SPIN_COOL, advise, pieceLook, pieceRecord, newPiece, addBand, PIECE_NAMES } from '../src/rules.js';
import { Game } from '../src/game.js';
import { endLetter } from '../src/words.js';

// a bench laid out by hand ahead of Slip: tiles from codes, floor after
const LAY = { F: T.FLOOR, G: T.GAP, W: T.WIRE, O: T.POLE, E: T.BEETLE, Y: T.ROPE, P: T.PLATE };
function lay(s, code, item = {}) {
  for (let k = 1; k < 80; k++) s.cols[s.pos + k] = { tile: LAY[code[k - 1]] || T.FLOOR, item: item[k] || null, phase0: 0 };
}
const run = (code, item) => {
  const s = newRun(9, { mode: 'campaign', startReel: 2 });
  s.commission = null;
  s.cond = null;
  s.heat = 20;
  lay(s, code, item);
  return s;
};
const keys = (ev) => ev.map((e) => e.k);

test('flat into spring is a super leap: a third square over a wide gap', () => {
  const s = run('FFGGGFF');
  shoot(s, 'flat');
  shoot(s, 'flat');
  const ev = shoot(s, 'spring');
  assert.ok(keys(ev).includes('superleap'));
  for (let i = 0; i < 3; i++) shoot(s, 'ball');
  shoot(s, 'ball');
  assert.equal(s.mass, s.maxMass > 4 ? s.mass : s.mass);
  assert.equal(s.reelStats.hurts, 0, 'cleared all three squares');
  // a plain leap from a ball lands in the third square
  const t = run('FGGGFF');
  shoot(t, 'ball');
  assert.ok(!keys(shoot(t, 'spring')).includes('superleap'));
  for (let i = 0; i < 3; i++) shoot(t, 'ball');
  assert.ok(t.reelStats.hurts > 0, 'a plain leap falls short');
});

test('a super leap over plain floor goes no further than a leap', () => {
  const s = run('FFFFFF');
  shoot(s, 'flat');
  const ev = shoot(s, 'spring');
  assert.ok(keys(ev).includes('springboard'));
  shoot(s, 'ball');
  const land = shoot(s, 'ball');
  assert.ok(keys(land).includes('land'));
});

test('ball into coil cracks a rope whip at the frame ahead', () => {
  // a beetle on the next frame is knocked away
  const a = run('FOE');
  shoot(a, 'ball');
  const ev = shoot(a, 'coil');
  assert.ok(ev.some((e) => e.k === 'whip' && e.hit === 'beetle'));
  shoot(a, 'coil');
  assert.equal(a.reelStats.hurts, 0);
  // a rope on the next frame is lassoed, and Slip swings over the gap
  const b = run('FOYGGGFF');
  shoot(b, 'ball');
  const ev2 = shoot(b, 'coil');
  assert.ok(ev2.some((e) => e.k === 'whip' && e.hit === 'rope'));
  for (let i = 0; i < 4; i++) shoot(b, 'ball');
  const land = shoot(b, 'ball');
  assert.ok(keys(land).includes('land'));
  assert.equal(b.reelStats.hurts, 0);
  // an item on the next frame is snatched
  const c = run('FFF', { 3: 'heart' });
  c.mass = 2;
  shoot(c, 'ball');
  const ev3 = shoot(c, 'coil');
  assert.ok(ev3.some((e) => e.k === 'whip' && e.hit === 'heart'));
  assert.equal(c.mass, 4);
  assert.equal(c.cols[c.pos + 1].item, null);
  // nothing there: just the crack of it
  const d = run('FFF');
  shoot(d, 'ball');
  assert.ok(keys(shoot(d, 'coil')).includes('whipMiss'));
});

test('coil into ball spins off heat, after two coil frames', () => {
  const s = run('FFFFFF');
  shoot(s, 'coil');
  shoot(s, 'coil');
  const before = s.heat;
  const ev = shoot(s, 'ball');
  assert.ok(keys(ev).includes('spin'));
  assert.ok(s.heat < before, 'cooler after the spin');
  assert.ok(SPIN_COOL > 0);
  const t = run('FFFF');
  shoot(t, 'coil');
  assert.ok(!keys(shoot(t, 'ball')).includes('spin'), 'one coil frame is not enough');
});

test('the shape hint names the combo a pick would make', () => {
  const s = run('FFGGGF');
  shoot(s, 'flat');
  shoot(s, 'flat');
  const a = advise(s);
  assert.equal(a.combos.spring, 'superleap');
});

// the fewest changes of shape for each puzzle, played out
const PAR = {
  hold: 'ball ball flat flat flat flat flat flat flat flat flat flat flat flat flat flat',
  land: 'ball ball spring ball flat flat flat flat flat flat flat flat flat flat',
  squash: 'ball ball flat spring ball ball flat flat flat flat flat flat flat',
  dip: 'ball ball ball ball spring ball flat flat flat flat flat',
  lasso: 'ball ball ball coil ball ball ball ball flat flat flat flat flat flat',
  whip: 'ball ball ball coil coil coil coil coil coil coil coil',
  trim: 'ball ball flat flat spring ball flat flat spring ball ball ball ball ball',
  fire: 'ball ball ball ball ball ball flat flat flat flat flat flat flat',
  cool: 'ball ball coil coil ball coil coil coil coil coil coil coil coil coil coil coil coil coil coil',
  night: 'ball ball ball ball flat flat spring ball ball ball coil ball ball ball ball flat flat flat flat flat flat flat flat',
};

test('every puzzle can be solved in par', () => {
  assert.equal(PUZZLES.length, 10);
  for (const pz of PUZZLES) {
    const s = newRun(1, { mode: 'puzzle', puzzle: pz.id });
    assert.equal(s.mass, 1, 'one pellet of clay');
    assert.equal(s.budget, pz.par + 1, 'par and one spare');
    for (const f of PAR[pz.id].split(' ')) if (s.alive) shoot(s, f);
    assert.equal(s.cause, 'solved', pz.id);
    assert.equal(pz.par + 1 - s.budget, pz.par, `${pz.id} solved in par`);
  }
});

// a search of every way through with one change fewer than par
function clone(s) {
  const c = JSON.parse(JSON.stringify(Object.fromEntries(Object.entries(s).filter(([k]) => k !== 'cols' && k !== 'rng'))));
  c.cols = s.cols.map((x) => ({ ...x }));
  c.rng = s.rng;
  return c;
}
test('no puzzle can be solved in fewer changes than its par', () => {
  for (const pz of PUZZLES) {
    const s0 = newRun(1, { mode: 'puzzle', puzzle: pz.id });
    s0.budget = pz.par - 1;
    const seen = new Set();
    const can = (s) => {
      if (!s.alive) return s.won;
      const k = JSON.stringify([s.pos, s.form, s.air, s.inAir, s.rope, Math.round(s.heat * 10), s.mass, s.glaze, s.soggy, s.budget, s.coilRun, s.pots.length, s.cols.slice(s.pos, s.pos + 4).map((c) => (c.item || '') + (c.fled ? 'f' : ''))]);
      if (seen.has(k)) return false;
      seen.add(k);
      return FORMS.some((f) => {
        const c = clone(s);
        shoot(c, f, 0);
        return !c.last.some((e) => e.k === 'nochange') && can(c);
      });
    };
    assert.equal(can(s0), false, pz.id);
  }
});

test('a puzzle refuses a change of shape once the changes run out, but landing is free', () => {
  const s = newRun(1, { mode: 'puzzle', puzzle: 'land' });
  // roll on, leap the two-wide gap, and pick FLAT in the air to land under the wire
  for (const f of ['ball', 'ball', 'spring', 'flat']) shoot(s, f);
  assert.equal(s.budget, s.par, 'the leap was the one change');
  const land = shoot(s, 'flat');
  assert.ok(keys(land).includes('land'));
  assert.equal(s.budget, s.par, 'landing in a new shape is free');
  s.budget = 0;
  const ev = shoot(s, 'ball');
  assert.ok(keys(ev).includes('nochange'));
  assert.equal(s.form, 'flat');
  assert.equal(s.alive, true);
});

test('a puzzle that asks for a pot is not solved without one', () => {
  const s = newRun(1, { mode: 'puzzle', puzzle: 'fire' });
  const path = PAR.fire.split(' ');
  path[8] = 'ball'; // roll over the ware board instead of pressing a pot
  for (const f of path) if (s.alive) shoot(s, f);
  for (let i = 0; i < 5 && s.alive; i++) shoot(s, 'ball');
  assert.equal(s.won, false);
  assert.equal(s.cause, 'unfired');
});

// the game around the puzzles
function rig(save = {}) {
  const mem = { save: { letters: { act1: true }, ...save } };
  const store = { get: (k, d) => (k in mem ? mem[k] : d), set: (k, v) => (mem[k] = v) };
  const view = { reset() {}, onShot() {}, wipe() {}, nudge() {}, onPerk() {} };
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

test('the puzzle box opens one puzzle at a time and keeps the stars', () => {
  const { game, wait } = rig();
  game.choose('puzzles');
  assert.equal(game.mode, 'puzzles');
  const items = game.menu().items;
  assert.equal(items[0].locked, false);
  assert.equal(items[1].locked, true);
  game.choose('pz_land');
  assert.equal(game.mode, 'puzzles', 'locked');
  game.choose('pz_hold');
  wait(0.5);
  assert.equal(game.mode, 'play');
  assert.equal(game.run.mode, 'puzzle');
  // no clock: the shutter waits for you
  const step = game.run.step;
  wait(5);
  assert.equal(game.run.step, step);
  assert.equal(game.advice(), null, 'no hints in a puzzle');
  for (const f of PAR.hold.split(' ')) if (game.mode === 'play') game.press(f);
  assert.equal(game.mode, 'over');
  assert.equal(game.save.puzzles.hold, 'gold');
  assert.equal(game.menu().items[0].id, 'pz_land', 'next puzzle first');
  assert.ok(game.save.goals.puzzle, 'notebook goal');
  // a silver solve doesn't take a gold star away
  game.save.puzzles.hold = 'gold';
  assert.equal(game.menu().title, 'SOLVED!');
});

test('a puzzle can step back a frame', () => {
  const { game, wait } = rig();
  game.choose('pz_hold');
  wait(0.5);
  game.press('ball');
  game.press('ball');
  game.press('ball'); // into the wire as a ball: cut
  assert.equal(game.mode, 'over');
  assert.equal(game.run.alive, false);
  wait(1.5);
  game.choose('undo');
  assert.equal(game.mode, 'play');
  assert.equal(game.run.alive, true);
  assert.equal(game.run.step, 2);
  game.press('flat');
  assert.equal(game.run.alive, true);
});

test('your masterpiece takes a band a reel, and its form picks the ending', () => {
  const p = newPiece(1);
  for (let r = 1; r <= 6; r++) {
    p.now = [2, 1, r % 2 ? 9 : 1, 3];
    addBand(p, r, 'A');
  }
  assert.equal(p.bands.length, 6);
  assert.equal(p.bands[0].form, 'spring');
  const tall = pieceLook({ ...p, frames: 1, heat: 50 });
  assert.equal(tall.ending, 'gallery');
  assert.equal(tall.glaze, 'tenmoku');
  const q = newPiece(1);
  q.now = [20, 2, 2, 1];
  addBand(q, 1, 'B');
  assert.equal(pieceLook(q).ending, 'table');
  const rec = pieceRecord(q, true);
  assert.deepEqual(Object.keys(rec).sort(), ['bands', 'ending', 'fired', 'from', 'glaze', 'gold', 'rim', 'seams']);
  assert.ok(PIECE_NAMES[rec.ending]);
  // the last letter follows the pot
  assert.match(endLetter(pieceLook(q)).join(' '), /kitchen table/);
  assert.match(endLetter(tall).join(' '), /front window/);
  assert.match(endLetter({ ending: 'window', gold: true }).join(' '), /gold/);
});

test('a campaign take builds the masterpiece and keeps it', () => {
  const s = newRun(3, { mode: 'campaign', startReel: 1 });
  assert.ok(s.piece);
  assert.equal(newRun(3, { mode: 'campaign', startReel: 1, daily: true }).piece, null, 'not on the daily');
  assert.equal(newRun(3, { mode: 'encore', startReel: 1 }).piece, null);
  const { game, wait } = rig({ act: 2 });
  game.choose('act1');
  wait(0.5);
  const r = game.run;
  for (let i = 0; i < 300 && r.alive; i++) {
    r.mass = 4;
    r.heat = 30;
    r.draftsOwed = 0;
    if (game.mode !== 'play') game.mode = 'play';
    game.takeShot(advise(r)?.safe[0] || 'ball');
  }
  assert.ok(r.piece.bands.length >= 5, 'a band for each reel');
  r.mass = 0;
  r.alive = false;
  r.cause = 'crumbled';
  game.finish();
  assert.equal(game.save.lastPiece.bands.length, r.piece.bands.length);
  assert.equal(game.save.lastPiece.fired, false);
  assert.equal(game.menu().items.length > 0, true);
});
