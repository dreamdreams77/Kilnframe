// Kilnframe rules. Pure and deterministic: no DOM, no clock.
//
// The world is a strip of workbench split into columns. Nothing moves until the
// animator takes a shot. Each shot advances the world exactly one column (one
// stop-motion frame), every press and vent steps to its next pose, and Slip (the
// clay lump you play) enters the next column in whatever shape you chose:
//
//   ball   - the default lump. Rolls over floor, grabs pickups.
//   flat   - squashed into a pancake. Slides under cutting wires, bridges a
//            one-column gap, survives a press (and gets stamped for points),
//            but soaks up twice the heat from a hot plate.
//   spring - coils and leaps. Spends the next two shots in the air, clearing
//            two columns, then lands on the third. Wires still catch you.
//
// The kiln is always on. Heat climbs every shot and hardens the clay. Harder
// clay scores more (x1 soft, x2 leather-hard, x3 bone-dry), but bone-dry clay
// cracks when it changes shape, and at 100 heat Slip is fired solid: game over.
//
// Second-take additions:
//   slip puddle  - roll through it to soak up clay (+1 mass) but go soggy for
//                  two frames (too heavy to spring); skim it flat for points.
//   banding wheel- the one place a pancake is wrong: a spinning wheel centres
//                  a ball for points and flings a pancake off (-1 clay).
//   ware board   - one near the end of every reel. Press onto it flat to pinch
//                  off a pot and fire it: costs a pellet of clay, pays big if
//                  you're hot (more if bone-dry, double if glazed) and sheds
//                  heat. Too wet and it won't take.
//   glaze jar    - coats Slip in glaze. The coat shatters instead of losing
//                  clay on the next hit, but it seals you: water cools half as
//                  much while you're glazed.
//   quench       - drinking a drop while bone-dry pays a bonus, but the thermal
//                  shock cracks you unless you soak it up flat.
//   commissions  - every reel chalks up one job; finish it inside the reel for
//                  a bonus.
//
// Third-take additions:
//   campaign     - fifteen reels in five acts. Every third reel is a finale where
//                  the pugmill chases Slip down the bench. Finish reel nine and
//                  the take is a wrap. Overtime (endless) unlocks after that.
//   ember beetle - walks up the bench toward you, one frame per shot. Leap it,
//                  or land right on it to squish it. Touch it and it burns.
//   trimming arm - a loop tool that sweeps low (leap it) and high (go flat)
//                  on alternate frames.
//   pugmill      - the finale's chaser. It grinds closer every frame, lunges
//                  when you're hurt or dawdle, and falls back when you pull off
//                  a bonus. If it reaches you it bites off two pellets.
//   studio tools - after every reel you pick one tool from a draft. Each one
//                  bends a rule for the rest of the take.
//   reel grades  - each reel is graded S/A/B/C on hits taken, the job, and how
//                  often the shutter fired on its own.
//   wages        - kiln coins earned per take, spent on upgrades in the shop.
//
// Fourth-take additions:
//   conditions   - most reels roll a studio condition (humid, draught, rush
//                  job, heatwave, power cut, visiting critic) that tilts the
//                  rules for that reel, each with an upside and a catch.
//   the director - the Act II finale's boss. Cue cards over the bench call a
//                  pose for a frame (ball, flat or in the air). Hit it for
//                  applause; miss it and the applause drops. Run out and you
//                  get booed off a pellet.
//   perfect pots - fire a pot at 88 degrees or more for half again.
//   flourishes   - three different bonus moves inside six frames pay extra.
//
// Fifth-take additions:
//   the kiln     - the Act III finale. The great kiln breathes a blast down the
//                  bench every sixth frame (go flat or be in the air), and
//                  extra ware boards come by: fire four pots into it in the
//                  reel for the great firing.
//   rehearsal    - a hand-built practice bench with a chalk tip for each thing
//                  on it. Mistakes cost nothing: the film winds back instead.
//   custom bench - a bench built in the editor, saved as a short code, played
//                  between a runway and a finish line.

// Seventh-take additions:
//   the coil    - a fourth shape: a long rope of clay lying along the bench.
//                 It stretches over a gap up to two wide, slips under wires
//                 and high sweeps, threads brick slots and wraps round drying
//                 posts (the only shape that gets past a post). Thin clay
//                 dries fast, so every frame spent coiled adds heat.
//   rope work   - a studio condition that fills a reel with posts and slots
//                 and pays double for coil moves.
//   ghosts      - a take can be written down as a ghost: the bench it was on,
//                 the shape it held each frame and its score as it went.

// Ninth-take additions:
//   Act IV      - the glaze room. Dipping vats sunk in the bench: roll in as a
//                 ball for a glaze coat, float across flat for points, leap
//                 them; a coil sinks. Its finale is the slip-caster: a plaster
//                 mould comes down every fourth frame with a shape cut in it,
//                 shown a frame early, and Slip has to be that shape.
//   Act V       - opening night in the gallery. Spotlights on the bench pay
//                 for a pose you haven't struck in the last few. Its finale is
//                 the falling gallery: pots topple off the shelves onto marked
//                 frames. Flat catches one, a coil slips aside, anything else
//                 gets hit. The campaign now wraps after Act V.

import { makeRng, clamp, hash } from './rng.js';

export const T = {
  FLOOR: 'floor',
  GAP: 'gap',
  PLATE: 'plate', // hot plate
  WIRE: 'wire', // cutting wire at lump height
  PRESS: 'press', // stamp that cycles up / lowering / DOWN / rising
  VENT: 'vent', // kiln vent: idle / rumble / FLARE
  PUDDLE: 'puddle', // spilt slip: soak (ball) or skim (flat)
  WHEEL: 'wheel', // banding wheel: still / still / SPIN / SPIN
  BOARD: 'board', // ware board: press a pot onto it, flat
  BEETLE: 'beetle', // ember beetle meets Slip on this column
  TRIM: 'trim', // trimming arm: LOW / HIGH sweeps on alternate frames
  POLE: 'pole', // drying-rack post: only a coil gets past, by wrapping round it
  SLOT: 'slot', // a narrow slot between two bricks: thread it as a coil, or leap it
  VAT: 'vat', // a dipping vat of glaze: ball dips for a coat, flat floats, a coil sinks
  SPOT: 'spot', // a gallery spotlight: strike a pose you haven't struck lately
  ROPE: 'rope', // a rope hung from a beam at the edge of a wide gap: SPRING to grab it and climb across
};

export const FORMS = ['ball', 'flat', 'spring', 'coil'];
// a coil is thin clay, and thin clay dries fast
export const COIL_HEAT = 2.5;
// combo: a coil snapped back into a ball spins off a little heat
export const SPIN_COOL = 4;
export const PRESS_CYCLE = 4;
export const VENT_CYCLE = 3;
export const WHEEL_CYCLE = 4;
export const TRIM_CYCLE = 2;
export const wheelSpinning = (ph) => ph >= 2;
export const trimLow = (ph) => ph === 0;
export const SHOTS_PER_REEL = 48;
export const MAX_MASS = 6;
export const START_MASS = 4;
export const RUNWAY = 7;

export const HEAT_TIERS = [
  { name: 'Soft', min: 0, mult: 1 },
  { name: 'Leather-hard', min: 40, mult: 2 },
  { name: 'Bone-dry', min: 75, mult: 3 },
];

export const REELS = [
  { name: 'Morning light', unlock: ['gap1', 'plate', 'wire', 'puddle'] },
  { name: 'Afternoon', unlock: ['press', 'wheel', 'pole', 'slot'] },
  { name: 'Golden hour', unlock: ['beetle'] },
  { name: 'Blue dusk', unlock: ['vent', 'gap2', 'pressPair', 'trim'] },
  { name: 'Lamp-lit night', unlock: ['gapPlate', 'wireRun', 'puddleGap', 'spinRun', 'poleRun'] },
  { name: 'Midnight', unlock: ['beetleRun'] },
  { name: 'Firing dawn', unlock: ['trimRun', 'beetleGap', 'slotPole'] },
  { name: 'Kiln-light', unlock: [] },
  { name: 'Last light', unlock: [] },
  { name: 'The morning after', unlock: ['vat'] },
  { name: 'Glaze room', unlock: ['vatRun', 'vatPole'] },
  { name: 'The slip-caster', unlock: [] },
  { name: 'Hanging the show', unlock: ['spot'] },
  { name: 'Doors open', unlock: ['spotRun', 'spotVat'] },
  { name: 'Opening night', unlock: [] },
];
export const CAMPAIGN_REELS = REELS.length;

export const ACTS = [
  { name: 'Act I', title: 'The Studio', start: 1 },
  { name: 'Act II', title: 'Night Class', start: 4 },
  { name: 'Act III', title: 'Firing Day', start: 7 },
  { name: 'Act IV', title: 'The Glaze Room', start: 10 },
  { name: 'Act V', title: 'Opening Night', start: 13 },
];
export const actOf = (reel) => Math.min(ACTS.length, Math.ceil(reel / 3));
// every third reel is a finale: the pugmill (act I), the director (act II),
// the great kiln (act III), the slip-caster (act IV) and the falling gallery
// (act V). Overtime goes round the same five.
export const isFinale = (reel) => reel % 3 === 0;
export const FINALES = ['pugmill', 'director', 'kiln', 'caster', 'gallery'];
export const finaleKind = (reel) => (!isFinale(reel) ? null : FINALES[(reel / 3 - 1) % FINALES.length]);
// In the encore the bosses team up two at a time.
export const ENCORE_PAIRS = [
  ['pugmill', 'director'],
  ['director', 'kiln'],
  ['kiln', 'caster'],
  ['caster', 'gallery'],
  ['gallery', 'pugmill'],
];
// The bosses on a reel: one in a campaign or Overtime, two in the encore,
// none in the endless kiln.
export function bossesOf(reel, mode = 'campaign') {
  if (!isFinale(reel) || mode === 'marathon') return [];
  if (mode === 'encore') return ENCORE_PAIRS[(reel / 3 - 1) % ENCORE_PAIRS.length];
  return [finaleKind(reel)];
}
export const hasCaster = (reel, mode) => bossesOf(reel, mode).includes('caster');
export const hasGallery = (reel, mode) => bossesOf(reel, mode).includes('gallery');
// the slip-caster's moulds come down every fourth frame
// The last third of a finale reel: the boss gets serious. Moulds come every
// third frame, the kiln breathes every fourth, cues and falling pots crowd in,
// and the pugmill grinds half again as fast.
export const PHASE2_AT = 32;
export const lateIn = (i) => i % SHOTS_PER_REEL >= PHASE2_AT;
export const mouldAt = (i) => {
  const f = i % SHOTS_PER_REEL;
  return f !== 0 && (f >= PHASE2_AT ? f % 3 === 0 : f % 4 === 0);
};
export const castPay = (reel) => 60 * actOf(reel);
export const castBonus = (reel, missed) => (missed === 0 ? 1200 * actOf(reel) : 0);
export const catchPay = (reel) => 70 * actOf(reel);
export const showBonus = (reel, smashed) => (smashed === 0 ? 1200 * actOf(reel) : 0);
export const hasPugmill = (reel, mode) => bossesOf(reel, mode).includes('pugmill');

// ------------------------------------------------------------------ clay that remembers

// On a long take, the first few stamps, burns and cracks stay on Slip for the rest
// of it, and change how the clay plays. Up to three of each, and each one counts:
//   stamped   pressed dense: flat moves pay a fifth more, ball moves a fifth less
//   scorched  a tough skin: vents, plates, blasts and beetles heat it a fifth
//             less, but water cools it a sixth less
//   cracked   water soaks in and cools a fifth more, but every reel starts 5
//             degrees hotter
export const MARK_MAX = 3;
export const MARKS = {
  stamp: { name: 'Stamped', text: 'flat moves pay a fifth more, ball moves a fifth less' },
  burn: { name: 'Scorched', text: 'vents, plates, blasts and beetles heat you a fifth less, but water cools a sixth less' },
  crack: { name: 'Cracked', text: 'water soaks in and cools a fifth more, but every reel starts 5 degrees hotter' },
};
const FLAT_PAYS = new Set(['bridge', 'under', 'stamp', 'skim', 'duck', 'float', 'brace', 'catch']);
const BALL_PAYS = new Set(['center', 'soak', 'dip', 'quench']);
const BURNS = new Set(['flare', 'singe', 'burn', 'blast']);
export const remembers = (s) => !s.script && s.mode !== 'puzzle';
const markOf = (s, k) => (s.marks?.[k] || 0);
// how much heat from outside gets in, and how well water cools
export const heatIn = (s) => 1 - 0.2 * markOf(s, 'burn');
export const coolBy = (s) => 1 - 0.15 * markOf(s, 'burn') + 0.2 * markOf(s, 'crack');

// ------------------------------------------------------------------ the high road

// Most ordinary reels from reel 2 have a fork: a narrow shelf runs above the bench
// for six frames. SPRING over the first frame of it to take the high road: frames
// up there pay double and the shelf has kiln coins on it, but it has breaks to
// leap or bridge, a low line to duck, no water, and it runs hot under the lamps.
// Fall through a break and you're back on the bench below, a pellet down. The low
// road is the bench as it always was, picked for its calm stretch.
export const ROAD_LEN = 6;
export const ROAD_HEAT = 1.5;
export const ROAD_MULT = 2;
export const ROAD_COIN = 2; // kiln coins at the wrap for each coin picked up on the high road
const ROAD_PATS = [
  ['floor', 'coin', 'floor', 'gap', 'coin', 'floor'],
  ['floor', 'floor', 'coin', 'wire', 'coin', 'coin'],
  ['floor', 'coin', 'floor', 'floor', 'gap', 'coin'],
  ['floor', 'coin', 'floor', 'wire', 'gap', 'coin'],
];
const CALM = new Set([T.FLOOR, T.PUDDLE, T.PLATE]);
// the high road's own view of a column: its shelf tile and what lies on it
export const highOf = (c) => ({ tile: c.hTile, item: c.hItem || null, phase0: 0, high: true, base: c });
export const laneCol = (s, i) => {
  const c = column(s, i);
  return s.lane === 'high' && c.hTile ? highOf(c) : c;
};
export const hasRoads = (state) => !state.script && state.mode !== 'puzzle';
function placeForks(state) {
  if (!hasRoads(state)) return;
  const cols = state.cols;
  for (let r = Math.max(2, reelOf(state.start || 0)); ; r++) {
    const base = (r - 1) * SHOTS_PER_REEL;
    if (base + 34 + ROAD_LEN + 2 >= cols.length) break;
    if (bossesOf(r, state.mode).length || (state.mode !== 'marathon' && isFinale(r))) continue;
    if (hash(state.seed, r, 77) > 0.8) continue; // a reel now and then has no fork
    if (cols.slice(base, base + SHOTS_PER_REEL).some((c) => c?.hTile)) continue;
    // the calmest six frames of bench from frame 12 to 34, with plain bench to take
    // off from and to drop back onto
    let best = -1;
    let bestN = 99;
    for (let f = base + 12; f <= base + 34; f++) {
      if (f - 1 < (state.start || 0) + RUNWAY) continue;
      const pre = cols[f - 1];
      const post = cols[f + ROAD_LEN];
      if (!pre || !post || pre.tile !== T.FLOOR || post.tile !== T.FLOOR || pre.item || cols[f - 2]?.tile === T.ROPE) continue;
      let n = 0;
      for (let k = f - 1; k <= f + ROAD_LEN; k++) {
        const c = cols[k];
        if (c.tile === T.ROPE || c.tile === T.BOARD || c.keep || c.kind) n += 99;
        else if (!CALM.has(c.tile)) n++;
      }
      if (n < bestN) {
        bestN = n;
        best = f;
      }
    }
    if (best < 0 || bestN > 2) continue;
    const pat = ROAD_PATS[Math.floor(hash(state.seed, r, 78) * ROAD_PATS.length)];
    pat.forEach((t, k) => {
      const c = cols[best + k];
      c.hTile = t === 'coin' ? T.FLOOR : t;
      c.hItem = t === 'coin' ? 'coin' : null;
      if (k === 0) c.hStart = true;
    });
    // the low road gets a drink on its way, if it has none
    const low = cols.slice(best, best + ROAD_LEN);
    if (!low.some((c) => c.item === 'drop')) {
      const k = low.findIndex((c) => c.tile === T.FLOOR && !c.item && !c.keep && !c.kind);
      if (k >= 0) low[k].item = 'drop';
    }
  }
}

