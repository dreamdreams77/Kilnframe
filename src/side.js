// Side quests: three little games in the studio, for fun between takes. They
// share nothing with the campaign: no kiln coins, no notebook goals, no unlocks,
// no records but their own best scores, and the rules of the bench are untouched.
// Plain data and pure steps, driven by the game clock, so tests can play them.

import { makeRng, clamp } from './rng.js';

const smooth = (x) => x * x * (3 - 2 * x);

export const SIDES = [
  { id: 'wheel', name: 'Throw a pot', short: 'raise a pot on the wheel to match a chalk line', text: 'The wall rises as the wheel turns. Keep it on the chalk line: left thumb pulls in, right thumb lets it out.', unit: '%' },
  { id: 'cat', name: 'Cat on the shelf', short: 'the studio cat knocks pots off a shelf: catch them', text: 'The studio cat is knocking pots off the top shelf. Roll Slip under each one, but not under the yarn. Three slips and it is over.', unit: 'caught' },
  { id: 'find', name: 'Lost in the studio', short: 'find six things hidden in the clutter', text: 'Six things are hidden in the clutter. Tap each one you find. A wrong tap costs 3 seconds; BALL gives a hint.', unit: 'points' },
  { id: 'glaze', name: 'Glaze memory', short: 'remember the potter\'s glaze recipe, one dip longer each round', text: 'Watch the potter dip the glazes, then dip them back in the same order. One more each round.', unit: 'dips' },
];
export const sideInfo = (id) => SIDES.find((x) => x.id === id) || SIDES[0];
export const SIDE_FORMS = ['ball', 'flat', 'spring', 'coil'];

// ------------------------------------------------------------------ throw a pot

// the shapes to throw: a radius for each height (0 at the foot, 1 at the lip)
export const WHEEL_SHAPES = [
  { id: 'vase', name: 'a vase', r: (u) => 0.42 + 0.38 * Math.sin(Math.PI * Math.min(1, u / 0.75)) - 0.12 * clamp((u - 0.75) / 0.25, 0, 1) },
  { id: 'bowl', name: 'a bowl', r: (u) => 0.4 + 0.6 * Math.sqrt(u) },
  { id: 'bottle', name: 'a bottle', r: (u) => 0.3 + 0.46 * (1 - smooth(clamp((u - 0.45) / 0.3, 0, 1))) },
  { id: 'jar', name: 'a jar', r: (u) => 0.7 + 0.15 * Math.sin(Math.PI * u) - 0.1 * u },
];
export const WHEEL_ROWS = 22;
export const WHEEL_ROW_SECS = 0.3;
export const WHEEL_POTS = 3;
export const WHEEL_NUDGE = 0.08;
const R_MIN = 0.15;
const R_MAX = 1.15;

// how close one row of wall is to the line: 1 on it, 0 a long way off
export const rowScore = (r, want) => Math.max(0, 1 - Math.abs(r - want) / 0.3);

function wheelPot(st) {
  const rng = makeRng(st.seed + st.pot * 977);
  const order = st.order;
  const shape = WHEEL_SHAPES[order[st.pot % order.length]];
  // the clay leans one way and then the other as it rises: feel it and correct it
  const drift = Array.from({ length: WHEEL_ROWS }, () => (rng() - 0.5) * 0.06 + (rng() < 0.2 ? (rng() - 0.5) * 0.12 : 0));
  return { shape: shape.id, rows: [], r: shape.r(0), drift };
}

// ------------------------------------------------------------------ cat on the shelf

export const CAT_LANES = 3;
export const CAT_MISSES = 3;
export const catGap = (n) => Math.max(0.4, 1.35 - 0.03 * n); // seconds between swats
export const catFall = (n) => Math.max(0.55, 1.25 - 0.018 * n); // seconds for a pot to fall
export const CAT_WARN = 0.45; // the paw goes up this long before a swat

// ------------------------------------------------------------------ glaze memory

export const glazeShow = (len) => Math.max(0.32, 0.62 - 0.03 * len); // seconds each dip is shown
export const GLAZE_GAP = 0.14;

// ------------------------------------------------------------------ lost in the studio

