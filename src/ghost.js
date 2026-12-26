// Ghosts: a take written down so it can be raced. A ghost knows the bench it
// ran on (a seed and a starting reel, or a bench code), the shape it held on
// every frame, and its score every few frames. Everyone moves one square per
// shot, so a ghost is always level with you; the race is for points, and the
// ghost is drawn ahead of you or behind you by how far it leads.

import { parseBench, benchCode, ACTS } from './rules.js';

export const GHOST_EVERY = 8; // frames between score marks
export const GHOST_MAX = 2400; // frames a ghost keeps (fifty reels)
const FORM_CH = { ball: 'B', flat: 'F', spring: 'S', coil: 'C' };
const CH_FORM = { B: 'ball', F: 'flat', S: 'spring', C: 'coil' };

// Starts a recording for a take. `kind` is 'c' (campaign), 'd' (daily) or 'x'
// (a bench from the editor).
export function newGhost(run, kind, bench = null) {
  return {
    kind,
    seed: run.seed >>> 0,
    reel: run.startReel || 1,
    bench: kind === 'x' ? benchCode(bench || []).slice(4) : '',
    forms: [],
    scores: [0],
    final: 0,
    steps: 0,
  };
}

// Writes down one shot.
export function recordShot(g, run) {
  if (!g || g.forms.length >= GHOST_MAX) return;
  g.forms.push(run.inAir ? 'spring' : run.form);
  if (g.forms.length % GHOST_EVERY === 0) g.scores.push(run.score);
  g.final = run.score;
  g.steps = g.forms.length;
}

// Takes back the last shot, for a reshoot. `run` is the take as restored.
export function unrecordShot(g, run) {
  if (!g || !g.forms.length) return;
  if (g.forms.length % GHOST_EVERY === 0 && g.scores.length > 1) g.scores.pop();
  g.forms.pop();
  g.final = run.score;
  g.steps = g.forms.length;
}

function rle(forms) {
  let out = '';
  for (let i = 0; i < forms.length; ) {
    let j = i;
    while (j < forms.length && forms[j] === forms[i]) j++;
    out += FORM_CH[forms[i]] + (j - i > 1 ? (j - i).toString(36) : '');
    i = j;
  }
  return out;
}

function unrle(src) {
  const forms = [];
  const re = /([BFSC])([0-9a-z]*)/g;
  let m;
  let at = 0;
  while ((m = re.exec(src))) {
    if (m.index !== at) return null;
    at = re.lastIndex;
    const n = m[2] ? parseInt(m[2], 36) : 1;
    if (!(n >= 1) || forms.length + n > GHOST_MAX) return null;
    for (let k = 0; k < n; k++) forms.push(CH_FORM[m[1]]);
  }
  return at === src.length ? forms : null;
}

// A ghost as a code to share: KG1-<kind><seed>.<reel>.<bench>.<shapes>.<score marks>
export function ghostCode(g) {
  const marks = [];
  for (let i = 1; i < g.scores.length; i++) marks.push((g.scores[i] - g.scores[i - 1]).toString(36));
  marks.push((g.final - g.scores[g.scores.length - 1]).toString(36));
  return `KG1-${g.kind}${g.seed.toString(36)}.${g.reel}.${g.bench}.${rle(g.forms)}.${marks.join('_')}`;
}

export function parseGhost(code) {
  const m = String(code || '')
    .trim()
    .match(/^KG1-([cdx])([0-9a-z]+)\.(\d{1,3})\.([A-Za-z0-9]*)\.([BFSC0-9a-z]+)\.([0-9a-z_-]+)$/);
  if (!m) return null;
  const [, kind, seed36, reel, bench, shapes, marks] = m;
  const forms = unrle(shapes);
  if (!forms || !forms.length) return null;
  if (kind === 'x' && !parseBench('KF1-' + bench)) return null;
  if (kind !== 'x' && bench) return null;
  // a campaign ghost starts where an act starts; anything else is a broken code
  if (kind === 'c' && !ACTS.some((a) => a.start === Number(reel))) return null;
  const deltas = marks.split('_').map((d) => parseInt(d, 36));
  if (deltas.some((d) => !Number.isFinite(d))) return null;
  if (deltas.length !== Math.floor(forms.length / GHOST_EVERY) + 1) return null;
  const scores = [0];
  for (let i = 0; i < deltas.length - 1; i++) scores.push(scores[i] + deltas[i]);
  const final = scores[scores.length - 1] + deltas[deltas.length - 1];
  const seed = parseInt(seed36, 36);
  if (!(seed >= 0 && seed < 2 ** 32)) return null;
  return { kind, seed, reel: Math.max(1, Number(reel)), bench, forms, scores, final, steps: forms.length };
}

// The ghost's score after `n` shots, between its marks.
export function ghostScore(g, n) {
  if (n >= g.steps) return g.final;
  const k = Math.floor(n / GHOST_EVERY);
  const a = g.scores[k];
  const b = k + 1 < g.scores.length ? g.scores[k + 1] : g.final;
  return Math.round(a + ((b - a) * (n - k * GHOST_EVERY)) / GHOST_EVERY);
}

// The shape the ghost held after `n` shots, or null once its take was over.
export const ghostForm = (g, n) => (n >= 1 && n <= g.steps ? g.forms[n - 1] : n < 1 ? 'ball' : null);

// What a take needs to race this ghost on the same bench.
export function ghostStart(g, today) {
  if (g.kind === 'x') return { mode: 'custom', startReel: 1, bench: parseBench('KF1-' + g.bench) };
  if (g.kind === 'd') return { mode: 'campaign', startReel: 1, daily: today, seed: g.seed };
  return { mode: 'campaign', startReel: g.reel, seed: g.seed };
}