// ------------------------------------------------------------------ winning bosses over

// On a campaign take each boss has a kinder way past, for anyone paying attention:
//   Mungo the pugmill   three oil cans lie on the bench: roll over each as a BALL
//   Ivo the director    keep the applause at 3 or more and go FLAT on the BOW card
//   the great kiln      pick up M.'s pot (FLAT), carry it unhurt to a ware board
//   the slip-caster     three moulds come down blank: give each a different shape
//   the gallery         go COIL on three chalk marks to shim the wobbling shelves
// A boss won over is a friend for the rest of the take, helps a little from then
// on, and changes the potter's last letter.
export const FRIENDS = { pugmill: 'mungo', director: 'ivo', kiln: 'kiln', caster: 'caster', gallery: 'town' };
export const FRIEND_ORDER = ['mungo', 'ivo', 'kiln', 'caster', 'town'];
export const FRIEND_NAMES = { mungo: 'Mungo', ivo: 'Ivo', kiln: 'the great kiln', caster: 'the slip-caster', town: 'the town' };
export const FRIEND_HELP = {
  mungo: 'a pellet of clay back as each act begins',
  ivo: 'a film can at the start of each later finale',
  kiln: 'perfect pots need 4 degrees less',
  caster: 'one more pellet of clay for the rest of the take',
  town: 'the shelves stay up',
};
export const OIL_AT = [7, 17, 27];
export const SHIM_AT = [8, 19, 29];
export const MAUD_AT = 7;
export const BOW_FROM = 40;
export const KIND_SPAN = 9; // each is put on the first plain frame of this many
export const BLANK_AT = [9, 19, 29];
export const OILS = 3;
export const SHIMS = 3;
export const ORIGINALS = 3;
export const BOW_APPLAUSE = 3;
export const hasFriend = (s, who) => !!s.friends?.includes(who);
export const friendPay = (reel) => 400 * actOf(reel);
export const hasDirector = (reel, mode) => bossesOf(reel, mode).includes('director');
export const hasKiln = (reel, mode) => bossesOf(reel, mode).includes('kiln');

// ------------------------------------------------------------------ the kiln

export const BLAST_EVERY = 6;
export const KILN_NEED = 3;
// the great kiln breathes on every sixth frame of its reel, every fourth once it's angry
export const blastAt = (step) => {
  const f = step % SHOTS_PER_REEL;
  return f !== 0 && (f >= PHASE2_AT ? f % 4 === 0 : f % BLAST_EVERY === 0);
};
export const firingBonus = (reel, pots) => (pots >= KILN_NEED ? 1000 * actOf(reel) : 300 * pots);

// ------------------------------------------------------------------ conditions

// Most ordinary reels roll a studio condition: an upside and a catch.
export const CONDITIONS = [
  { id: 'humid', name: 'Humid day', text: 'water cools more, the kiln is gentler, but the shutter is quicker' },
  { id: 'draught', name: 'Cold draught', text: 'you heat up slowly, but pots pay a third less' },
  { id: 'rush', name: 'Rush job', text: 'every point pays half again, but the shutter is much quicker' },
  { id: 'heatwave', name: 'Heatwave', text: 'the kiln runs hot, but pots pay half again' },
  { id: 'powercut', name: 'Power cut', text: 'no onion skins to read the next pose, but points pay a quarter more' },
  { id: 'critic', name: 'Visiting critic', text: 'bonuses pay half again, but every hit costs 150 points' },
  { id: 'ropework', name: 'Rope work', text: 'posts and slots everywhere, and coil moves pay double' },
];
const ROPE_PATS = ['pole', 'slot', 'poleRun', 'slotPole'];
const COIL_MOVES = new Set(['wrap', 'thread', 'stretch', 'slither']);
export const conditionInfo = (id) => CONDITIONS.find((c) => c.id === id) || null;
// reel 1 and the finales are left calm; the rest roll one most of the time
export function conditionFor(seed, reel) {
  if (reel <= 1 || isFinale(reel)) return null;
  const r = makeRng((seed ^ Math.imul(reel + 3, 0x27d4eb2f)) >>> 0);
  if (r() < 0.25) return null;
  return r.pick(CONDITIONS).id;
}

export const reelOf = (step) => Math.floor(step / SHOTS_PER_REEL) + 1;
export const reelInfo = (reel) =>
  reel <= REELS.length ? REELS[reel - 1] : { name: `Overtime ${reel - REELS.length}`, unlock: [] };
export const tierOf = (heat) => (heat >= 75 ? 2 : heat >= 40 ? 1 : 0);
export const comboMult = (clean, step = 8) => Math.min(5, 1 + Math.floor(clean / step));

// Seconds the shutter waits before firing on its own. Tightens every reel.
export const shutterTime = (reel) => Math.max(0.42, 1.3 - 0.1 * (reel - 1));
// ...plus whatever this take's tools and upgrades buy you.
// `slow` is the accessibility setting: it stretches the whole wait.
// The first few reels give a little extra time while hands learn the bench
// (0.3 s on reel 1, tapering to nothing by reel 5). Brisk difficulty skips it.
export const warmUp = (reel) => Math.max(0, 0.3 - 0.075 * (reel - 1));
// how each difficulty stretches the shutter
export const DIFF_SHUTTER = { beginner: 1.35, normal: 1, brisk: 0.95 };
export const shutterFor = (s) =>
  Math.max(
    0.36,
    shutterTime(reelOf(s.step) + (s.mode === 'encore' ? 3 : 0)) +
      (s.diff !== 'brisk' ? warmUp(reelOf(s.step) + (s.mode === 'encore' ? 3 : 0)) : 0) +
      (s.shutterBonus || 0) +
      (s.perks?.steady ? 0.15 : 0) -
      (s.cond === 'rush' ? 0.15 : s.cond === 'humid' ? 0.08 : 0),
  ) *
  (s.slow || 1) *
  (DIFF_SHUTTER[s.diff] || 1);

// Heat added by the kiln every shot, whatever you do.
export const ambientHeat = (reel) => (reel >= 4 ? 1.6 : reel >= 3 ? 1.35 : 1.1);
const COND_HEAT = { humid: 0.85, draught: 0.6, heatwave: 1.4 };
// the encore runs a little hotter; the endless kiln hotter and hotter
const modeHeat = (s, reel) => (s.mode === 'encore' ? 1.2 : s.mode === 'marathon' ? 1 + 0.04 * Math.min(12, reel - 1) : 1);
const ambientFor = (s, reel) =>
  (s.diff === 'beginner' ? 0.85 : 1) * modeHeat(s, reel) * ambientHeat(reel) * (s.perks.brick ? 0.75 : 1) * (hasSet(s, 'wet') ? 0.9 : 1) * (bodyHeat[s.body] || 1) * (s.coolStudio ? 0.9 : 1) * (COND_HEAT[s.cond] || 1);

export function phaseAt(col, step) {
  if (col.tile === T.PRESS) return (col.phase0 + step) % PRESS_CYCLE;
  if (col.tile === T.VENT) return (col.phase0 + step) % VENT_CYCLE;
  if (col.tile === T.WHEEL) return (col.phase0 + step) % WHEEL_CYCLE;
  if (col.tile === T.TRIM) return (col.phase0 + step) % TRIM_CYCLE;
  return 0;
}

// What a fired pot is worth at the ware board, before the streak.
export const potValue = (tier, glazed, reel) => (tier === 2 ? 300 : tier === 1 ? 120 : 0) * reel * (glazed ? 2 : 1);

// ------------------------------------------------------------------ commissions

// One job per reel, chalked on the board. `ev` is the shot event that counts
// toward it; `clean` jobs track the longest clean run instead.
export const COMMISSIONS = [
  { id: 'bridge2', text: 'Bridge two gaps flat', need: 2, ev: 'bridge', from: 1 },
  { id: 'under3', text: 'Slide under three wires', need: 3, ev: 'under', from: 1 },
  { id: 'skim2', text: 'Skim two slip puddles flat', need: 2, ev: 'skim', from: 1 },
  { id: 'bank', text: 'Fire a pot at the ware board', need: 1, ev: 'bank', from: 1 },
  { id: 'clean16', text: 'Shoot 16 clean frames in a row', need: 16, ev: 'clean', from: 1 },
  { id: 'quench', text: 'Quench a drop while bone-dry', need: 1, ev: 'quench', from: 2 },
  { id: 'stamp2', text: 'Get stamped by a press twice', need: 2, ev: 'stamp', from: 2 },
  { id: 'center2', text: 'Centre on a spinning wheel twice', need: 2, ev: 'center', from: 2 },
  { id: 'bankHot', text: 'Fire a bone-dry pot', need: 1, ev: 'bankHot', from: 3 },
  { id: 'squish2', text: 'Land on two ember beetles', need: 2, ev: 'squish', from: 4 },
  { id: 'trim3', text: 'Get past three trimming arms', need: 3, ev: 'trimPass', from: 5 },
  { id: 'wrap2', text: 'Wrap round two drying posts', need: 2, ev: 'wrap', from: 2 },
  { id: 'stretch2', text: 'Stretch a coil over two gaps', need: 2, ev: 'stretch', from: 3 },
  { id: 'dip2', text: 'Dip into two glaze vats', need: 2, ev: 'dip', from: 10 },
  { id: 'pose3', text: 'Strike three new poses in the spotlights', need: 3, ev: 'pose', from: 13 },
];
const FIRST_JOBS = ['bridge2', 'under3', 'skim2'];
export const commissionReward = (reel) => 200 + 100 * reel;

export function pickCommission(seed, reel, prevId = null) {
  const r = makeRng((seed ^ Math.imul(reel, 0x9e3779b1)) >>> 0);
  const pool = COMMISSIONS.filter((c) => (reel === 1 ? FIRST_JOBS.includes(c.id) : c.from <= reel && c.id !== prevId));
  const c = r.pick(pool);
  return { id: c.id, text: c.text, need: c.need, ev: c.ev, prog: 0, done: false, reel };
}

// ------------------------------------------------------------------ level gen

// Every reel's job has to be doable on its bench. The jobs follow from the seed,
// so the generator knows each reel's job ahead of time, and if the bench is
// running out of room before the ware board without enough of what the job
// needs, the next stretch is that thing, set so it can be done.
const JOB_PAT = {
  under3: 'wire',
  stamp2: 'press',
  center2: 'wheel',
  skim2: 'puddle',
  bridge2: 'gap1',
  squish2: 'beetle',
  trim3: 'trim',
  wrap2: 'pole',
  stretch2: 'gap1',
  dip2: 'vat',
  pose3: 'spotRun',
};
// whether column i counts toward a job: a press has to be coming down as Slip
// gets there, and a wheel spinning
function jobCol(cols, i, id) {
  const c = cols[i];
  switch (id) {
    case 'under3':
      return c.tile === T.WIRE;
    case 'stamp2':
      return c.tile === T.PRESS && (c.phase0 + i) % PRESS_CYCLE === 2;
    case 'center2':
      return c.tile === T.WHEEL && wheelSpinning((c.phase0 + i) % WHEEL_CYCLE);
    case 'skim2':
      return c.tile === T.PUDDLE;
    case 'bridge2':
      return c.tile === T.GAP && cols[i - 1]?.tile !== T.GAP && cols[i + 1]?.tile !== T.GAP;
    case 'squish2':
      return c.tile === T.BEETLE;
    case 'trim3':
      return c.tile === T.TRIM;
    case 'wrap2':
      return c.tile === T.POLE;
    case 'stretch2':
      return c.tile === T.GAP && cols[i - 1]?.tile !== T.GAP;
    case 'dip2':
      return c.tile === T.VAT;
    case 'pose3':
      return c.tile === T.SPOT;
  }
  return false;
}
// the job each reel will set, in the same chain endReel follows
export function jobFor(state, reel) {
  state.jobChain ||= {};
  if (state.jobChain[reel]) return state.jobChain[reel];
  const first = state.startReel || 1;
  const job = reel <= first ? pickCommission(state.seed, first) : pickCommission(state.seed, reel, jobFor(state, reel - 1).id);
  state.jobChain[reel] = job;
  return job;
}

function floorCol(item = null) {
  return { tile: T.FLOOR, item, phase0: 0 };
}

// Patterns are always survivable: a flat lump can pass every hazard except a
// two-wide gap, and a two-wide gap is always followed by solid floor to land on.
const PATTERNS = {
  gap1: () => [{ tile: T.GAP }],
  gap2: () => [{ tile: T.GAP }, { tile: T.GAP }],
  // a rope over a gap three wide: too far to leap or to stretch, so grab the rope
  ropeSwing: () => [{ tile: T.ROPE }, { tile: T.GAP }, { tile: T.GAP }, { tile: T.GAP }],
  plate: (r) => Array.from({ length: 1 + r.int(3) }, () => ({ tile: T.PLATE })),
  wire: () => [{ tile: T.WIRE }],
  wireRun: () => [{ tile: T.WIRE }, floorCol(), { tile: T.WIRE }],
  press: (r) => [{ tile: T.PRESS, phase0: r.int(PRESS_CYCLE) }],
  pressPair: (r) => {
    const p = r.int(PRESS_CYCLE);
    return [
      { tile: T.PRESS, phase0: p },
      { tile: T.PRESS, phase0: (p + 2) % PRESS_CYCLE },
    ];
  },
  vent: (r) => [{ tile: T.VENT, phase0: r.int(VENT_CYCLE) }],
  gapPlate: () => [{ tile: T.GAP }, { tile: T.PLATE }],
  // soggy clay can't spring for two frames, so a puddle is always followed by
  // two frames that never need a leap
  puddle: () => [{ tile: T.PUDDLE }, floorCol(), floorCol()],
  puddleGap: () => [{ tile: T.PUDDLE }, { tile: T.GAP }, floorCol(), floorCol()],
  wheel: (r) => [{ tile: T.WHEEL, phase0: r.int(WHEEL_CYCLE) }],
  spinRun: (r) => {
    const p = r.int(WHEEL_CYCLE);
    return [{ tile: T.WHEEL, phase0: p }, floorCol(), { tile: T.WHEEL, phase0: (p + 1) % WHEEL_CYCLE }];
  },
  boardPat: () => [floorCol(), { tile: T.BOARD }, floorCol()],
  // a beetle has to be leapt or landed on, so it always has room to land after it
  beetle: () => [{ tile: T.BEETLE }, floorCol(), floorCol()],
  beetleRun: () => [{ tile: T.BEETLE }, floorCol(), floorCol(), { tile: T.BEETLE }, floorCol(), floorCol()],
  beetleGap: () => [{ tile: T.GAP }, floorCol(), { tile: T.BEETLE }, floorCol(), floorCol()],
  // a low sweep needs a leap, so a trimming arm gets the same landing room
  trim: (r) => [{ tile: T.TRIM, phase0: r.int(TRIM_CYCLE) }, floorCol(), floorCol()],
  // a post needs a coil, so the frames after it never need a leap to take off from
  pole: () => [{ tile: T.POLE }, floorCol()],
  slot: () => [{ tile: T.SLOT }, floorCol()],
  poleRun: () => [{ tile: T.POLE }, floorCol(), { tile: T.POLE }, floorCol()],
  slotPole: () => [{ tile: T.SLOT }, floorCol(), { tile: T.POLE }, floorCol()],
  // a vat is rolled into, floated across or leapt: the frame after is always plain
  vat: () => [{ tile: T.VAT }, floorCol()],
  vatRun: () => [{ tile: T.VAT }, floorCol(), { tile: T.VAT }, floorCol()],
  vatPole: () => [{ tile: T.VAT }, floorCol(), { tile: T.POLE }, floorCol()],
  spot: () => [{ tile: T.SPOT }, floorCol()],
  spotRun: () => [{ tile: T.SPOT }, floorCol(), { tile: T.SPOT }, floorCol(), { tile: T.SPOT }, floorCol()],
  spotVat: () => [{ tile: T.SPOT }, floorCol(), { tile: T.VAT }, floorCol()],
  trimRun: (r) => [
    { tile: T.TRIM, phase0: r.int(TRIM_CYCLE) },
    floorCol(),
    floorCol(),
    { tile: T.TRIM, phase0: r.int(TRIM_CYCLE) },
    floorCol(),
    floorCol(),
  ],
};