// things to find, and the clutter they hide among
export const FIND_THINGS = ['key', 'teacup', 'snail', 'spoon', 'button', 'fish', 'star', 'mouse', 'brush', 'thimble', 'scissors', 'bird'];
export const FIND_NAMES = { key: 'a key', teacup: 'a teacup', snail: 'a snail', spoon: 'a spoon', button: 'a button', fish: 'a fish', star: 'a star', mouse: 'a mouse', brush: 'a brush', thimble: 'a thimble', scissors: 'scissors', bird: 'a bird' };
export const FIND_CLUTTER = ['pot', 'jar', 'lump', 'rag', 'bowl', 'pot', 'tool', 'jar', 'leaf'];
export const FIND_N = 6;
export const FIND_SECS = 75;
export const FIND_TAP = 40; // how near a tap has to be to count, in picture pixels
export const FIND_MISS = 3;
export const FIND_HINT_SECS = 12;
// where things can be: on three shelves and the floor of the scene
export const FIND_SHELVES = [160, 248, 336, 424];

function placeFind(st) {
  const rng = makeRng(st.seed ^ 0x5eed);
  const kinds = FIND_THINGS.slice();
  for (let i = kinds.length - 1; i > 0; i--) {
    const j = rng.int(i + 1);
    [kinds[i], kinds[j]] = [kinds[j], kinds[i]];
  }
  const taken = [];
  const spot = (minD) => {
    for (let tries = 0; tries < 200; tries++) {
      const y = FIND_SHELVES[rng.int(FIND_SHELVES.length)] - 4 - rng() * 30;
      const x = 70 + rng() * (960 - 140);
      if (taken.every((p) => Math.hypot(p[0] - x, p[1] - y) >= minD)) {
        taken.push([x, y]);
        return [x, y];
      }
    }
    return [70 + rng() * 820, 460];
  };
  st.things = kinds.slice(0, FIND_N).map((kind) => {
    const [x, y] = spot(90);
    return { kind, x: Math.round(x), y: Math.round(y), size: 15 + rng() * 5, rot: (rng() - 0.5) * 1.2, found: false };
  });
  st.clutter = [];
  for (let k = 0; k < 84; k++) {
    const [x, y] = spot(20);
    st.clutter.push({ kind: FIND_CLUTTER[rng.int(FIND_CLUTTER.length)], x: Math.round(x), y: Math.round(y), size: 14 + rng() * 14, hue: rng.int(4), seed: k });
  }
  // and something in front of each hidden thing, covering a part of it but never all
  st.front = st.things.map((x, k) => {
    const side = rng() < 0.5 ? -1 : 1;
    return { kind: FIND_CLUTTER[rng.int(FIND_CLUTTER.length)], x: Math.round(x.x + side * (x.size * 0.9 + 6)), y: x.y + 2, size: 14 + rng() * 8, hue: rng.int(4), seed: 200 + k };
  });
}

// ------------------------------------------------------------------ the games

export function newSide(kind, seed = 1, t = 0) {
  const rng = makeRng(seed);
  const st = { kind: sideInfo(kind).id, seed: seed >>> 0, t0: t, done: false, score: 0 };
  if (st.kind === 'wheel') {
    const order = [0, 1, 2, 3];
    for (let i = order.length - 1; i > 0; i--) {
      const j = rng.int(i + 1);
      [order[i], order[j]] = [order[j], order[i]];
    }
    st.order = order;
    st.pot = 0;
    st.scores = [];
    Object.assign(st, wheelPot(st));
    st.phase = 'show'; // show the line, then throw, then a moment to look at it
    st.at = t;
  } else if (st.kind === 'find') {
    placeFind(st);
    st.at = t;
    st.end = t + FIND_SECS;
    st.misses = 0;
    st.hintAt = t; // a hint is ready this many seconds in
    st.hint = null;
  } else if (st.kind === 'cat') {
    st.lane = 1;
    st.cat = 1; // where the cat is on the shelf
    st.next = t + 1.2; // the first swat
    st.warn = null; // { lane, at }
    st.pots = []; // { lane, at, fall, gold }
    st.n = 0; // pots swatted
    st.caught = 0;
    st.misses = 0;
    st.rng = seed >>> 0;
  } else {
    st.seq = [];
    st.got = 0; // how many of the recipe have been dipped back this round
    st.rng = seed >>> 0;
    addDip(st);
    st.phase = 'show';
    st.at = t + 0.6;
  }
  return st;
}

