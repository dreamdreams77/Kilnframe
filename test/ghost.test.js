import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newRun, shoot } from '../src/rules.js';
import { newGhost, recordShot, ghostCode, parseGhost, ghostScore, ghostForm, ghostStart, GHOST_EVERY } from '../src/ghost.js';

function takeOf(seed, n, kind = 'c') {
  const s = newRun(seed);
  const g = newGhost(s, kind);
  const picks = ['ball', 'flat', 'ball', 'spring', null, 'coil', 'ball'];
  for (let i = 0; i < n && s.alive; i++) {
    shoot(s, picks[i % picks.length], 0.5);
    recordShot(g, s);
  }
  return { s, g };
}

test('a ghost code round-trips: bench, shapes and score marks', () => {
  const { s, g } = takeOf(77, 61);
  const code = ghostCode(g);
  assert.match(code, /^KG1-c/);
  const back = parseGhost(code);
  assert.equal(back.seed, 77);
  assert.equal(back.reel, 1);
  assert.deepEqual(back.forms, g.forms);
  assert.deepEqual(back.scores, g.scores);
  assert.equal(back.final, s.score);
  assert.equal(back.steps, g.steps);
});

test("a ghost's score is exact on its marks and in between them", () => {
  const { g } = takeOf(12, 40);
  const back = parseGhost(ghostCode(g));
  assert.equal(ghostScore(back, 0), 0);
  assert.equal(ghostScore(back, GHOST_EVERY), g.scores[1]);
  assert.equal(ghostScore(back, 2 * GHOST_EVERY), g.scores[2]);
  const mid = ghostScore(back, GHOST_EVERY + 4);
  assert.ok(mid >= Math.min(g.scores[1], g.scores[2]) && mid <= Math.max(g.scores[1], g.scores[2]));
  assert.equal(ghostScore(back, 999), back.final);
  assert.equal(ghostForm(back, 1), g.forms[0]);
  assert.equal(ghostForm(back, back.steps + 1), null, 'gone once its take is over');
});

test('a bench ghost carries its bench, and races on it', () => {
  const bench = [{ tile: 'floor', item: null, phase0: 0 }, { tile: 'pole', item: null, phase0: 0 }];
  const s = newRun(1, { mode: 'custom', bench });
  const g = newGhost(s, 'x', bench);
  for (let i = 0; i < 9; i++) {
    shoot(s, 'coil');
    recordShot(g, s);
  }
  const back = parseGhost(ghostCode(g));
  assert.equal(back.bench, 'FO');
  const start = ghostStart(back, '2026-12-22');
  assert.equal(start.mode, 'custom');
  assert.equal(start.bench[1].tile, 'pole');
});

test('junk is not a ghost', () => {
  for (const bad of ['', 'hello', 'KF1-FFF', 'KG1-c1.1..B.', 'KG1-q1.1..B.0', 'KG1-c1.1..BZ.0', 'KG1-x1.1.XX.B.0', 'KG1-c1.1..B8.0']) {
    assert.equal(parseGhost(bad), null, bad);
  }
});

test('a campaign ghost has to start where an act starts', () => {
  const g = newGhost({ seed: 9, startReel: 10 }, 'c');
  for (let i = 0; i < 9; i++) recordShot(g, { form: 'ball', inAir: false, score: i * 10 });
  const code = ghostCode(g);
  assert.ok(parseGhost(code));
  assert.equal(parseGhost(code.replace('.10.', '.11.')), null);
  assert.equal(parseGhost(code.replace('.10.', '.999.')), null);
});