// The ware board sits a few frames before the end of every reel.
export const boardDue = (idx) => idx >= reelOf(idx) * SHOTS_PER_REEL - 10;

export function available(reel) {
  const out = [];
  for (let i = 0; i < Math.min(reel, REELS.length); i++) out.push(...REELS[i].unlock);
  // the act's newest tricks turn up a bit more often
  const fresh = reel <= REELS.length ? REELS[reel - 1].unlock : [];
  return out.concat(fresh);
}

// The director chalks a pose on cards over some plain frames of bench. Cues use
// their own hash, not the level's rng, so they never shift the layout.
function placeCues(state, from) {
  const cols = state.cols;
  for (let i = Math.max(from, 1); i < cols.length; i++) {
    const c = cols[i];
    if (c.cueDone) continue;
    c.cueDone = true;
    if (!hasDirector(reelOf(i), state.mode) || c.tile !== T.FLOOR || c.item || i < (state.start || 0) + RUNWAY) continue;
    if (i - (state.lastCue || -99) < (lateIn(i) ? 2 : 4) || hash(state.seed, i, 7) > (lateIn(i) ? 0.7 : 0.42)) continue;
    const prev = cols[i - 1];
    const h = hash(state.seed, i, 8);
    // a leap cue needs plain floor to take off from
    c.cue = h < 0.34 ? 'ball' : h < 0.67 || !prev || prev.tile !== T.FLOOR ? 'flat' : 'spring';
    // with the great kiln also breathing, no ball cue lands on a blast
    if (c.cue === 'ball' && hasKiln(reelOf(i), state.mode) && blastAt(i)) c.cue = 'flat';
    state.lastCue = i;
  }
}

// The slip-caster's moulds: one every fourth frame of its reel, cut in a shape
// that can get through whatever is on the bench there. Like the cues, they use
// their own hash so they never shift the layout.
export const SAFE_SHAPES = {
  [T.FLOOR]: ['ball', 'flat', 'spring', 'coil'],
  [T.GAP]: ['coil', 'spring'],
  [T.WIRE]: ['flat', 'coil'],
  [T.PRESS]: ['flat'],
  [T.PLATE]: ['ball', 'flat', 'coil'],
  [T.VENT]: ['ball', 'flat'],
  [T.PUDDLE]: ['flat', 'coil'],
  [T.WHEEL]: ['ball'],
  [T.BOARD]: ['flat', 'ball'],
  [T.BEETLE]: ['spring'],
  [T.TRIM]: [],
  [T.POLE]: ['coil'],
  [T.SLOT]: ['coil', 'spring'],
  [T.VAT]: ['ball', 'flat', 'spring'],
  [T.SPOT]: ['ball', 'flat', 'spring', 'coil'],
  [T.ROPE]: ['ball', 'flat', 'spring', 'coil'],
};
function placeMoulds(state, from) {
  const cols = state.cols;
  // it looks two frames ahead, so the last two frames wait for the next pass
  for (let i = Math.max(from - 2, 1); i < cols.length - 2; i++) {
    const c = cols[i];
    if (c.mouldDone) continue;
    c.mouldDone = true;
    if (!hasCaster(reelOf(i), state.mode) || !mouldAt(i) || i < (state.start || 0) + RUNWAY || c.cue || c.kind) continue;
    let ok = SAFE_SHAPES[c.tile] || [];
    // a leap has to take off from the frame before, and a wide gap only leaps or stretches
    if (c.tile === T.GAP && (cols[i - 1]?.tile === T.GAP || cols[i + 1]?.tile === T.GAP)) ok = ok.filter((f) => f !== 'flat');
    // over a rope's gap Slip is on the rope, which counts as in the air
    if (c.tile === T.GAP && [1, 2, 3].some((k) => cols[i - k]?.tile === T.ROPE)) ok = ['spring'];
    if (c.tile === T.TRIM) ok = [];
    // a leap takes off from plain bench and needs plain bench under it and to land on
    const plain = (k) => cols[k] && cols[k].tile === T.FLOOR;
    if (!plain(i - 1) || !plain(i + 1) || !plain(i + 2)) ok = ok.filter((f) => f !== 'spring');
    if (c.item === 'drop' && ok.length > 1) ok = ok.filter((f) => f !== 'spring');
    // with the great kiln breathing too, a mould on a blast frame never asks for a ball
    if (hasKiln(reelOf(i), state.mode) && blastAt(i)) ok = ok.filter((f) => f !== 'ball');
    if (!ok.length) continue;
    c.mould = ok[Math.floor(hash(state.seed, i, 21) * ok.length)];
    c.mouldOk = ok; // the shapes it could have asked for, for a caster that learns
  }
}
// The falling gallery: a pot topples onto a plain frame every few frames.
function placeFalls(state, from) {
  const cols = state.cols;
  for (let i = Math.max(from, 1); i < cols.length; i++) {
    const c = cols[i];
    if (c.fallDone) continue;
    c.fallDone = true;
    if (!hasGallery(reelOf(i), state.mode) || c.tile !== T.FLOOR || c.item || c.mould || c.cue || i < (state.start || 0) + RUNWAY) continue;
    if (i - (state.lastFall || -99) < (lateIn(i) ? 2 : 3) || hash(state.seed, i, 23) > (lateIn(i) ? 0.8 : 0.6)) continue;
    c.fall = true;
    state.lastFall = i;
  }
}

export function generate(state, upTo) {
  const r = state.rng;
  const cols = state.cols;
  const from = cols.length;
  // build a whole reel at a time (and a little of the next), so the forks and the
  // kinder ways past the bosses are laid out before Slip gets near them. The bench
  // comes out the same however far ahead it's built.
  if (!state.script && from <= upTo) upTo = Math.max(upTo, reelOf(upTo) * SHOTS_PER_REEL + 2);
  generateCols(state, r, cols, upTo);
  placeCues(state, from);
  placeMoulds(state, from);
  placeFalls(state, from);
  placeHearts(state, from);
  placeKeeps(state);
  placeKind(state);
  placeForks(state);
}

// Keepsakes: one small thing of the potter's left on the bench in each reel of
// a campaign (not the daily), picked up by landing on it in any shape. They are
// story only: no points, no effect on play. Placed by the bench's own hash after
// the bench is built, so they never shift the layout.
export const KEEP_WINDOW = 12;
export const keepAt = (reel) => (reel - 1) * SHOTS_PER_REEL + 10 + Math.floor(hash(reel, 4242) * 26);
// the first plain frame from a keepsake's spot, if the bench is built that far
function keepSpot(cols, r) {
  const c0 = keepAt(r);
  const end = Math.min(c0 + KEEP_WINDOW, cols.length - 1);
  for (let k = c0; k <= end; k++) if (cols[k] && cols[k].tile === T.FLOOR && !cols[k].item) return k;
  return null;
}
function placeKeeps(state) {
  if (!state.story) return;
  const cols = state.cols;
  for (let r = reelOf(state.start); r <= CAMPAIGN_REELS; r++) {
    const c0 = keepAt(r);
    if (c0 >= cols.length) break;
    if ((state.keepsTaken || []).includes(r)) continue;
    const end = Math.min(c0 + KEEP_WINDOW, cols.length - 1);
    let has = false;
    for (let k = c0; k <= end; k++) if (cols[k]?.keep) has = true;
    if (has) continue;
    // the first plain frame of bench from its spot (tiles and items are settled the
    // moment a column is built, so this lands in the same place however the bench
    // was built, hints or no hints)
    for (let k = c0; k <= end; k++) {
      const c = cols[k];
      if (c && c.tile === T.FLOOR && !c.item) {
        c.keep = r;
        break;
      }
    }
  }
}

// Clay hearts: now and then a heart of fresh clay sits on the bench, from reel 2
// on. Placed by the bench's own hash, so they never shift the layout.
// The kinder ways past the bosses, on a campaign take: oil cans for the pugmill,
// a bow at the end of night class, M.'s pot for the great kiln, and chalk marks
// where a coil of clay will steady the gallery's shelves. Each is placed on the
// first plain frame of a short window, the same way however the bench was built.
function placeKind(state) {
  if (!state.kindWays) return;
  const cols = state.cols;
  // the frames where a keepsake lands (worked out the same with or without them)
  const keeps = new Set();
  for (let r = reelOf(state.start || 0); r <= CAMPAIGN_REELS; r++) {
    const k = keepSpot(cols, r);
    if (k !== null) keeps.add(k);
  }
  // (a blank mould keeps off the frames where the real moulds come down)
  // (the bow is Ivo's last cue card, so it takes a cue's place)
  const plain = (c, k, kind) => c && c.tile === T.FLOOR && !c.item && !keeps.has(k) && (!c.cue || kind === 'bow') && !c.fall && !c.mould && !c.kind && !(kind === 'blank' && mouldAt(k));
  const mark = (lo, hi, kind, down = false) => {
    if (Math.max(lo, hi) + 1 >= cols.length || Math.min(lo, hi) < (state.start || 0) + RUNWAY) return;
    const a = Math.min(lo, hi);
    const b = Math.max(lo, hi);
    for (let k = a; k <= b; k++) if (cols[k]?.kind === kind) return;
    // first choice: a plain frame with plain bench after it, so the shape it asks for
    // doesn't fight whatever comes next; then any plain frame (the bow just wants the last)
    for (let k = lo; down ? k >= hi : k <= hi; k += down ? -1 : 1) {
      if (kind !== 'bow' && plain(cols[k], k, kind) && cols[k + 1].tile === T.FLOOR && !cols[k + 1].cue && !cols[k + 1].mould && !cols[k + 1].fall) {
        cols[k].kind = kind;
        cols[k].cue = null;
        return;
      }
    }
    for (let k = lo; down ? k >= hi : k <= hi; k += down ? -1 : 1) {
      if (plain(cols[k], k, kind)) {
        cols[k].kind = kind;
        cols[k].cue = null;
        return;
      }
    }
    // a packed stretch: it takes the place of a mould or a falling pot instead
    for (let k = lo; down ? k >= hi : k <= hi; k += down ? -1 : 1) {
      const c = cols[k];
      if (c && c.tile === T.FLOOR && !c.item && !keeps.has(k) && !c.cue && !c.kind && (c.mould || c.fall)) {
        c.mould = null;
        c.fall = null;
        c.kind = kind;
        return;
      }
    }
  };
  for (let r = reelOf(state.start || 0); r <= CAMPAIGN_REELS; r++) {
    const base = (r - 1) * SHOTS_PER_REEL;
    if (base >= cols.length) break;
    const k = finaleKind(r);
    if (k === 'pugmill') for (const t of OIL_AT) mark(base + t, base + t + KIND_SPAN, 'oil');
    if (k === 'gallery') for (const t of SHIM_AT) mark(base + t, base + t + KIND_SPAN, 'shim');
    if (k === 'kiln') mark(base + MAUD_AT, base + MAUD_AT + KIND_SPAN, 'maud');
    if (k === 'caster') for (const t of BLANK_AT) mark(base + t, base + t + KIND_SPAN, 'blank');
    if (k === 'director') mark(base + SHOTS_PER_REEL - 1, base + BOW_FROM, 'bow', true);
  }
}

function placeHearts(state, from) {
  if (state.script) return;
  const cols = state.cols;
  for (let i = Math.max(from, 1); i < cols.length; i++) {
    const c = cols[i];
    if (c.tile !== T.FLOOR || c.item || c.mould || c.cue || c.fall || reelOf(i) < 2 || i < (state.start || 0) + RUNWAY) continue;
    if (hash(state.seed, i, 91) < 0.014) c.item = 'heart';
  }
}

function generateCols(state, r, cols, upTo) {
  // a scripted bench (the rehearsal, or one from the editor): play it as written, then plain floor
  if (state.script) {
    while (cols.length <= upTo) {
      const k = cols.length - state.start;
      const c = k >= 0 && k < state.script.length ? state.script[k] : null;
      cols.push(c ? { phase0: 0, item: null, ...c } : floorCol());
    }
    return;
  }
  while (cols.length <= upTo) {
    const idx = cols.length;
    if (idx < (state.start || 0) + RUNWAY) {
      cols.push(floorCol(idx === (state.start || 0) + 4 ? 'drop' : null));
      continue;
    }
    const reel = reelOf(idx);
    if (boardDue(idx) && !state.boards[reel]) {
      state.boards[reel] = true;
      cols.push(floorCol(), { tile: T.BOARD, item: null, phase0: 0 }, floorCol());
      continue;
    }
    // breathing room between hazards shrinks as the reels go on (the encore starts tight)
    // a branched reel: a steady bench has more room and water, a wild one is packed
    const br = state.branchReel === reel ? state.branch : null;
    const tight = (state.mode === 'encore' ? reel + 2 : reel) + (br === 'wild' ? 2 : 0);
    const pad0 = Math.max(1, 3 - Math.floor(tight / 2)) + (r.chance(0.35) ? 1 : 0);
    const pad = br === 'steady' ? pad0 + 1 : br === 'wild' ? Math.max(1, pad0 - 1) : pad0;
    for (let i = 0; i < pad; i++) {
      const roll = r();
      const dropOdds = Math.max(0.07, 0.19 - 0.02 * tight) + (br === 'steady' ? 0.07 : 0);
      const glazeOdds = reel >= 2 ? 0.035 : 0;
      const spongeOdds = reel >= 4 ? 0.025 : 0;
      cols.push(
        floorCol(
          roll < dropOdds
            ? 'drop'
            : roll < dropOdds + 0.05
              ? 'scrap'
              : roll < dropOdds + 0.05 + glazeOdds
                ? 'glaze'
                : roll < dropOdds + 0.05 + glazeOdds + spongeOdds
                  ? 'sponge'
                  : null,
        ),
      );
    }
    // the great firing wants pots: every other stretch of its reel is a ware board
    // the encore is remixed: later acts' tricks turn up early
    let name = r.pick(available(state.mode === 'encore' ? Math.min(REELS.length, reel + 6) : br === 'wild' ? Math.min(REELS.length, reel + 3) : reel));
    // from reel 3 some gaps come with a rope (picked by the bench's own hash, so the dice roll on as before)
    if ((name === 'gap1' || name === 'gap2') && reel >= 3 && hash(state.seed, cols.length, 61) < 0.3) name = 'ropeSwing';
    if (hasKiln(reel, state.mode) && (state.kilnPat = (state.kilnPat || 0) + 1) % 2 === 0) name = 'boardPat';
    // rope work: posts and slots turn up far more often
    else if (reel >= 2 && conditionFor(state.seed, reel) === 'ropework' && r.chance(0.45)) name = r.pick(ROPE_PATS.slice(0, reel >= 5 ? 4 : 2));
    // make sure the reel's job can be done before the ware board comes
    const job = jobFor(state, reel);
    let forced = false;
    if (JOB_PAT[job.id] && name !== 'boardPat') {
      const from = (reel - 1) * SHOTS_PER_REEL;
      let have = 0;
      for (let i = Math.max(from, 1); i < cols.length; i++) if (jobCol(cols, i, job.id)) have++;
      const room = reel * SHOTS_PER_REEL - 10 - cols.length;
      if (have < job.need && room < (job.need - have) * 10 + 12) {
        name = JOB_PAT[job.id];
        forced = true;
      }
    }
    for (const c of PATTERNS[name](r)) {
      const col = { phase0: 0, item: null, ...c };
      // a press set to come down, or a wheel to be spinning, as Slip arrives
      const at = cols.length;
      if (forced && col.tile === T.PRESS) col.phase0 = (((2 - at) % PRESS_CYCLE) + PRESS_CYCLE) % PRESS_CYCLE;
      if (forced && col.tile === T.WHEEL) col.phase0 = (((2 - at) % WHEEL_CYCLE) + WHEEL_CYCLE) % WHEEL_CYCLE;
      // a water drop sizzling on a hot plate: worth it, if you can stand the heat
      if (col.tile === T.PLATE && r.chance(0.3)) col.item = 'drop';
      cols.push(col);
    }
    // always land somewhere solid after a gap
    if (name === 'gap2' || name === 'gapPlate' || name === 'gap1' || name === 'ropeSwing') cols.push(floorCol());
  }
}

