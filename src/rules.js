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

import { makeRng, clamp } from './rng.js';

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
};

export const FORMS = ['ball', 'flat', 'spring'];
export const PRESS_CYCLE = 4;
export const VENT_CYCLE = 3;
export const WHEEL_CYCLE = 4;
export const wheelSpinning = (ph) => ph >= 2;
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
  { name: 'Afternoon', unlock: ['press', 'wheel'] },
  { name: 'Golden hour', unlock: ['vent', 'gap2', 'pressPair'] },
  { name: 'Blue dusk', unlock: ['gapPlate', 'wireRun', 'puddleGap', 'spinRun'] },
  { name: 'Lamp-lit night', unlock: [] },
];

export const reelOf = (step) => Math.floor(step / SHOTS_PER_REEL) + 1;
export const reelInfo = (reel) => REELS[Math.min(reel, REELS.length) - 1];
export const tierOf = (heat) => (heat >= 75 ? 2 : heat >= 40 ? 1 : 0);
export const comboMult = (clean) => Math.min(5, 1 + Math.floor(clean / 8));

// Seconds the shutter waits before firing on its own. Tightens every reel.
export const shutterTime = (reel) => Math.max(0.42, 1.3 - 0.12 * (reel - 1));

// Heat added by the kiln every shot, whatever you do.
export const ambientHeat = (reel) => (reel >= 4 ? 1.6 : reel >= 3 ? 1.35 : 1.1);