function nextRand(st) {
  const r = makeRng(st.rng)();
  st.rng = (st.rng * 1103515245 + 12345) >>> 0;
  return r;
}

function addDip(st) {
  let f = SIDE_FORMS[Math.floor(nextRand(st) * 4)];
  // no glaze three times running: it reads as a stuck light
  if (st.seq.length >= 2 && st.seq[st.seq.length - 1] === f && st.seq[st.seq.length - 2] === f) f = SIDE_FORMS[(SIDE_FORMS.indexOf(f) + 1) % 4];
  st.seq.push(f);
}

// which glaze lights during the potter's turn, or null between dips
export function glazeLit(st, t) {
  if (st.kind !== 'glaze' || st.phase !== 'show' || t < st.at) return null;
  const step = glazeShow(st.seq.length) + GLAZE_GAP;
  const k = Math.floor((t - st.at) / step);
  if (k >= st.seq.length) return null;
  return t - st.at - k * step < glazeShow(st.seq.length) ? { form: st.seq[k], k } : null;
}

// A press: 'left' / 'right' (the wheel's in and out, the cat game's lanes), a
// lane number by tap, or a glaze by its shape.
export function sideInput(st, act, t) {
  const ev = [];
  if (st.done) return ev;
  if (st.kind === 'find') {
    if (act === 'hint') {
      if (t < st.hintAt + FIND_HINT_SECS) return [{ k: 'notYet', in: Math.ceil(st.hintAt + FIND_HINT_SECS - t) }];
      const i = st.things.findIndex((x) => !x.found);
      st.hint = { i, at: t };
      st.hintAt = t;
      return [{ k: 'hint', i }];
    }
    if (!act || typeof act.x !== 'number') return ev;
    let best = -1;
    let bd = Infinity;
    st.things.forEach((x, i) => {
      const d = Math.hypot(x.x - act.x, x.y - act.y);
      if (!x.found && d < bd) {
        bd = d;
        best = i;
      }
    });
    if (best >= 0 && bd <= FIND_TAP) {
      st.things[best].found = true;
      if (st.hint?.i === best) st.hint = null;
      ev.push({ k: 'found', i: best, kind: st.things[best].kind });
      if (st.things.every((x) => x.found)) finishFind(st, t, ev);
    } else {
      st.misses++;
      st.end -= FIND_MISS;
      ev.push({ k: 'miss', x: act.x, y: act.y });
    }
    return ev;
  }
  if (st.kind === 'wheel') {
    if (st.phase !== 'throw') return ev;
    if (act === 'left') st.r = clamp(st.r - WHEEL_NUDGE, R_MIN, R_MAX);
    if (act === 'right') st.r = clamp(st.r + WHEEL_NUDGE, R_MIN, R_MAX);
    ev.push({ k: 'nudge', dir: act });
  } else if (st.kind === 'cat') {
    const to = act === 'left' ? st.lane - 1 : act === 'right' ? st.lane + 1 : Number.isInteger(act) ? act : st.lane;
    const lane = clamp(to, 0, CAT_LANES - 1);
    if (lane !== st.lane) ev.push({ k: 'roll', from: st.lane, to: lane });
    st.lane = lane;
  } else {
    if (st.phase !== 'input' || !SIDE_FORMS.includes(act)) return ev;
    const want = st.seq[st.got];
    if (act === want) {
      st.got++;
      ev.push({ k: 'dip', form: act, n: st.got });
      if (st.got === st.seq.length) {
        st.score = st.seq.length;
        ev.push({ k: 'recipe', n: st.seq.length });
        addDip(st);
        st.got = 0;
        st.phase = 'show';
        st.at = t + 0.7;
      }
    } else {
      st.done = true;
      st.endAt = t;
      ev.push({ k: 'wrong', want, got: act });
      ev.push({ k: 'over' });
    }
  }
  return ev;
}

// The clock: the wheel turns, the cat swats, the potter shows the recipe.
function finishFind(st, t, ev) {
  const found = st.things.filter((x) => x.found).length;
  // ten for each thing found, and a point for every second left once all six are
  st.score = found * 10 + (found === FIND_N ? Math.max(0, Math.floor(st.end - t)) : 0);
  st.done = true;
  st.endAt = t;
  ev.push({ k: 'over', all: found === FIND_N });
}