// ------------------------------------------------------------------ studio tools

// Picked one at a time from a draft after every reel. Each lasts the whole take.
export const PERKS = [
  { id: 'sponge', name: 'Damp sponge', text: 'Water drops cool you 12 degrees more.' },
  { id: 'apron', name: 'Canvas apron', text: 'Gaps and presses take one pellet, not two.' },
  { id: 'pin', name: 'Rolling pin', text: 'Bridges, slides under wires and skims pay double.' },
  { id: 'spare', name: 'Spare clay', text: 'One more pellet now, and room for one more.' },
  { id: 'brick', name: 'Kiln brick', text: 'The kiln warms you a quarter slower.' },
  { id: 'steady', name: 'Steady hand', text: 'The shutter waits 0.15 seconds longer.' },
  { id: 'stamp', name: 'Stamp collector', text: 'Getting stamped pays 250, not 100.' },
  { id: 'thumb', name: "Potter's thumb", text: 'Pots fired at the ware board pay half again.' },
  { id: 'glazer', name: 'Glaze brush', text: 'A fresh glaze coat now and at the start of every reel.' },
  { id: 'knees', name: 'Springy knees', text: 'Bone-dry clay no longer cracks when it leaps.' },
  { id: 'metronome', name: 'Metronome', text: 'Your streak climbs every 6 clean frames, not 8.' },
  { id: 'mallet', name: 'Wooden mallet', text: 'Squishing a beetle pays triple, and beetles skip pancakes.' },
  { id: 'oilcan', name: 'Oil can', text: 'The pugmill grinds forward half as fast.' },
  { id: 'megaphone', name: 'Megaphone', text: "The director's cues pay double, and a missed cue costs no applause." },
  { id: 'gloves', name: 'Kiln gloves', text: 'A perfect pot only needs 82 degrees, and sheds 10 more heat.' },
  { id: 'cushion', name: 'Clay cushion', text: 'Once a reel, a hit costs no clay.' },
];
export const perkInfo = (id) => PERKS.find((p) => p.id === id);
// Every tool belongs to a family. Carry two of a family for its set bonus,
// three for a stronger one.
export const FAMILIES = {
  wet: { name: 'Wet hands', tools: ['sponge', 'glazer', 'brick', 'gloves'], two: 'the kiln warms you 10% slower', three: 'every water drop pays 25' },
  tough: { name: 'Tough clay', tools: ['apron', 'spare', 'cushion', 'knees'], two: 'a fresh glaze coat at every finale', three: 'a pellet back at the start of every act' },
  flair: { name: 'Showmanship', tools: ['pin', 'stamp', 'mallet', 'metronome'], two: 'flourishes pay half again', three: 'your streak climbs a frame sooner' },
  trade: { name: 'The trade', tools: ['thumb', 'steady', 'oilcan', 'megaphone'], two: "each reel's job pays half again", three: 'pots pay a quarter more' },
};
export const familyOf = (id) => Object.keys(FAMILIES).find((f) => FAMILIES[f].tools.includes(id)) || null;
export const setCount = (s, fam) => FAMILIES[fam].tools.filter((t) => s.perks?.[t]).length;
export const hasSet = (s, fam, n = 2) => setCount(s, fam) >= n;
// tools that only matter against one boss
const BOSS_TOOL = { oilcan: 'pugmill', megaphone: 'director' };

// The tools on offer in this take's next draft, never one you already carry.
// Seeded, so a replayed take offers the same draft. `nonce` redraws for a reroll.
export function perkOffer(s, nonce = 0) {
  const r = makeRng((s.seed ^ Math.imul(s.draftNo + 17, 0x85ebca6b) ^ Math.imul(nonce + 1, 0xc2b2ae35)) >>> 0);
  const reel = reelOf(s.step);
  // a boss's tool only helps against a finale that's still to come in this take
  const coming = (kind) => {
    if (s.mode === 'endless') return true;
    for (let r = reel; r <= CAMPAIGN_REELS; r++) if (bossesOf(r, s.mode).includes(kind)) return true;
    return false;
  };
  const ahead = (p) => (BOSS_TOOL[p] ? coming(BOSS_TOOL[p]) : true);
  const pool = PERKS.filter((p) => !s.perks[p.id] && ahead(p.id));
  const out = [];
  while (out.length < s.draftSize && pool.length) out.push(pool.splice(r.int(pool.length), 1)[0].id);
  return out;
}

export function takePerk(s, id) {
  if (!perkInfo(id) || s.perks[id]) return false;
  s.perks[id] = 1;
  s.draftNo++;
  if (s.draftsOwed > 0) s.draftsOwed--;
  if (id === 'spare') {
    s.maxMass += 1;
    s.mass += 1;
  }
  if (id === 'glazer') s.glaze = true;
  return true;
}

export const streakStep = (s) => (s.perks?.metronome ? 6 : 8) - (s.perks && hasSet(s, 'flair', 3) ? 1 : 0);
export const streakOf = (s) => comboMult(s.clean, streakStep(s));

// ------------------------------------------------------------------ clay bodies

// Each clay colour is its own clay body, and each plays a little differently.
export const BODIES = {
  terracotta: { trait: 'even-tempered' },
  porcelain: { trait: 'points +15%, a pellet less' },
  stoneware: { trait: 'heats slower, drinks less' },
  raku: { trait: 'pots +50%, heats faster' },
  celadon: { trait: 'runs hot, drinks through glaze' },
};
const bodyHeat = { stoneware: 0.9, raku: 1.15, celadon: 1.1 };

// ------------------------------------------------------------------ film cans

// A film can lets you reshoot the frame that would have ended the take. You
// earn one for each S grade and each perfect pot, carry two at most, and any
// left at the wrap pay out.
export const CAN_MAX = 2;
export const canPay = (reel) => 500 * actOf(reel);
// An S grade in a row pays more each time: half again, then double, up to triple.
export const streakBonus = (n) => Math.min(3, 1 + 0.5 * Math.max(0, n - 1));

// What a reshoot needs: everything about the take as it was, and the bench just ahead.
// (The take is plain data apart from its bench and its random source, so a
// JSON copy is a faithful one and works on every phone browser.)
export function snapshot(s) {
  const rest = {};
  for (const k of Object.keys(s)) if (k !== 'cols' && k !== 'rng') rest[k] = s[k];
  return { state: JSON.stringify(rest), pos: s.pos, cols: s.cols.slice(s.pos, s.pos + 8).map((c) => ({ ...c })) };
}
export function restore(s, snap) {
  const state = JSON.parse(snap.state);
  for (const k of Object.keys(s)) if (k !== 'cols' && k !== 'rng' && !(k in state)) delete s[k];
  Object.assign(s, state);
  snap.cols.forEach((c, k) => (s.cols[snap.pos + k] = { ...c }));
}

// ------------------------------------------------------------------ the weekly bench

// The ISO week a date falls in, as 2026-W52.
export function weekKey(date) {
  const d = new Date(String(date).slice(0, 10) + 'T12:00:00Z');
  const day = (d.getUTCDay() + 6) % 7; // Monday is 0
  d.setUTCDate(d.getUTCDate() - day + 3); // the week's Thursday
  const year = d.getUTCFullYear();
  const week = Math.ceil((Math.floor((d - Date.UTC(year, 0, 1)) / 86400000) + 1) / 7);
  return `${year}-W${String(week).padStart(2, '0')}`;
}

// This week's bench, the same for everyone: cut from a seeded run of the
// later reels and written out as an editor bench, so it plays like one.
export function weeklyBench(key) {
  let seed = 2166136261;
  for (const ch of 'kilnframe-week:' + key) seed = Math.imul(seed ^ ch.charCodeAt(0), 16777619);
  seed >>>= 0;
  const reel = 4 + (seed % 5) + (seed % 5 >= 2 ? 1 : 0); // 4, 5, 7, 8 or 10: never a finale
  const run = newRun(seed, { startReel: reel });
  const from = run.start + RUNWAY;
  column(run, from + BENCH_MAX + 4);
  const cols = run.cols.slice(from, from + BENCH_MAX).map((c) => ({ tile: c.tile, phase0: c.phase0 || 0, item: c.item || null }));
  // end on plain bench, so the finish line is never mid-hazard
  for (let k = cols.length - 3; k < cols.length; k++) cols[k] = { tile: T.FLOOR, phase0: 0, item: null };
  return parseBench(benchCode(cols));
}

// ------------------------------------------------------------------ dares

// On the tool draft you can take a dare for the coming reel. Keep it and it
// pays; break it and you miss the tool pick after that reel.
export const DARES = [
  { id: 'dry', name: 'No water', text: "Don't drink a single water drop", pay: 1 },
  { id: 'quick', name: 'Quick hands', text: 'Never let the shutter fire on its own', pay: 1 },
  { id: 'clean', name: 'Untouched', text: 'Get through without a single hit', pay: 1.5 },
  { id: 'round', name: 'Stay round', text: 'Never go flat', pay: 0.75 },
  { id: 'hot', name: 'Run hot', text: 'End the reel leather-hard or hotter', pay: 1.5 },
  { id: 'potter', name: 'Fire a pot', text: 'Fire a pot at the ware board', pay: 1.25 },
];
export const dareInfo = (id) => DARES.find((d) => d.id === id);
// harder dares pay more
export const darePay = (reel, id) => Math.round(400 * actOf(reel) * (DARES.find((d) => d.id === id)?.pay || 1));

// the dare on offer for the reel about to start, or null
export function dareOffer(s) {
  if ((s.mode !== 'campaign' && s.mode !== 'endless' && s.mode !== 'encore') || s.script) return null;
  const reel = reelOf(s.step);
  // the slip-caster and the falling gallery need a pancake
  const pool = DARES.filter((d) => !(d.id === 'round' && (hasCaster(reel, s.mode) || hasGallery(reel, s.mode))));
  return pool[Math.floor(hash(s.seed, reel, 31) * pool.length)].id;
}
export function takeDare(s, on = true) {
  const id = dareOffer(s);
  if (!id) return false;
  s.dare = on ? { id, reel: reelOf(s.step), broken: false, pots: 0 } : null;
  return true;
}

// ------------------------------------------------------------------ the shop

// Permanent upgrades bought with kiln coins between takes.
export const UPGRADES = [
  { id: 'clay', name: 'Bigger lump', text: 'Start every take with one more pellet of clay.', costs: [30, 90, 180] },
  { id: 'film', name: 'Slow film stock', text: 'The shutter waits 0.1 seconds longer, per level.', costs: [25, 75, 150] },
  { id: 'cool', name: 'Studio fan', text: 'Start stone cold, and heat up 10% slower.', costs: [45] },
  { id: 'kit', name: 'Glaze kit', text: 'Start every take wearing a glaze coat.', costs: [70] },
  { id: 'redo', name: 'Second opinion', text: 'Swap one tool draft for a fresh one, once a take.', costs: [60] },
  { id: 'box', name: 'Bigger toolbox', text: 'Choose from four tools after each reel, not three.', costs: [120] },
  { id: 'jar', name: 'Coin jar', text: 'Every take pays a fifth more kiln coins.', costs: [100] },
  { id: 'apprentice', name: 'Apprentice', text: 'Start every take with a free tool to pick.', costs: [150] },
  { id: 'can', name: 'Spare film can', text: 'Start every take with a film can for one reshoot.', costs: [140] },
];
export const upgradeCost = (id, level) => UPGRADES.find((u) => u.id === id)?.costs[level] ?? null;

// Kiln coins a finished take pays into the shop. The score part grows with
// the square root, so a long take pays well without dwarfing everything else.
export function wagesFor(s, upg = {}) {
  if (s.mode === 'rehearsal' || (s.mode === 'custom' && !s.weekly)) return 0;
  const grades = s.grades.reduce((n, g) => n + (g.grade === 'S' ? 2 : g.grade === 'A' ? 1 : 0), 0);
  const base =
    Math.floor(Math.sqrt(s.score) / 6) +
    2 * s.jobs +
    s.pots.length +
    6 * s.escapes +
    5 * (s.ovations || 0) +
    (s.firings || 0) * 10 +
    8 * (s.perfectCasts || 0) +
    8 * (s.showsSaved || 0) +
    3 * (s.daresWon || 0) +
    ROAD_COIN * (s.coinsFound || 0) +
    s.grades.length +
    grades +
    (s.won ? 25 : 0);
  return Math.round(base * (upg.jar ? 1.2 : 1));
}

// ------------------------------------------------------------------ reel grades

export function gradeReel(st, jobDone) {
  if (st.hurts === 0 && jobDone && st.autos <= 4) return 'S';
  if (st.hurts <= 1 && jobDone) return 'A';
  if (st.hurts <= 3 || jobDone) return 'B';
  return 'C';
}
export const gradeBonus = (grade, reel) => ({ S: 250, A: 120, B: 40, C: 0 })[grade] * reel;

// ------------------------------------------------------------------ the pugmill

export const PUG_START = 6;
export const PUG_MAX = 7;
// how far it grinds forward on its own each frame: faster in later acts
export const pugGrind = (s, reel) => (0.2 + 0.05 * (actOf(reel) - 1)) * (s.perks.oilcan ? 0.5 : 1);
export const escapeBonus = (reel, bites) => Math.max(150, 500 * actOf(reel) - 200 * bites);

// ------------------------------------------------------------------ the director

export const APPLAUSE_START = 3;
export const APPLAUSE_MAX = 6;
export const cuePay = (reel) => 75 * actOf(reel);
export const ovationBonus = (reel, applause) => applause * 100 * actOf(reel);
export const PERFECT_HEAT = 88;

// ------------------------------------------------------------------ state