export function phaseAt(col, step) {
  if (col.tile === T.PRESS) return (col.phase0 + step) % PRESS_CYCLE;
  if (col.tile === T.VENT) return (col.phase0 + step) % VENT_CYCLE;
  if (col.tile === T.WHEEL) return (col.phase0 + step) % WHEEL_CYCLE;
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

function floorCol(item = null) {
  return { tile: T.FLOOR, item, phase0: 0 };
}

// Patterns are always survivable: a flat lump can pass every hazard except a
// two-wide gap, and a two-wide gap is always followed by solid floor to land on.
const PATTERNS = {
  gap1: () => [{ tile: T.GAP }],
  gap2: () => [{ tile: T.GAP }, { tile: T.GAP }],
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
};

// The ware board sits a few frames before the end of every reel.
export const boardDue = (idx) => idx >= reelOf(idx) * SHOTS_PER_REEL - 10;

export function available(reel) {
  const out = [];
  for (let i = 0; i < Math.min(reel, REELS.length); i++) out.push(...REELS[i].unlock);
  return out;
}

export function generate(state, upTo) {
  const r = state.rng;
  const cols = state.cols;
  while (cols.length <= upTo) {
    const idx = cols.length;
    if (idx < RUNWAY) {
      cols.push(floorCol(idx === 4 ? 'drop' : null));
      continue;
    }
    const reel = reelOf(idx);
    if (boardDue(idx) && !state.boards[reel]) {
      state.boards[reel] = true;
      cols.push(floorCol(), { tile: T.BOARD, item: null, phase0: 0 }, floorCol());
      continue;
    }
    // breathing room between hazards shrinks as the reels go on
    const pad = Math.max(1, 3 - Math.floor(reel / 2)) + (r.chance(0.35) ? 1 : 0);
    for (let i = 0; i < pad; i++) {
      const roll = r();
      const dropOdds = Math.max(0.07, 0.19 - 0.02 * reel);
      const glazeOdds = reel >= 2 ? 0.035 : 0;
      cols.push(
        floorCol(
          roll < dropOdds
            ? 'drop'
            : roll < dropOdds + 0.05
              ? 'scrap'
              : roll < dropOdds + 0.05 + glazeOdds
                ? 'glaze'
                : null,
        ),
      );
    }
    const name = r.pick(available(reel));
    for (const c of PATTERNS[name](r)) {
      const col = { phase0: 0, item: null, ...c };
      // a water drop sizzling on a hot plate: worth it, if you can stand the heat
      if (col.tile === T.PLATE && r.chance(0.3)) col.item = 'drop';
      cols.push(col);
    }
    // always land somewhere solid after a gap
    if (name === 'gap2' || name === 'gapPlate' || name === 'gap1') cols.push(floorCol());
  }
}

// ------------------------------------------------------------------ state

export function newRun(seed = (Math.random() * 2 ** 32) >>> 0) {
  const s = {
    seed,
    rng: makeRng(seed),
    cols: [],
    boards: {},
    step: 0,
    pos: 0,
    form: 'ball', // shape shown this frame
    ground: 'ball', // last shape used on the ground
    air: 0, // columns still to pass in the air
    inAir: false,
    heat: 6,
    mass: START_MASS,
    score: 0,
    clean: 0, // shots in a row without damage
    bestCombo: 1,
    stamps: 0,
    cracks: 0,
    glaze: false, // wearing a glaze coat
    soggy: 0, // frames left too soggy to spring
    pots: [], // pots fired at the ware boards: { tier, glazed, reel, heat }
    jobs: 0, // commissions finished
    centred: 0,
    commission: null,
    alive: true,
    cause: null,
    last: null, // events from the latest shot, for the renderer and audio
  };
  s.commission = pickCommission(seed, 1);
  generate(s, 40);
  return s;
}

export const column = (s, i) => {
  generate(s, i + 2);
  return s.cols[i];
};

// Take one shot. `choice` is the shape picked for this frame, or null when the
// shutter fired on its own. `quick` (0..1) is how much shutter time was left,
// which pays a small bonus for snappy play.
export function shoot(s, choice, quick = 0) {
  if (!s.alive) return [];
  const ev = [];
  const reel = reelOf(s.step);
  const tier = tierOf(s.heat);
  const prevForm = s.form;
  let hurt = 0;
  let bonus = 0;
  let soggySet = false;

  // Losing clay. A glaze coat takes the hit instead and shatters.
  const lose = (n, k, extra = {}) => {
    hurt++;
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

  let pick = choice || s.ground;
  if (s.air === 0 && pick === 'spring') {
    if (s.inAir) {
      pick = s.ground; // can't take off from mid-air; land in your last shape
    } else if (s.soggy > 0) {
      pick = s.ground; // too heavy with slip to leap
      ev.push({ k: 'soggy' });
    } else {
      s.air = 2;
      ev.push({ k: 'jump' });
      if (tier === 2) crack();
    }
  }

  s.step++;
  s.pos++;
  const col = column(s, s.pos);
  const ph = phaseAt(col, s.step);

  if (s.air > 0) {
    // airborne: pass over this column
    s.air--;
    s.inAir = true;
    s.form = 'spring';
    if (choice && choice !== 'spring') s.ground = choice; // pre-pick the landing shape
    if (col.tile === T.WIRE) {
      lose(1, 'cut', { air: true });
    } else if (col.tile === T.VENT && ph === 2) {
      s.heat += 10;
      ev.push({ k: 'singe' });
    } else if (col.tile === T.GAP) {
      bonus += 15;
      ev.push({ k: 'clear', pts: 15 });
    }
  } else {
    const landing = s.inAir;
    s.inAir = false;
    const f = pick === 'flat' ? 'flat' : 'ball';
    if (landing) ev.push({ k: 'land', form: f });
    // bone-dry clay cracks when it is reshaped
    if (tier === 2 && !landing && f !== s.ground) crack();
    if (f !== prevForm && !landing) ev.push({ k: 'morph', from: prevForm, to: f });
    s.form = f;
    s.ground = f;

    switch (col.tile) {
      case T.GAP: {
        const prev = column(s, s.pos - 1);
        const next = column(s, s.pos + 1);
        if (f === 'flat' && prev.tile !== T.GAP && next.tile !== T.GAP) {
          bonus += 50;
          ev.push({ k: 'bridge', pts: 50 });
        } else {
          lose(2, 'fall');
        }
        break;
      }
      case T.PLATE: {
        const h = f === 'flat' ? 15 : 8;
        s.heat += h;
        ev.push({ k: 'sizzle', heat: h });
        break;
      }
      case T.WIRE:
        if (f === 'flat') {
          bonus += 30;
          ev.push({ k: 'under', pts: 30 });
        } else {
          lose(1, 'cut', { air: false });
        }
        break;
      case T.PRESS:
        if (ph === 2) {
          if (f === 'flat') {
            bonus += 100;
            s.stamps++;
            ev.push({ k: 'stamp', pts: 100 });
          } else {
            lose(2, 'squash');
          }
        } else if (ph === 1 || ph === 3) {
          bonus += 25;
          ev.push({ k: 'close', pts: 25 });
        }
        break;
      case T.VENT:
        if (ph === 2) {
          const h = f === 'flat' ? 30 : 22;
          s.heat += h;
          ev.push({ k: 'flare', heat: h });
        } else if (ph === 1) {
          s.heat += 3;
        }
        break;
      case T.PUDDLE:
        s.heat -= 10;
        if (f === 'flat') {
          bonus += 20;
          ev.push({ k: 'skim', pts: 20 });
        } else {
          s.soggy = 2;
          soggySet = true;
          if (s.mass < MAX_MASS) {
            s.mass += 1;
            ev.push({ k: 'soak' });
          } else {
            bonus += 20;
            ev.push({ k: 'soak', pts: 20 });
          }
        }
        break;
      case T.WHEEL:
        if (wheelSpinning(ph)) {
          if (f === 'ball') {
            bonus += 60;
            s.heat += 4; // friction
            s.centred++;
            ev.push({ k: 'center', pts: 60 });
          } else {
            lose(1, 'flung');
          }
        }
        break;
      case T.BOARD:
        if (f === 'flat') {
          const t = tierOf(s.heat);
          if (t === 0) {
            ev.push({ k: 'toowet' });
          } else if (s.mass <= 1) {
            ev.push({ k: 'thin' });
          } else {
            const pts = potValue(t, s.glaze, reel);
            bonus += pts;
            s.mass -= 1;
            s.pots.push({ tier: t, glazed: s.glaze, reel, heat: Math.round(s.heat) });
            s.heat -= t === 2 ? 40 : 20; // the dry skin goes with the pot
            ev.push({ k: 'bank', pts, tier: t, glazed: s.glaze });
            if (t === 2) ev.push({ k: 'bankHot' });
            s.glaze = false;
          }
        }
        break;
    }

    if (col.item === 'drop') {
      let cool = f === 'flat' ? 36 : 26;
      if (s.glaze) cool = Math.round(cool / 2); // glaze seals the clay
      const dry = tierOf(s.heat) === 2;
      s.heat -= cool;
      col.item = null;
      ev.push({ k: 'drink', cool });
      if (dry) {
        // quenching bone-dry clay: a thrill, and a thermal shock unless you spread out
        bonus += 40;
        ev.push({ k: 'quench', pts: 40 });
        if (f !== 'flat') crack({ shock: true });
      }
    } else if (col.item === 'scrap') {
      col.item = null;
      if (s.mass < MAX_MASS) {
        s.mass += 1;
        ev.push({ k: 'scrap' });
      } else {
        bonus += 40;
        ev.push({ k: 'scrap', pts: 40 });
      }
    } else if (col.item === 'glaze') {
      col.item = null;
      if (s.glaze) {
        bonus += 40;
        ev.push({ k: 'glaze', pts: 40 });
      } else {
        s.glaze = true;
        ev.push({ k: 'glaze' });
      }
    }
  }

  if (!soggySet && s.soggy > 0) s.soggy--;
  s.heat = clamp(s.heat + ambientHeat(reel), 0, 100);

  if (hurt) {
    s.clean = 0;
  } else {
    s.clean++;
  }
  const cm = comboMult(s.clean);
  s.bestCombo = Math.max(s.bestCombo, cm);
  const mult = HEAT_TIERS[tierOf(s.heat)].mult;
  const quickPts = choice ? Math.round(clamp(quick, 0, 1) * 15) : 0;
  const gained = (10 * mult + bonus + quickPts * mult) * cm;
  s.score += gained;
  ev.push({ k: 'shot', pts: gained, auto: !choice });

  // this reel's commission
  const job = s.commission;
  if (job && !job.done && job.reel === reel) {
    if (job.ev === 'clean') job.prog = Math.max(job.prog, s.clean);
    else job.prog += ev.filter((e) => e.k === job.ev).length;
    if (job.prog >= job.need) {
      job.prog = job.need;
      job.done = true;
      const pts = commissionReward(reel);
      s.score += pts;
      s.jobs++;
      ev.push({ k: 'commission', pts, text: job.text });
    }
  }

  if (reelOf(s.step) !== reel) {
    const next = reelOf(s.step);
    s.commission = pickCommission(s.seed, next, job && job.id);
    ev.push({ k: 'reel', reel: next, job: s.commission.text });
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
  }
  s.last = ev;
  return ev;
}