export function sideTick(st, t) {
  const ev = [];
  if (st.done) return ev;
  if (st.kind === 'find') {
    if (t >= st.end) finishFind(st, t, ev);
    return ev;
  }
  if (st.kind === 'wheel') {
    if (st.phase === 'show' && t - st.at >= 1.4) {
      st.phase = 'throw';
      st.at = t;
      ev.push({ k: 'spin' });
    }
    if (st.phase === 'throw') {
      const shape = WHEEL_SHAPES.find((x) => x.id === st.shape);
      while (st.rows.length < WHEEL_ROWS && t - st.at >= (st.rows.length + 1) * WHEEL_ROW_SECS) {
        const i = st.rows.length;
        st.rows.push(st.r);
        st.r = clamp(st.r + st.drift[i], R_MIN, R_MAX);
        ev.push({ k: 'row', i, score: rowScore(st.rows[i], shape.r(i / (WHEEL_ROWS - 1))) });
      }
      if (st.rows.length >= WHEEL_ROWS) {
        const pct = Math.round((st.rows.reduce((a, r, i) => a + rowScore(r, shape.r(i / (WHEEL_ROWS - 1))), 0) / WHEEL_ROWS) * 100);
        st.scores.push(pct);
        st.phase = 'look';
        st.at = t;
        ev.push({ k: 'thrown', pct, shape: st.shape });
      }
    }
    if (st.phase === 'look' && t - st.at >= 1.6) {
      st.pot++;
      if (st.pot >= WHEEL_POTS) {
        st.score = Math.round(st.scores.reduce((a, b) => a + b, 0) / st.scores.length);
        st.done = true;
        st.endAt = t;
        ev.push({ k: 'over' });
      } else {
        Object.assign(st, wheelPot(st));
        st.phase = 'show';
        st.at = t;
      }
    }
  } else if (st.kind === 'cat') {
    // the paw goes up over a lane, then the pot comes down
    if (!st.warn && t >= st.next - CAT_WARN) {
      const r = nextRand(st);
      const lane = r < 0.34 ? 0 : r < 0.67 ? 1 : 2;
      st.warn = { lane, at: t };
      st.cat = lane;
      ev.push({ k: 'paw', lane });
    }
    if (st.warn && t >= st.next) {
      // now and then a golden pot (worth three), and later a ball of yarn: keep out from under that
      const r = nextRand(st);
      const gold = st.n > 4 && r < 0.12;
      const yarn = !gold && st.n > 8 && r > 0.84;
      st.pots.push({ lane: st.warn.lane, at: t, fall: catFall(st.n), gold, yarn });
      ev.push({ k: 'swat', lane: st.warn.lane, gold, yarn });
      st.n++;
      st.warn = null;
      st.next = t + catGap(st.n);
    }
    for (const p of st.pots) {
      if (p.landed || t < p.at + p.fall) continue;
      p.landed = true;
      if (p.yarn) {
        // yarn tangles Slip if it lands on it; let it bounce away
        if (p.lane === st.lane) {
          st.misses++;
          ev.push({ k: 'tangle', lane: p.lane });
        } else ev.push({ k: 'bounce', lane: p.lane });
      } else if (p.lane === st.lane) {
        st.caught += p.gold ? 3 : 1;
        ev.push({ k: 'catch', lane: p.lane, gold: p.gold });
      } else {
        st.misses++;
        ev.push({ k: 'smash', lane: p.lane });
      }
    }
    st.pots = st.pots.filter((p) => !p.landed || t - p.at - p.fall < 0.6);
    st.score = st.caught;
    if (st.misses >= CAT_MISSES) {
      st.done = true;
      st.endAt = t;
      ev.push({ k: 'over' });
    }
  } else if (st.phase === 'show' && t >= st.at + st.seq.length * (glazeShow(st.seq.length) + GLAZE_GAP)) {
    st.phase = 'input';
    st.at = t;
    ev.push({ k: 'yourTurn' });
  }
  return ev;
}

// where a falling pot is, 0 on the shelf to 1 in Slip's hands
export const potFall = (p, t) => clamp((t - p.at) / p.fall, 0, 1);