// opts: { mode: 'campaign' | 'endless', startReel, upg: { clay, film, cool, kit, box, redo } }
export function newRun(seed = (Math.random() * 2 ** 32) >>> 0, opts = {}) {
  const upg = opts.upg || {};
  const startReel = Math.max(1, opts.startReel || 1);
  const start = (startReel - 1) * SHOTS_PER_REEL;
  const s = {
    seed,
    mode: opts.mode || 'campaign',
    rng: makeRng(seed),
    cols: [],
    boards: {},
    start,
    startReel,
    step: start,
    pos: start,
    form: 'ball', // shape shown this frame
    ground: 'ball', // last shape used on the ground
    air: 0, // columns still to pass in the air
    inAir: false,
    rope: null, // the rope Slip is climbing across, by its column
    heat: upg.cool ? 0 : 6,
    body: BODIES[opts.body] ? opts.body : 'terracotta',
    cans: upg.can ? 1 : 0,
    reshoots: 0,
    sStreak: 0,
    mass: START_MASS + (upg.clay || 0) - (opts.body === 'porcelain' ? 1 : 0),
    maxMass: MAX_MASS,
    score: 0,
    clean: 0, // shots in a row without damage
    bestCombo: 1,
    stamps: 0,
    cracks: 0,
    glaze: !!upg.kit, // wearing a glaze coat
    soggy: 0, // frames left too soggy to spring
    pots: [], // pots fired at the ware boards: { tier, glazed, reel, heat }
    jobs: 0, // commissions finished
    centred: 0,
    squished: 0,
    escapes: 0,
    bites: 0,
    perks: {},
    draftSize: upg.box ? 4 : 3,
    rerolls: upg.redo ? 1 : 0,
    shutterBonus: 0.1 * (upg.film || 0),
    coolStudio: !!upg.cool,
    boss: null, // { gap, bites } while the pugmill chases
    director: null, // { applause, hits, misses } while the director watches
    cond: conditionFor(seed, startReel), // this reel's studio condition
    cushionUsed: false,
    flourish: { kinds: [], last: -99 },
    flourishes: 0,
    perfects: 0,
    ovations: 0,
    cues: 0,
    cleanEscapes: 0,
    daily: !!opts.daily,
    reelStats: { hurts: 0, autos: 0 },
    grades: [], // { reel, grade, pts }
    kiln: null, // { pots, blasts } during the great firing
    firings: 0,
    caster: null, // { cast, missed } while the slip-caster's moulds come down
    gallery: null, // { saved, smashed } while the gallery shelves topple
    casts: 0,
    catches: 0,
    perfectCasts: 0,
    showsSaved: 0,
    dare: null,
    daresWon: 0,
    daresLost: 0,
    spots: [],
    posed: [],
    // tool drafts owed: one after every reel, two per act you skip ahead, one from the apprentice
    draftsOwed: 2 * (actOf(startReel) - 1) + (upg.apprentice ? 1 : 0),
    draftNo: 0,
    commission: null,
    slow: opts.slow || 1,
    // beginner, normal or brisk; the shared benches (daily, weekly) are always normal
    diff: opts.daily || opts.weekly ? 'normal' : opts.diff || 'normal',
    caught: false, // a beginner's one caught hit per reel
    alive: true,
    won: false,
    cause: null,
    last: null, // events from the latest shot, for the renderer and audio
    // your masterpiece: a pot that takes a band of clay for every reel of a campaign
    piece: opts.mode === 'campaign' || !opts.mode ? (opts.daily ? null : newPiece(startReel)) : null,
    // the potter's keepsakes lie about the bench on a campaign take
    story: (opts.mode === 'campaign' || !opts.mode) && !opts.daily,
    keepsTaken: [],
    friends: [], // bosses won over the kinder way, on a campaign take
    kindWays: (opts.mode === 'campaign' || !opts.mode) && !opts.daily,
    marks: { stamp: 0, burn: 0, crack: 0 }, // what the clay remembers
  };
  s.maxMass = Math.max(s.maxMass, s.mass);
  s.commission = pickCommission(seed, startReel);
  if (hasPugmill(startReel, s.mode)) s.boss = { gap: PUG_START, bites: 0 };
  if (hasDirector(startReel, s.mode)) s.director = { applause: APPLAUSE_START, hits: 0, misses: 0 };
  if (hasKiln(startReel, s.mode)) s.kiln = { pots: 0, blasts: 0 };
  if (hasCaster(startReel, s.mode)) s.caster = { cast: 0, missed: 0 };
  if (hasGallery(startReel, s.mode)) s.gallery = { saved: 0, smashed: 0 };
  // the endless kiln: one long reel, no jobs or conditions, two tools to start
  if (s.mode === 'marathon') {
    s.commission = null;
    s.cond = null;
    s.draftsOwed = 2 + (upg.apprentice ? 1 : 0);
  }
  s.weekly = !!opts.weekly;
  // scripted benches: the rehearsal, or a bench from the editor
  if (s.mode === 'rehearsal' || s.mode === 'custom' || s.mode === 'puzzle') {
    const pz = s.mode === 'puzzle' ? puzzleInfo(opts.puzzle) : null;
    const body = s.mode === 'rehearsal' ? REHEARSAL : pz ? parseBench(pz.code) : opts.bench || [];
    const lead = s.mode === 'rehearsal' ? 3 : pz ? 2 : RUNWAY;
    s.script = [...Array.from({ length: lead }, () => ({ tile: T.FLOOR })), ...body];
    s.finish = start + s.script.length + 2;
    s.commission = null;
    s.cond = null;
    s.boss = s.director = s.kiln = s.caster = s.gallery = null;
    s.draftsOwed = 0;
    s.heat = s.mode === 'rehearsal' ? 20 : s.heat;
    if (pz) {
      // a puzzle: one pellet of clay, so any hit ends it, and only so many changes of shape
      s.puzzle = pz.id;
      s.budget = pz.par + 1;
      s.par = pz.par;
      s.needPots = pz.pots || 0;
      s.mass = 1;
      s.maxMass = 3;
      s.heat = pz.heat ?? 20;
      s.glaze = false;
      s.perks = {};
      s.diff = 'normal';
      s.cans = 0;
    }
  }
  generate(s, start + 40);
  return s;
}

export const column = (s, i) => {
  generate(s, i + 2);
  return s.cols[i];
};

// Bonus events: anything that shows off. They push the pugmill back.
export const SHOWY = new Set(['bridge', 'under', 'stamp', 'close', 'clear', 'center', 'skim', 'squish', 'vault', 'duck', 'quench', 'bank', 'hop', 'cue', 'brace', 'wrap', 'thread', 'stretch', 'slither', 'dip', 'float', 'pose', 'cast', 'catch', 'superleap', 'whip']);

// How many gap columns in a row this one is part of.
function gapRun(s, i) {
  let a = i;
  let b = i;
  while (a > 0 && laneCol(s, a - 1).tile === T.GAP) a--;
  while (laneCol(s, b + 1).tile === T.GAP) b++;
  return b - a + 1;
}

// Take one shot. `choice` is the shape picked for this frame, or null when the
// shutter fired on its own. `quick` (0..1) is how much shutter time was left,
// which pays a small bonus for snappy play.
// `big` is a held press (Tap or hold, in Options): the same shape, pushed further.
//   SPRING  a high leap: a frame longer in the air
//   FLAT    spread wide: bridges a gap two wide
//   COIL    a long rope: stretches over a gap three wide
//   BALL    tucked hard: bowls a beetle over, centres a wheel for double, drinks deep
// Each costs a little heat, the effort of it.
export const BIG_HEAT = { spring: 6, flat: 5, coil: 3, ball: 4 };
export function shoot(s, choice, quick = 0, big = false) {
  if (!s.alive) return [];
  const ev = [];
  let bigNow = false; // a held press, on the ground, in the shape that was held
  const reel = reelOf(s.step);
  const tier = tierOf(s.heat);
  const prevForm = s.form;
  const P = s.perks;
  let hurt = 0;
  let bonus = 0;
  let soggySet = false;
  const pay = (k, pts, extra = {}) => {
    if (s.cond === 'ropework' && COIL_MOVES.has(k)) pts *= 2;
    // stamped clay: dense, so flat moves pay more and ball moves less
    const st = markOf(s, 'stamp');
    if (st && FLAT_PAYS.has(k)) pts = Math.round(pts * (1 + 0.2 * st));
    else if (st && BALL_PAYS.has(k)) pts = Math.round(pts * (1 - 0.2 * st));
    bonus += pts;
    ev.push({ k, pts, ...extra });
  };

  // Losing clay. A glaze coat takes the hit instead and shatters.
  const lose = (n, k, extra = {}) => {
    hurt++;
    if (s.mode === 'rehearsal') {
      // practice: nothing is lost, the film winds back instead
      ev.push({ k, ...extra, saved: true, practice: true });
      return false;
    }
    if (s.cond === 'critic') {
      s.score = Math.max(0, s.score - 150);
      ev.push({ k: 'tut', pts: -150 });
    }
    // beginner: the first hit of every reel is caught by the animator's hand
    if (s.diff === 'beginner' && !s.caught) {
      s.caught = true;
      ev.push({ k, ...extra, saved: true, caught: true });
      return false;
    }
    if (P.cushion && !s.cushionUsed) {
      s.cushionUsed = true;
      ev.push({ k, ...extra, saved: true, cushion: true });
      return false;
    }
    if (s.glaze) {
      s.glaze = false;
      ev.push({ k, ...extra, saved: true });
      ev.push({ k: 'shatter' });
      return false;
    }
    s.mass -= n;
    ev.push({ k, ...extra });
    return true;
  };
  const crack = (extra) => {
    if (lose(1, 'crack', extra)) s.cracks++;
  };
  // a boss won over: a friend for the rest of the take
  const befriend = (who) => {
    const fr = (s.friends ||= []);
    if (fr.includes(who)) return;
    fr.push(who);
    pay('friend', friendPay(reel), { who });
    if (who === 'caster') {
      s.maxMass++;
      s.mass++;
    }
  };

  // pick up what sits on a column: on the ground, or snatched by a rope whip
  const collect = (c, f) => {
    if (c.item === 'drop') {
      let cool = (f === 'flat' ? 36 : f === 'coil' ? 30 : 26) + (P.sponge ? 12 : 0) + (s.cond === 'humid' ? 10 : 0) + (bigNow && f === 'ball' ? 10 : 0);
      if (s.glaze && s.body !== 'celadon') cool = Math.round(cool / 2); // glaze seals the clay (celadon drinks through it)
      if (s.body === 'stoneware') cool = Math.round(cool * 0.65);
      cool = Math.round(cool * coolBy(s));
      const dry = tierOf(s.heat) === 2;
      s.heat -= cool;
      c.item = null;
      ev.push({ k: 'drink', cool });
      if (hasSet(s, 'wet', 3)) pay('wetset', 25);
      if (dry) {
        // quenching bone-dry clay: a thrill, and a thermal shock unless you spread out
        pay('quench', 40);
        if (f === 'ball') crack({ shock: true });
      }
    } else if (c.item === 'coin') {
      // a kiln coin up on the high road
      c.item = null;
      s.coinsFound = (s.coinsFound || 0) + 1;
      pay('coin', 60);
    } else if (c.item === 'sponge') {
      // a studio sponge: a big, gentle cool-down that never shocks
      c.item = null;
      const sp = Math.round(45 * coolBy(s));
      s.heat -= sp;
      ev.push({ k: 'sponge', cool: sp });
    } else if (c.item === 'heart') {
      // a clay heart: two hearts of fresh clay back, or points when you're full
      c.item = null;
      if (s.mass < s.maxMass) {
        const n = Math.min(2, s.maxMass - s.mass);
        s.mass += n;
        ev.push({ k: 'heart', n });
      } else {
        pay('heart', 80);
      }
    } else if (c.item === 'scrap') {
      c.item = null;
      if (s.mass < s.maxMass) {
        s.mass += 1;
        ev.push({ k: 'scrap' });
      } else {
        pay('scrap', 40);
      }
    } else if (c.item === 'glaze') {
      c.item = null;
      if (s.glaze) {
        pay('glaze', 40);
      } else {
        s.glaze = true;
        ev.push({ k: 'glaze' });
      }
    }
  };

  let pick = choice || s.ground;
  const wasGround = s.air === 0 && !s.inAir;
  // a puzzle bench allows only so many changes of shape: with none left, Slip
  // holds the shape it's in (picks in the air, and the landing, are free)
  if (s.budget !== undefined && s.budget !== null && wasGround && pick !== prevForm) {
    if (s.budget <= 0) {
      pick = prevForm;
      ev.push({ k: 'nochange' });
    } else s.budget--;
  }
  if (s.air === 0 && pick === 'spring') {
    if (s.inAir) {
      pick = s.ground; // can't take off from mid-air; land in your last shape
    } else if (s.soggy > 0) {
      pick = s.ground; // too heavy with slip to leap
      ev.push({ k: 'soggy' });
      if (s.budget !== undefined && s.budget !== null && pick === prevForm && !ev.some((e) => e.k === 'nochange')) s.budget++;
    } else {
      s.air = 2;
      ev.push({ k: 'jump' });
      if (big && choice === 'spring') {
        // held: a high leap, one frame longer in the air
        s.air = 3;
        s.heat += BIG_HEAT.spring;
        ev.push({ k: 'big', form: 'spring' });
      }
      if (tier === 2 && !P.knees) crack();
      // leaping from the rope's own frame: grab it and climb across the gap
      if (laneCol(s, s.pos).tile === T.ROPE && laneCol(s, s.pos + 1).tile === T.GAP) {
        s.air = gapRun(s, s.pos + 1);
        s.rope = s.pos;
        pay('grab', 30);
      } else if (prevForm === 'flat' && wasGround) {
        // combo, flat into spring: squashed clay springs harder. The super leap
        // stretches over a third square when the plain leap would land in a gap.
        s.superLeap = true;
        if (laneCol(s, s.pos + 3).tile === T.GAP) {
          s.air = 3;
          pay('superleap', 40);
        } else pay('springboard', 10);
      }
    }
  } else if (s.rope !== null && s.rope !== undefined && s.air > 0 && choice === 'spring') {
    // on the rope: SPRING climbs hand over hand for a little extra
    pay('climb', 20);
  } else if (s.air > 0 && s.inAir && choice === 'spring') {
    // let go: SPRING again in mid-leap drops Slip onto the next frame, in the
    // shape picked for landing, when that frame is plain floor. Over a gap or
    // anything else the leap carries on, so a double tap can't drop you in.
    if (laneCol(s, s.pos + 1).tile === T.FLOOR) {
      s.air = 0;
      pick = s.ground;
      s.drops = (s.drops || 0) + 1;
      ev.push({ k: 'drop' });
    } else ev.push({ k: 'nodrop' });
  }

  s.step++;
  s.pos++;
  // the high road: up onto the shelf by passing over its first frame in the air,
  // and back down to the bench where it ends
  const here = column(s, s.pos);
  if (s.lane === 'high' && !here.hTile) {
    s.lane = null;
    ev.push({ k: 'roadDown' });
  } else if (s.lane !== 'high' && here.hStart && s.air > 0) {
    s.lane = 'high';
    s.roads = (s.roads || 0) + 1;
    ev.push({ k: 'roadUp' });
  }
  const col = s.lane === 'high' && here.hTile ? highOf(here) : here;
  const ph = phaseAt(col, s.step);

  if (s.air > 0) {
    // airborne: pass over this column
    s.air--;
    s.inAir = true;
    s.form = 'spring';
    // leaping onto the rope's frame: grab it on the way past
    if (col.tile === T.ROPE && (s.rope === null || s.rope === undefined) && laneCol(s, s.pos + 1).tile === T.GAP) {
      s.air = gapRun(s, s.pos + 1);
      s.rope = s.pos;
      pay('grab', 30);
    }
    if (choice && choice !== 'spring') s.ground = choice; // pre-pick the landing shape
    if (col.tile === T.WIRE) {
      lose(1, 'cut', { air: true });
    } else if (col.tile === T.VENT && ph === 2) {
      s.heat += 10 * heatIn(s);
      ev.push({ k: 'singe' });
    } else if (col.tile === T.GAP || col.tile === T.SLOT || col.tile === T.VAT) {
      pay('clear', 15);
    } else if (col.tile === T.POLE) {
      lose(1, 'bonk', { air: true });
    } else if (col.tile === T.BEETLE && !col.dead && !col.fled) {
      pay('hop', 15);
    } else if (col.tile === T.TRIM) {
      if (trimLow(ph)) {
        pay('vault', 25);
        ev.push({ k: 'trimPass' });
      } else lose(1, 'trimmed', { air: true });
    }
  } else {
    const landing = s.inAir;
    s.inAir = false;
    s.rope = null;
    s.superLeap = false;
    const f = pick === 'flat' || pick === 'coil' ? pick : 'ball';
    bigNow = !!big && !landing && choice === f;
    if (bigNow) {
      s.heat += BIG_HEAT[f];
      ev.push({ k: 'big', form: f });
    }
    if (landing) ev.push({ k: 'land', form: f });
    // bone-dry clay cracks when it is reshaped
    if (tier === 2 && !landing && f !== s.ground) crack();
    if (f !== prevForm && !landing) ev.push({ k: 'morph', from: prevForm, to: f });
    s.form = f;
    s.ground = f;

    switch (col.tile) {
      case T.GAP: {
        const prev = laneCol(s, s.pos - 1);
        const next = laneCol(s, s.pos + 1);
        if (f === 'coil' && gapRun(s, s.pos) <= (bigNow ? 3 : 2)) {
          // a rope of clay reaches across, a frame at a time (a held coil reaches further)
          pay('stretch', bigNow ? 45 : 30);
        } else if (f === 'flat' && bigNow && gapRun(s, s.pos) <= 2) {
          // spread wide: a pancake that spans two frames of gap
          pay('bridge', P.pin ? 140 : 70);
        } else if (f === 'flat' && prev.tile !== T.GAP && next.tile !== T.GAP) {
          pay('bridge', P.pin ? 100 : 50);
        } else {
          lose(P.apron ? 1 : 2, 'fall');
          // through a break in the shelf: back down on the bench
          if (col.high) {
            s.lane = null;
            ev.push({ k: 'roadFall' });
          }
        }
        break;
      }
      case T.PLATE: {
        const h = Math.round((f === 'flat' ? 15 : f === 'coil' ? 12 : 8) * heatIn(s));
        s.heat += h;
        ev.push({ k: 'sizzle', heat: h });
        break;
      }
      case T.WIRE:
        if (f === 'flat' || f === 'coil') pay('under', P.pin ? 60 : 30);
        else lose(1, 'cut', { air: false });
        break;
      case T.PRESS:
        if (ph === 2) {
          if (f === 'flat') {
            s.stamps++;
            pay('stamp', P.stamp ? 250 : 100);
          } else {
            lose(P.apron || f === 'coil' ? 1 : 2, 'squash');
          }
        } else if (ph === 1 || ph === 3) {
          pay('close', 25);
        }
        break;
      case T.VENT:
        if (ph === 2) {
          const h = Math.round((f === 'flat' ? 30 : f === 'coil' ? 26 : 22) * heatIn(s));
          s.heat += h;
          ev.push({ k: 'flare', heat: h });
        } else if (ph === 1) {
          s.heat += 3;
        }
        break;
      case T.PUDDLE:
        s.heat -= 10;
        if (f === 'flat') {
          pay('skim', P.pin ? 40 : 20);
        } else if (f === 'coil') {
          pay('slither', 20);
        } else {
          s.soggy = 2;
          soggySet = true;
          if (s.mass < s.maxMass) {
            s.mass += 1;
            ev.push({ k: 'soak' });
          } else {
            pay('soak', 20);
          }
        }
        break;
      case T.WHEEL:
        if (wheelSpinning(ph)) {
          if (f === 'ball') {
            s.heat += 4; // friction
            s.centred++;
            pay('center', bigNow ? 120 : 60);
          } else {
            lose(1, 'flung');
          }
        }
        break;
      case T.BEETLE:
        if (col.dead || col.fled) break;
        if (landing) {
          // came down right on top of it
          col.dead = true;
          s.squished++;
          pay('squish', P.mallet ? 240 : 80);
        } else if (f === 'ball' && bigNow) {
          // a hard little ball bowls it over before it can sting
          col.fled = true;
          pay('bowl', 50);
        } else if (f === 'flat' && P.mallet) {
          // it skitters off rather than walk through a pancake
          col.fled = true;
          ev.push({ k: 'skitter' });
        } else {
          // it stings, then scuttles away: it doesn't walk on through Slip
          col.fled = true;
          s.heat += 12 * heatIn(s);
          lose(1, 'burn');
        }
        break;
      case T.TRIM:
        if (trimLow(ph)) {
          lose(1, 'trimmed', { air: false, low: true });
        } else if (f === 'flat' || f === 'coil') {
          pay('duck', 30);
          ev.push({ k: 'trimPass' });
        } else {
          lose(1, 'trimmed', { air: false, low: false });
        }
        break;
      case T.POLE:
        if (f === 'coil') {
          pay('wrap', 60);
        } else {
          lose(1, 'bonk', { air: false });
        }
        break;
      case T.SLOT:
        if (f === 'coil') pay('thread', 40);
        else lose(1, 'bonk', { air: false, slot: true });
        break;
      case T.VAT:
        if (f === 'ball') {
          // dunked in glaze: a fresh coat, and a little cooler
          s.heat -= 12;
          if (s.glaze) pay('dip', 40);
          else {
            s.glaze = true;
            pay('dip', 20);
            ev.push({ k: 'glaze', dipped: true });
          }
        } else if (f === 'flat') {
          pay('float', 25);
        } else {
          lose(1, 'sunk');
        }
        break;
      case T.BOARD:
        if (f === 'flat') {
          const t = tierOf(s.heat);
          if (t === 0) {
            ev.push({ k: 'toowet' });
          } else if (s.mass <= 1 && !s.kiln) {
            ev.push({ k: 'thin' });
          } else {
            const perfect = s.heat >= (P.gloves ? PERFECT_HEAT - 6 : PERFECT_HEAT) - (hasFriend(s, 'kiln') ? 4 : 0);
            const condPot = s.cond === 'heatwave' ? 1.5 : s.cond === 'draught' ? 2 / 3 : 1;
            const pts = Math.round(potValue(t, s.glaze, reel) * (P.thumb ? 1.5 : 1) * (hasSet(s, 'trade', 3) ? 1.25 : 1) * (s.body === 'raku' ? 1.5 : 1) * (perfect ? 1.5 : 1) * condPot);
            if (!s.kiln) s.mass -= 1; // the great kiln fires them from its own clay
            s.pots.push({ tier: t, glazed: s.glaze, reel, heat: Math.round(s.heat), perfect });
            if (s.kiln) s.kiln.pots++;
            s.heat -= (t === 2 ? 40 : 20) + (P.gloves ? 10 : 0); // the dry skin goes with the pot
            if (perfect) {
              s.perfects++;
              if (s.cans < CAN_MAX) {
                s.cans++;
                ev.push({ k: 'can', why: 'perfect' });
              }
            }
            pay('bank', pts, { tier: t, glazed: s.glaze, perfect });
            if (t === 2) ev.push({ k: 'bankHot' });
            s.glaze = false;
          }
        }
        break;
    }

    collect(col, f);
    if (col.high) col.base.hItem = col.item;
    // a keepsake of the potter's: picked up in any shape, and nothing else happens
    if (col.keep && s.story) {
      ev.push({ k: 'keepsake', reel: col.keep });
      s.keepsTaken.push(col.keep);
      col.keep = null;
    }

    // the kinder ways past the bosses
    if (col.kind && !col.took && s.kindWays) {
      if (col.kind === 'oil' && s.boss && !s.boss.friend) {
        if (f === 'ball') {
          // rolled through the oil can: Mungo gets a drink of it and eases off
          col.took = true;
          const b = s.boss;
          b.oil = (b.oil || 0) + 1;
          b.gap = Math.min(PUG_MAX, b.gap + 2);
          pay('oil', 30, { n: b.oil });
          if (b.oil >= OILS) {
            b.friend = true;
            b.gap = PUG_MAX;
            befriend('mungo');
          }
        } else col.kindMissed = true;
      } else if (col.kind === 'maud' && s.kiln && !s.kiln.maud) {
        if (f === 'flat') {
          // M.'s pot, lifted flat so it doesn't roll: now get it to a ware board in one piece
          col.took = true;
          s.kiln.carry = true;
          s.kiln.maud = 'carried';
          ev.push({ k: 'maudPot' });
        } else col.kindMissed = true;
      } else if (col.kind === 'shim' && s.gallery && !s.gallery.steady) {
        if (f === 'coil') {
          // a coil of soft clay pressed under the wobbling shelf
          col.took = true;
          const g = s.gallery;
          g.shims = (g.shims || 0) + 1;
          pay('shim', 30, { n: g.shims });
          if (g.shims >= SHIMS) {
            g.steady = true;
            befriend('town');
          }
        } else col.kindMissed = true;
      }
    }
    // M.'s pot goes in on a ware board, carried flat
    if (col.tile === T.BOARD && f === 'flat' && s.kiln?.carry && !hurt) {
      s.kiln.carry = false;
      s.kiln.maud = 'fired';
      befriend('kiln');
    }

    // combos on the ground: two shapes on two frames in a row make a move of their own
    if (!landing && wasGround && f !== prevForm && s.alive) {
      if (prevForm === 'ball' && f === 'coil') {
        // ball into coil: the rope whip lashes the frame ahead
        const ahead = laneCol(s, s.pos + 1);
        if (ahead.tile === T.BEETLE && !ahead.dead && !ahead.fled) {
          ahead.fled = true;
          pay('whip', 50, { hit: 'beetle' });
        } else if (ahead.tile === T.ROPE && laneCol(s, s.pos + 2).tile === T.GAP) {
          // lassoes the rope and swings across from here
          s.rope = s.pos + 1;
          s.air = 1 + gapRun(s, s.pos + 2);
          pay('whip', 40, { hit: 'rope' });
        } else if (ahead.item) {
          const it = ahead.item;
          collect(ahead, f);
          if (ahead.high) ahead.base.hItem = ahead.item;
          pay('whip', 20, { hit: it });
        } else ev.push({ k: 'whipMiss' });
      } else if (prevForm === 'coil' && f === 'ball' && (s.coilRun || 0) >= 2) {
        // coil into ball, after two frames or more as a coil: the spin-out flings off heat
        s.heat -= SPIN_COOL;
        pay('spin', 10);
      }
    }
    s.coilRun = f === 'coil' ? (prevForm === 'coil' && !landing ? (s.coilRun || 0) + 1 : 1) : 0;
  }

  // the director's cue for this frame: the pose Slip is in as the shutter fires
  const d = s.director;
  if (d && col.cue) {
    const pose = s.inAir ? 'spring' : s.form;
    if (pose === col.cue) {
      d.hits++;
      s.cues++;
      d.applause = Math.min(APPLAUSE_MAX, d.applause + 1);
      pay('cue', cuePay(reel) * (P.megaphone ? 2 : 1), { pose });
    } else {
      d.misses++;
      if (!P.megaphone) d.applause--;
      ev.push({ k: 'miss', want: col.cue, pose });
      if (d.applause <= 0) {
        lose(1, 'booed');
        d.applause = 2;
      }
    }
  }

  // a gallery spotlight: a pose you haven't struck in the last three pays well
  if (col.tile === T.SPOT) {
    const pose = s.inAir ? 'spring' : s.form;
    const sp = (s.spots ||= []);
    const fresh = !sp.includes(pose);
    s.posed ||= [];
    if (!s.posed.includes(pose)) s.posed.push(pose);
    pay('pose', fresh ? 60 : 15, { pose, fresh });
    sp.push(pose);
    if (sp.length > 3) sp.shift();
  }

  // the bow at the end of night class: flat, with the house still with you
  if (d && col.kind === 'bow' && !col.took && s.kindWays) {
    const pose = s.inAir ? 'spring' : s.form;
    col.took = true;
    if (pose === 'flat' && d.applause >= BOW_APPLAUSE) {
      d.bowed = true;
      befriend('ivo');
    } else {
      col.kindMissed = true;
      ev.push({ k: 'bowMiss', why: pose === 'flat' ? 'applause' : 'pose' });
    }
  }

  // a blank mould: whatever shape Slip is, the caster takes a cast of it
  if (s.caster && col.kind === 'blank' && !col.took && s.kindWays) {
    const pose = s.inAir ? 'spring' : s.form;
    const o = (s.caster.originals ||= []);
    col.took = true;
    col.cast = pose;
    if (!o.includes(pose)) {
      o.push(pose);
      pay('original', 40, { pose, n: o.length });
      if (o.length >= ORIGINALS && !s.caster.friend) {
        s.caster.friend = true;
        befriend('caster');
      }
    } else ev.push({ k: 'copy', pose });
  }

  // the slip-caster's mould comes down: be the shape cut in it
  if (s.caster && col.mould) {
    const pose = s.inAir ? 'spring' : s.form;
    if (pose === col.mould) {
      s.caster.cast++;
      s.casts++;
      pay('cast', castPay(reel), { pose });
    } else if (s.caster.friend) {
      // a friend lifts the mould for you
      ev.push({ k: 'spared', want: col.mould, pose });
    } else {
      s.caster.missed++;
      lose(1, 'moulded', { want: col.mould, pose });
    }
  }

  // the falling gallery: flat catches the pot, a coil slips aside
  if (s.gallery && col.fall && !col.caught && !s.gallery.steady) {
    const pose = s.inAir ? 'spring' : s.form;
    col.caught = true;
    if (pose === 'flat') {
      s.gallery.saved++;
      s.catches++;
      // a gallery that has learned you love going flat glazes its pots slippery
      pay('catch', leanOf(s) === 'flat' ? Math.round(catchPay(reel) / 2) : catchPay(reel));
    } else if (pose === 'coil') {
      ev.push({ k: 'dodge' });
      s.gallery.smashed++;
    } else {
      s.gallery.smashed++;
      lose(1, 'smashed');
    }
  }

  // a flourish: three different kinds of bonus inside six frames
  const fl = s.flourish;
  const showy = ev.filter((e) => SHOWY.has(e.k)).map((e) => e.k);
  if (showy.length) {
    if (s.step - fl.last > 6) fl.kinds = [];
    fl.last = s.step;
    for (const k of showy) if (!fl.kinds.includes(k)) fl.kinds.push(k);
    if (fl.kinds.length >= 3) {
      s.flourishes++;
      pay('flourish', hasSet(s, 'flair') ? 225 : 150, { kinds: fl.kinds.slice() });
      fl.kinds = [];
    }
  }

  // the great kiln breathes: a blast of heat down the bench
  if (s.kiln && blastAt(s.step)) {
    s.kiln.blasts++;
    if (s.inAir) {
      s.heat += 8 * heatIn(s);
      ev.push({ k: 'updraft', heat: 8 });
    } else if (s.form === 'flat' && leanOf(s) === 'flat') {
      // it has learned your brace: the blast comes in low and hot
      s.heat += 6 * heatIn(s);
      pay('brace', 15, { learned: true });
    } else if (s.form === 'flat' || s.form === 'coil') {
      pay('brace', 40);
    } else {
      s.heat += 10 * heatIn(s);
      lose(1, 'blast');
    }
  }

  if (!soggySet && s.soggy > 0) s.soggy--;
  const ambient = (s.mode === 'rehearsal' ? 0.6 : s.mode === 'puzzle' ? 1 : ambientFor(s, reel)) + (s.form === 'coil' && !s.inAir ? COIL_HEAT : 0) + (s.lane === 'high' ? ROAD_HEAT : 0);
  s.heat = clamp(s.heat + ambient, 0, 100);

  // M.'s pot doesn't survive a knock
  if (s.kiln?.carry && hurt) {
    s.kiln.carry = false;
    s.kiln.maud = 'broken';
    ev.push({ k: 'maudBroke' });
  }

  // the pugmill: grinds on, lunges at mistakes, falls back from a flourish
  const b = s.boss;
  if (b && b.friend) {
    // oiled and purring: it trundles along behind, no harm in it
    b.gap = PUG_MAX;
  } else if (b) {
    const late = lateIn(s.pos);
    b.gap -= pugGrind(s, reel) * (late ? 1.5 : 1);
    if (!choice) b.gap -= 1;
    if (hurt) b.gap -= 2;
    // it has learned the shape you lean on, and creeps in when it sees you
    // hold it frame after frame
    if (leanOf(s) && (s.leanRun || 0) >= 3) b.gap -= 0.3;
    // once it's angry a flourish shoves it back twice as far
    if (ev.some((e) => SHOWY.has(e.k))) b.gap += late ? 2 : 1;
    b.gap = Math.min(PUG_MAX, b.gap);
    if (b.gap <= 0) {
      lose(2, 'bite');
      b.bites++;
      s.bites++;
      b.gap = 4;
    }
  }

  s.reelStats.hurts += hurt;
  if (!choice) s.reelStats.autos++;
  if (hurt) {
    s.clean = 0;
  } else {
    s.clean++;
  }
  // the clay remembers: the first few stamps, burns and cracks stay on Slip
  if (remembers(s) && s.alive) {
    const m = (s.marks ||= { stamp: 0, burn: 0, crack: 0 });
    const got = new Set();
    for (const e of ev) {
      if (e.k === 'stamp') got.add('stamp');
      else if (BURNS.has(e.k) && !e.saved && !e.practice) got.add('burn');
      else if (e.k === 'crack' && !e.saved) got.add('crack');
    }
    for (const k of ['stamp', 'burn', 'crack']) {
      if (got.has(k) && m[k] < MARK_MAX) {
        m[k]++;
        ev.push({ k: 'mark', mark: k, n: m[k] });
      }
    }
  }
  const cm = streakOf(s);
  s.bestCombo = Math.max(s.bestCombo, cm);
  const mult = HEAT_TIERS[tierOf(s.heat)].mult;
  const quickPts = choice ? Math.round(clamp(quick, 0, 1) * 15) : 0;
  const condBonus = s.cond === 'critic' ? 1.5 : 1;
  const condAll = s.cond === 'rush' ? 1.5 : s.cond === 'powercut' ? 1.25 : 1;
  const bodyAll = s.body === 'porcelain' ? 1.15 : 1;
  const branchAll = s.branchReel === reel ? s.branchMult || 1 : 1;
  const roadAll = s.lane === 'high' ? ROAD_MULT : 1;
  const gained = Math.round((10 * mult + bonus * condBonus + quickPts * mult) * cm * condAll * bodyAll * branchAll * roadAll);
  s.score += gained;
  ev.push({ k: 'shot', pts: gained, auto: !choice });

  // a finale's last third: the boss gets serious
  if (s.pos % SHOTS_PER_REEL === PHASE2_AT && (s.boss || s.director || s.kiln || s.caster || s.gallery)) {
    ev.push({ k: 'phase2', kind: finaleKind(reelOf(s.pos)) });
  }

  // the dare for this reel
  const dare = s.dare;
  if (dare && dare.reel === reel && !dare.broken) {
    if (ev.some((e) => e.k === 'bank')) dare.pots++;
    const broke =
      (dare.id === 'dry' && ev.some((e) => e.k === 'drink')) ||
      (dare.id === 'quick' && !choice) ||
      (dare.id === 'clean' && hurt > 0) ||
      (dare.id === 'round' && !s.inAir && s.form === 'flat');
    if (broke) {
      dare.broken = true;
      ev.push({ k: 'dareBroken', id: dare.id });
    }
  }

  // this reel's commission
  const job = s.commission;
  if (job && !job.done && job.reel === reel) {
    if (job.ev === 'clean') job.prog = Math.max(job.prog, s.clean);
    else job.prog += ev.filter((e) => e.k === job.ev).length;
    if (job.prog >= job.need) {
      job.prog = job.need;
      job.done = true;
      const pts = Math.round(commissionReward(reel) * (hasSet(s, 'trade') ? 1.5 : 1));
      s.score += pts;
      s.jobs++;
      ev.push({ k: 'commission', pts, text: job.text });
    }
  }

  if (s.mass <= 0) {
    s.mass = 0;
    s.alive = false;
    s.cause = 'crumbled';
    ev.push({ k: 'over', cause: 'crumbled' });
  } else if (s.heat >= 100) {
    s.alive = false;
    s.cause = 'fired';
    ev.push({ k: 'over', cause: 'fired' });
  } else if (s.script) {
    if (s.mode === 'rehearsal' && hurt) rewind(s, ev);
    if (s.pos >= s.finish) {
      s.alive = false;
      if (s.needPots && s.pots.length < s.needPots) {
        // a puzzle that asked for pots isn't solved by just getting to the end
        s.cause = 'unfired';
      } else {
        s.won = true;
        s.cause = s.mode === 'rehearsal' ? 'rehearsed' : s.mode === 'puzzle' ? 'solved' : 'cleared';
      }
      ev.push({ k: 'over', cause: s.cause });
    }
  } else if (reelOf(s.step) !== reel) {
    if (s.mode === 'marathon') {
      // the endless kiln never stops for a grade: it just gets faster
      ev.push({ k: 'faster', frames: s.step - s.start, reel: reel + 1 });
      s.caught = false;
    } else endReel(s, reel, ev);
  }
  if (s.piece && s.alive) tallyPiece(s, hurt);
  learn(s, ev);
  s.last = ev;
  return ev;
}

// ------------------------------------------------------------------ branching reels

// Between reels you can take the next one as a steady bench (more room, more
// water, score x0.8) or a wild one (packed tighter, later reels' tricks early,
// score x1.5). The bench from a couple of frames ahead is rebuilt to suit.
export const BRANCHES = {
  steady: { name: 'Steady bench', mult: 0.8, text: 'more room and more water  ·  score x0.8' },
  wild: { name: 'Wild bench', mult: 1.5, text: "packed tight, later reels' tricks early  ·  score x1.5" },
};
export const canBranch = (s) => ['campaign', 'encore', 'endless'].includes(s.mode) && !s.daily && !s.weekly && !s.script;
export function setBranch(s, kind) {
  const b = BRANCHES[kind];
  if (!b || !canBranch(s)) return false;
  const keep = s.pos + 3;
  const next = reelOf(s.pos + 1);
  // the reels whose ware boards were in the part being rebuilt get them back
  for (let i = keep; i < s.cols.length; i++) if (s.cols[i].tile === T.BOARD) s.boards[reelOf(i)] = false;
  s.cols.length = Math.min(s.cols.length, keep);
  if ((s.lastCue || 0) >= keep) s.lastCue = keep - 1;
  if ((s.lastFall || 0) >= keep) s.lastFall = keep - 1;
  s.branch = kind;
  s.branchReel = next;
  s.branchMult = b.mult;
  generate(s, s.pos + 40);
  return true;
}

// ------------------------------------------------------------------ bosses that learn

// Slip's habits: a fading count of the shape it's in each frame. A boss reads it.
const HABIT_FADE = 0.88;
// the shape Slip leans on, once it's at least half of the recent frames
export function leanOf(s) {
  const h = s.habit;
  if (!h) return null;
  let tot = 0;
  let best = null;
  for (const f of FORMS) {
    tot += h[f] || 0;
    if (!best || (h[f] || 0) > (h[best] || 0)) best = f;
  }
  return tot > 4 && (h[best] || 0) / tot >= 0.5 ? best : null;
}
// (a pugmill won over is no longer watching anyone)
const anyBoss = (s) => !!((s.boss && !s.boss.friend) || s.director || s.kiln || s.caster || s.gallery);
function learn(s, ev) {
  if (!s.alive) return;
  const h = (s.habit ||= { ball: 0, flat: 0, spring: 0, coil: 0 });
  const pose = s.inAir ? 'spring' : s.form;
  for (const f of FORMS) h[f] = (h[f] || 0) * HABIT_FADE + (f === pose ? 1 : 0);
  s.leanRun = pose === leanOf(s) ? (s.leanRun || 0) + 1 : 0;
  if (!anyBoss(s)) {
    s.noticed = null;
    return;
  }
  const lean = leanOf(s);
  if (lean && lean !== s.noticed) ev.push({ k: 'noticed', form: lean });
  s.noticed = lean;
  if (!lean) return;
  // a cue or a mould just out of sight is recut away from the shape you lean on
  const i = s.pos + 8;
  const c = column(s, i);
  const least = (opts) => opts.filter((f) => f !== lean).sort((a, b) => (h[a] || 0) - (h[b] || 0))[0];
  if (c.cue && !c.learned && c.cue === lean && s.director) {
    const prev = column(s, i - 1);
    const opts = ['ball', 'flat', 'spring'].filter((f) => (f !== 'spring' || prev.tile === T.FLOOR) && !(f === 'ball' && s.kiln && blastAt(i)));
    const alt = least(opts);
    if (alt) {
      c.cue = alt;
      c.learned = true;
    }
  }
  if (c.mould && !c.learned && c.mould === lean && s.caster && c.mouldOk) {
    const alt = least(c.mouldOk);
    if (alt) {
      c.mould = alt;
      c.learned = true;
    }
  }
}

// The rehearsal winds the film back to just before the lesson you fumbled.
function rewind(s, ev) {
  let i = s.pos;
  while (i > s.start && !s.cols[i].tip) i--;
  const to = Math.max(s.start, i - 2);
  ev.push({ k: 'rewind', from: s.pos, to });
  s.step -= s.pos - to;
  s.pos = to;
  s.air = 0;
  s.inAir = false;
  s.rope = null;
  s.form = s.ground = 'ball';
  s.soggy = 0;
  s.clean = 0;
  // put back anything the lesson needs
  for (let k = to; k <= i + 4 && k < s.cols.length; k++) {
    const c = s.cols[k];
    if (c.dead) c.dead = false;
    if (c.fled) c.fled = false;
    if (c.was) c.item = c.was;
  }
}

// ------------------------------------------------------------------ the rehearsal

// A hand-built bench: one lesson at a time, each with a chalk tip.
export const REHEARSAL = [
  { tile: T.FLOOR, tip: 'Each pick is one frame. Tap BALL to roll on.' },
  { tile: T.FLOOR },
  { tile: T.FLOOR, item: 'drop', was: 'drop', tip: 'Water cools you down. Roll over the drop as a BALL.' },
  { tile: T.FLOOR },
  { tile: T.FLOOR },
  { tile: T.WIRE, tip: 'A cutting wire. Go FLAT to slide under it.' },
  { tile: T.FLOOR },
  { tile: T.FLOOR },
  { tile: T.GAP, tip: 'A one-square gap. FLAT bridges it.' },
  { tile: T.FLOOR },
  { tile: T.FLOOR },
  { tile: T.GAP, tip: 'Two squares wide: SPRING leaps two frames and lands on the third.' },
  { tile: T.GAP },
  { tile: T.FLOOR },
  { tile: T.FLOOR },
  { tile: T.PRESS, phase0: 3, tip: 'A press. Be FLAT on the frame its red pip is lit (down).' },
  { tile: T.FLOOR },
  { tile: T.FLOOR },
  { tile: T.PUDDLE, tip: 'Slip: roll through as a BALL for clay. You are too soggy to leap for two frames.' },
  { tile: T.FLOOR },
  { tile: T.FLOOR },
  { tile: T.FLOOR },
  { tile: T.WHEEL, phase0: 0, tip: 'A banding wheel. When it spins, stay a BALL. A pancake gets flung.' },
  { tile: T.FLOOR },
  { tile: T.FLOOR },
  { tile: T.BEETLE, tip: 'An ember beetle walks to meet you at the ring. SPRING over it.' },
  { tile: T.FLOOR },
  { tile: T.FLOOR },
  { tile: T.FLOOR },
  { tile: T.TRIM, phase0: 0, tip: 'A trimmer: SPRING over a LOW sweep, go FLAT under a HIGH one. Watch the pips.' },
  { tile: T.FLOOR },
  { tile: T.FLOOR },
  { tile: T.FLOOR, item: 'heart', was: 'heart', tip: 'A clay heart. Each heart up top is a pellet of clay; this one gives two back.' },
  { tile: T.FLOOR },
  { tile: T.ROPE, tip: 'A rope over a gap three wide: SPRING to grab it. SPRING again to climb higher for points.' },
  { tile: T.GAP },
  { tile: T.GAP },
  { tile: T.GAP },
  { tile: T.FLOOR },
  { tile: T.FLOOR },
  { tile: T.PLATE, tip: 'A hot plate: rolling over it warms you up. Heat makes clay worth more.' },
  { tile: T.PLATE },
  { tile: T.FLOOR },
  { tile: T.BOARD, tip: 'A ware board: go FLAT on it while warm to fire a pot.' },
  { tile: T.FLOOR, tip: 'The fourth shape is the COIL: a rope of clay. It dries fast, so uncoil soon after.' },
  { tile: T.FLOOR },
  { tile: T.POLE, tip: 'A drying post. Only a COIL gets past it, by wrapping round.' },
  { tile: T.FLOOR },
  { tile: T.FLOOR },
  { tile: T.SLOT, tip: 'A slot between two bricks. Thread it as a COIL, or SPRING over.' },
  { tile: T.FLOOR },
  { tile: T.FLOOR },
  { tile: T.GAP, tip: 'A COIL stretches across a gap up to two wide.' },
  { tile: T.GAP },
  { tile: T.FLOOR },
  { tile: T.FLOOR, tip: 'Last lesson: the real pace. From here the shutter fires on its own, so watch the dial under Slip.' },
  // the timed lap: the same things again, with the clock running as on reel 1
  { tile: T.FLOOR, clock: true },
  { tile: T.FLOOR, clock: true },
  { tile: T.WIRE, clock: true, tip: 'Wire: FLAT (or COIL).' },
  { tile: T.FLOOR, clock: true },
  { tile: T.FLOOR, clock: true, item: 'drop', was: 'drop' },
  { tile: T.FLOOR, clock: true },
  { tile: T.GAP, clock: true, tip: 'Two-wide gap: SPRING now.' },
  { tile: T.GAP, clock: true },
  { tile: T.FLOOR, clock: true },
  { tile: T.FLOOR, clock: true },
  { tile: T.PRESS, phase0: 3, clock: true, tip: 'Press: FLAT when its pip is red.' },
  { tile: T.FLOOR, clock: true },
  { tile: T.FLOOR, clock: true },
  { tile: T.BEETLE, clock: true, tip: 'Beetle: SPRING over it.' },
  { tile: T.FLOOR, clock: true },
  { tile: T.FLOOR, clock: true },
  { tile: T.POLE, clock: true, tip: 'Post: COIL round it.' },
  { tile: T.FLOOR, clock: true },
  { tile: T.FLOOR, clock: true, tip: "That's the lot. Roll off the end of the bench to finish." },
  { tile: T.FLOOR, clock: true },
];

// ------------------------------------------------------------------ your masterpiece

// Across a campaign Slip works on one pot of its own. Every reel adds a band of
// clay, shaped by the shape you held most in that reel: a ball swells the belly,
// flat spreads a wide shoulder, spring stretches a tall neck, coil lays a ridged
// coil. Hits leave cracks that are mended in gold (kintsugi); how hot you ran sets
// the glaze; perfect pots give it a lustre rim. Its form decides the ending.
export const PIECE_FORMS = ['ball', 'flat', 'spring', 'coil'];
export function newPiece(startReel = 1) {
  return { from: startReel, bands: [], now: [0, 0, 0, 0], seams: 0, heat: 0, frames: 0, perfects: 0 };
}
function tallyPiece(s, hurt) {
  const p = s.piece;
  const pose = s.inAir ? 'spring' : s.form;
  p.now[PIECE_FORMS.indexOf(pose)]++;
  p.heat += s.heat;
  p.frames++;
  p.seams += hurt;
}
export function addBand(p, reel, grade, pots = []) {
  const n = p.now;
  let k = 0;
  for (let i = 1; i < 4; i++) if (n[i] > n[k]) k = i;
  const band = { reel, form: PIECE_FORMS[k], mix: n.slice(), grade, glazed: pots.some((x) => x.glazed) };
  p.perfects += pots.filter((x) => x.perfect).length;
  p.bands.push(band);
  p.now = [0, 0, 0, 0];
  return band;
}
// how the finished pot looks, and which ending it brings
export function pieceLook(p) {
  const tot = [0, 0, 0, 0];
  for (const b of p.bands) b.mix.forEach((v, i) => (tot[i] += v));
  const all = tot.reduce((a, b) => a + b, 0) || 1;
  const share = Object.fromEntries(PIECE_FORMS.map((f, i) => [f, tot[i] / all]));
  const heat = p.frames ? p.heat / p.frames : 30;
  const glaze = heat >= 46 ? 'tenmoku' : heat >= 34 ? 'amber' : 'celadon';
  const tall = share.spring + share.coil;
  const ending = tall >= PIECE_TALL ? 'gallery' : share.ball >= PIECE_ROUND ? 'table' : 'window';
  return { share, glaze, heat, ending, gold: p.seams >= PIECE_GOLD, rim: p.perfects >= 3, bands: p.bands.length };
}
// what goes on the shelf: the bands' shapes and the look, small enough to save
export function pieceRecord(p, fired) {
  const L = pieceLook(p);
  return {
    bands: p.bands.map((b) => ({ form: b.form, glazed: !!b.glazed })),
    seams: Math.min(12, p.seams),
    glaze: L.glaze,
    ending: L.ending,
    gold: L.gold,
    rim: L.rim,
    fired: !!fired,
    from: p.from,
  };
}
export const PIECE_TALL = 0.4;
export const PIECE_ROUND = 0.62;
export const PIECE_GOLD = 8;
export const PIECE_NAMES = {
  gallery: 'The tall one',
  table: 'The everyday one',
  window: 'The one by the window',
};

// ------------------------------------------------------------------ puzzle benches

// Short handmade benches with one pellet of clay (any hit ends it) and only so
// many changes of shape. `par` is the fewest changes that get through; the
// bench allows one more. Changing shape in the air, and the shape you land in,
// are free. Some ask for pots fired on the way.
export const PUZZLES = [
  { id: 'hold', name: 'Hold the shape', code: 'KF1-FWFGFWFGFWFF', par: 1, text: 'Wires and gaps, and hardly any changes. One shape gets through the lot.' },
  { id: 'land', name: 'Land in shape', code: 'KF1-FGGWWFGFWF', par: 1, heat: 70, text: "The shape you land in is free: pick it while you're in the air." },
  { id: 'squash', name: 'Squash and spring', code: 'KF1-FFGGGFWWF', par: 2, text: 'A gap three wide and no rope. Squashed clay springs further.' },
  { id: 'dip', name: 'Glaze coat', code: 'KF1-FQWGGWF', par: 1, text: 'A coat of glaze takes one hit for you. Sometimes a hit is the clever way through.' },
  { id: 'lasso', name: 'Lasso', code: 'KF1-FFOYGGGFWF', par: 1, text: 'A ball that turns into a coil lashes a rope whip at the frame ahead.' },
  { id: 'whip', name: 'Crack the whip', code: 'KF1-FFOEWWF', par: 1, text: 'An ember beetle is coming. The whip reaches further than you think.' },
  { id: 'trim', name: 'Under and over', code: 'KF1-FT0FT1FT0FT1FF', par: 3, text: 'Trimmers swing high, then low. Duck one, leap the next.' },
  { id: 'fire', name: 'Fire one', code: 'KF1-FFhPWPGPBF', par: 1, heat: 5, pots: 1, text: 'Fire a pot at the board. A pot takes a pellet of clay, and you only have one.' },
  { id: 'cool', name: 'Uncoil to cool', code: 'KF1-FOOFOOOFOOOFOOF', par: 3, heat: 44, text: 'Coils dry fast. Snap back into a ball after two coil frames to spin off heat.' },
  { id: 'night', name: 'Opening night', code: 'KF1-FhPPWFGGGFOYGGGFEFBF', par: 3, pots: 1, text: 'Everything at once, and a pot to fire at the end.' },
];
export const puzzleInfo = (id) => PUZZLES.find((p) => p.id === id) || PUZZLES[0];

// ------------------------------------------------------------------ bench codes

// The editor saves a bench as a short code: one letter per frame, a digit for
// the pose of anything that moves, a lower-case letter for what sits on it.
const TILE_CODE = {
  [T.FLOOR]: 'F',
  [T.GAP]: 'G',
  [T.PLATE]: 'P',
  [T.WIRE]: 'W',
  [T.PRESS]: 'R',
  [T.VENT]: 'V',
  [T.PUDDLE]: 'U',
  [T.WHEEL]: 'H',
  [T.BOARD]: 'B',
  [T.BEETLE]: 'E',
  [T.TRIM]: 'T',
  [T.POLE]: 'O',
  [T.SLOT]: 'L',
  [T.VAT]: 'Q',
  [T.SPOT]: 'Z',
  [T.ROPE]: 'Y',
};
const CODE_TILE = Object.fromEntries(Object.entries(TILE_CODE).map(([t, c]) => [c, t]));
const ITEM_CODE = { drop: 'd', scrap: 's', glaze: 'g', sponge: 'p', heart: 'h' };
const CODE_ITEM = Object.fromEntries(Object.entries(ITEM_CODE).map(([t, c]) => [c, t]));
export const CYCLES = { [T.PRESS]: PRESS_CYCLE, [T.VENT]: VENT_CYCLE, [T.WHEEL]: WHEEL_CYCLE, [T.TRIM]: TRIM_CYCLE };
export const EDIT_TILES = Object.keys(TILE_CODE);
export const EDIT_ITEMS = [null, ...Object.keys(ITEM_CODE)];
export const BENCH_MAX = 60;
// items can sit on plain floor (and a drop can sizzle on a hot plate)
export const itemFits = (tile, item) => !item || tile === T.FLOOR || (tile === T.PLATE && item === 'drop');

export function benchCode(cols) {
  return (
    'KF1-' +
    cols
      .map((c) => TILE_CODE[c.tile] + (CYCLES[c.tile] ? String(c.phase0 || 0) : '') + (c.item && itemFits(c.tile, c.item) ? ITEM_CODE[c.item] : ''))
      .join('')
  );
}

// Read a code back into columns, or null if it isn't a bench code.
export function parseBench(code) {
  const m = String(code || '').trim().match(/^KF1-([A-Za-z0-9]+)$/);
  if (!m) return null;
  const src = m[1];
  const cols = [];
  for (let i = 0; i < src.length; ) {
    const tile = CODE_TILE[src[i++]];
    if (!tile) return null;
    const col = { tile, phase0: 0, item: null };
    if (CYCLES[tile]) {
      const d = Number(src[i]);
      if (!(d >= 0 && d < CYCLES[tile])) return null;
      col.phase0 = d;
      i++;
    }
    if (CODE_ITEM[src[i]]) col.item = CODE_ITEM[src[i++]];
    if (!itemFits(tile, col.item)) return null;
    cols.push(col);
    if (cols.length > BENCH_MAX) return null;
  }
  return cols.length ? cols : null;
}

// The last frame of a reel has been shot: grade it, settle the finale, and
// either wrap the take or set up the next reel (and owe the player a draft).
function endReel(s, reel, ev) {
  const grade = gradeReel(s.reelStats, !!s.commission?.done);
  s.sStreak = grade === 'S' ? (s.sStreak || 0) + 1 : 0;
  const streak = grade === 'S' ? s.sStreak : 0;
  const gpts = Math.round(gradeBonus(grade, reel) * (streak ? streakBonus(streak) : 1));
  s.score += gpts;
  s.grades.push({ reel, grade, pts: gpts, cond: s.cond });
  ev.push({ k: 'grade', reel, grade, pts: gpts, streak });
  if (s.piece) {
    const band = addBand(s.piece, reel, grade, s.pots.filter((p) => p.reel === reel));
    ev.push({ k: 'band', form: band.form, n: s.piece.bands.length });
  }
  if (grade === 'S' && s.cans < CAN_MAX && s.mode !== 'custom') {
    s.cans++;
    ev.push({ k: 'can', why: 'grade' });
  }
  if (s.boss) {
    const pts = escapeBonus(reel, s.boss.bites);
    s.score += pts;
    s.escapes++;
    if (s.boss.bites === 0) s.cleanEscapes++;
    ev.push({ k: 'escape', pts, bites: s.boss.bites, clean: s.boss.bites === 0 });
    s.boss = null;
  }
  if (s.kiln) {
    const pots = s.kiln.pots;
    const pts = firingBonus(reel, pots);
    s.score += pts;
    if (pots >= KILN_NEED) s.firings++;
    ev.push({ k: 'firing', pts, pots, success: pots >= KILN_NEED });
    s.kiln = null;
  }
  if (s.director) {
    const d = s.director;
    const pts = ovationBonus(reel, d.applause);
    const standing = d.applause >= APPLAUSE_MAX;
    s.score += pts;
    if (standing) s.ovations++;
    ev.push({ k: 'ovation', pts, applause: d.applause, standing, hits: d.hits, misses: d.misses });
    s.director = null;
  }
  if (s.caster) {
    const pts = castBonus(reel, s.caster.missed);
    s.score += pts;
    if (s.caster.missed === 0) s.perfectCasts++;
    ev.push({ k: 'castEnd', pts, cast: s.caster.cast, missed: s.caster.missed });
    s.caster = null;
  }
  if (s.gallery) {
    const pts = showBonus(reel, s.gallery.smashed);
    s.score += pts;
    if (s.gallery.smashed === 0) s.showsSaved++;
    ev.push({ k: 'showEnd', pts, saved: s.gallery.saved, smashed: s.gallery.smashed });
    s.gallery = null;
  }
  let forfeit = false;
  if (s.dare && s.dare.reel === reel) {
    const d = s.dare;
    const kept = d.id === 'hot' ? !d.broken && tierOf(s.heat) >= 1 : d.id === 'potter' ? d.pots > 0 : !d.broken;
    const pts = kept ? darePay(reel, d.id) : 0;
    s.score += pts;
    if (kept) s.daresWon++;
    else s.daresLost++;
    forfeit = !kept;
    ev.push({ k: 'dare', id: d.id, won: kept, pts });
    s.dare = null;
  }
  if ((s.mode === 'campaign' || s.mode === 'encore') && reel >= CAMPAIGN_REELS) {
    // film cans left in the camera bag at the wrap
    if (s.cans > 0) {
      const pts = s.cans * canPay(reel);
      s.score += pts;
      ev.push({ k: 'cansPaid', cans: s.cans, pts });
    }
    s.won = true;
    s.alive = false;
    s.cause = 'wrapped';
    ev.push({ k: 'over', cause: 'wrapped' });
    return;
  }
  const next = reel + 1;
  s.commission = pickCommission(s.seed, next, s.commission && s.commission.id);
  s.reelStats = { hurts: 0, autos: 0 };
  s.caught = false;
  if (hasPugmill(next, s.mode)) s.boss = { gap: PUG_START, bites: 0 };
  if (hasDirector(next, s.mode)) s.director = { applause: APPLAUSE_START, hits: 0, misses: 0 };
  if (hasKiln(next, s.mode)) s.kiln = { pots: 0, blasts: 0 };
  if (hasCaster(next, s.mode)) s.caster = { cast: 0, missed: 0 };
  if (hasGallery(next, s.mode)) s.gallery = { saved: 0, smashed: 0 };
  s.cond = conditionFor(s.seed, next);
  s.cushionUsed = false;
  if ((s.perks.glazer || (hasSet(s, 'tough') && bossesOf(next, s.mode).length)) && !s.glaze) {
    s.glaze = true;
    ev.push({ k: 'glaze', fresh: true });
  }
  // cracked clay dries fast: each crack that stays starts the next reel hotter
  if (markOf(s, 'crack') && s.mode !== 'marathon') {
    s.heat = Math.min(95, s.heat + 5 * markOf(s, 'crack'));
  }
  // friends made the kinder way help a little from here on
  if (hasFriend(s, 'mungo') && (next - 1) % 3 === 0 && s.mass < s.maxMass) {
    s.mass++;
    ev.push({ k: 'friendHelp', who: 'mungo' });
  }
  if (hasFriend(s, 'ivo') && isFinale(next) && s.cans < CAN_MAX) {
    s.cans++;
    ev.push({ k: 'can', why: 'ivo' });
    ev.push({ k: 'friendHelp', who: 'ivo' });
  }
  // tough clay, three of a set: a pellet back as each act begins
  if (hasSet(s, 'tough', 3) && (next - 1) % 3 === 0 && s.mass < s.maxMass) {
    s.mass++;
    ev.push({ k: 'mend' });
  }
  // a broken dare costs the tool pick after the reel
  if (!forfeit) s.draftsOwed++;
  const bosses = bossesOf(next, s.mode);
  ev.push({ k: 'reel', reel: next, job: s.commission.text, finale: bosses[0] || null, bosses, encore: s.mode === 'encore', cond: s.cond, forfeit });
}

// ------------------------------------------------------------------ the chalk hint

// the combo moves, by the event each one makes
export const COMBO_NAMES = { superleap: 'Super leap', springboard: 'Super leap', whip: 'Rope whip', whipMiss: 'Rope whip', spin: 'Spin-out' };

// A throwaway copy of the take to try a pick on. It never touches the real take:
// its own columns near Slip, its own dice, and everything else copied.
const TRIAL_BACK = 16;
// a deep copy of plain data (several times quicker than a trip through JSON)
const copyOf = (v) => {
  if (v === null || typeof v !== 'object') return typeof v === 'number' && !Number.isFinite(v) ? null : v;
  if (Array.isArray(v)) return v.map((x) => (x === undefined ? null : copyOf(x)));
  const o = {};
  for (const k in v) if (v[k] !== undefined) o[k] = copyOf(v[k]);
  return o;
};
function trial(s) {
  const c = {};
  for (const k in s) if (k !== 'cols' && k !== 'rng' && s[k] !== undefined) c[k] = copyOf(s[k]);
  // only the bench near Slip is copied (a whole take's worth, copied dozens of
  // times a frame of film for the hint, was a stall on phones); every column
  // from a little behind Slip on is its own copy: building more bench on the
  // copy places moulds, cues and falls on the last few columns, and those must
  // not land on the real take's columns
  const n = s.cols.length;
  c.cols = new Array(n);
  for (let k = Math.max(0, s.pos - TRIAL_BACK); k < n; k++) c.cols[k] = { ...s.cols[k] };
  c.rng = makeRng(1);
  return c;
}
const hurtBy = (s, form) => {
  const c = trial(s);
  const before = c.reelStats.hurts;
  shoot(c, form, 0);
  return { c, hurt: c.reelStats.hurts > before || (!c.alive && c.cause !== 'wrapped' && c.cause !== 'cleared' && c.cause !== 'solved' && c.cause !== 'rehearsed') };
};

// Which shapes get Slip through the next frame without a hit, and still leave a
// safe pick for the frame after (so a ball on the lip of a two-wide gap doesn't
// count as safe). `need` is set only when something ahead rules a shape out.
export function advise(s) {
  if (!s.alive) return null;
  const safe = [];
  const cost = {};
  // the combo each shape would make right now, for the buttons to show
  const combos = {};
  const tried = {};
  for (const f of FORMS) {
    const { c, hurt } = hurtBy(s, f);
    tried[f] = c;
    const cb = (c.last || []).find((e) => COMBO_NAMES[e.k]);
    if (cb) combos[f] = cb.k;
    if (hurt) continue;
    // still a safe pick for the frame after (the first one found will do)
    if (c.alive && !FORMS.some((g) => !hurtBy(c, g).hurt)) continue;
    safe.push(f);
  }
  if (safe.length === FORMS.length) return { safe, need: null, combos };
  // the plainest of the safe shapes is the one to name: ball, then flat, spring, coil
  if (safe.length) return { safe, need: safe[0], at: s.pos + 1, combos };
  // nothing gets through untouched (bone-dry clay cracking as it leaps, say):
  // name the shape that costs the least clay over the next two frames, at best:
  // clay lost, and a big number for a take that ends
  for (const f of FORMS) {
    const c = tried[f];
    let best = Infinity;
    if (c.alive) for (const g of FORMS) {
      const n = hurtBy(c, g);
      best = Math.min(best, (s.mass - n.c.mass) + (n.c.alive || n.c.won ? 0 : 50));
    }
    cost[f] = c.alive || c.won ? best : 100;
  }
  const least = [...FORMS].sort((x, y) => cost[x] - cost[y])[0];
  return { safe: [least], need: least, least: true, at: s.pos + 1, combos };
}
