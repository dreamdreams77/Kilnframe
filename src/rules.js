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

import { makeRng, clamp } from './rng.js';

export const T = {
  FLOOR: 'floor',
  GAP: 'gap',
  PLATE: 'plate', // hot plate
  WIRE: 'wire', // cutting wire at lump height
  PRESS: 'press', // stamp that cycles up / lowering / DOWN / rising
  VENT: 'vent', // kiln vent: idle / rumble / FLARE
};

export const FORMS = ['ball', 'flat', 'spring'];
export const PRESS_CYCLE = 4;
export const VENT_CYCLE = 3;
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
  { name: 'Morning light', unlock: ['gap1', 'plate', 'wire'] },
  { name: 'Afternoon', unlock: ['press'] },
  { name: 'Golden hour', unlock: ['vent', 'gap2', 'pressPair'] },
  { name: 'Blue dusk', unlock: ['gapPlate', 'wireRun'] },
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
  return 0;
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
};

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
    // breathing room between hazards shrinks as the reels go on
    const pad = Math.max(1, 3 - Math.floor(reel / 2)) + (r.chance(0.35) ? 1 : 0);
    for (let i = 0; i < pad; i++) {
      const roll = r();
      const dropOdds = Math.max(0.07, 0.19 - 0.02 * reel);
      cols.push(floorCol(roll < dropOdds ? 'drop' : roll < dropOdds + 0.05 ? 'scrap' : null));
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
    alive: true,
    cause: null,
    last: null, // events from the latest shot, for the renderer and audio
  };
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

  let pick = choice || s.ground;
  if (s.air === 0 && pick === 'spring') {
    if (s.inAir) {
      pick = s.ground; // can't take off from mid-air; land in your last shape
    } else {
      s.air = 2;
      ev.push({ k: 'jump' });
      if (tier === 2) {
        s.mass -= 1;
        s.cracks++;
        hurt++;
        ev.push({ k: 'crack' });
      }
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
      s.mass -= 1;
      hurt++;
      ev.push({ k: 'cut', air: true });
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
    if (tier === 2 && !landing && f !== s.ground) {
      s.mass -= 1;
      s.cracks++;
      hurt++;
      ev.push({ k: 'crack' });
    }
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
          s.mass -= 2;
          hurt++;
          ev.push({ k: 'fall' });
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
          s.mass -= 1;
          hurt++;
          ev.push({ k: 'cut', air: false });
        }
        break;
      case T.PRESS:
        if (ph === 2) {
          if (f === 'flat') {
            bonus += 100;
            s.stamps++;
            ev.push({ k: 'stamp', pts: 100 });
          } else {
            s.mass -= 2;
            hurt++;
            ev.push({ k: 'squash' });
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
    }

    if (col.item === 'drop') {
      const cool = f === 'flat' ? 36 : 26;
      s.heat -= cool;
      col.item = null;
      ev.push({ k: 'drink', cool });
    } else if (col.item === 'scrap') {
      col.item = null;
      if (s.mass < MAX_MASS) {
        s.mass += 1;
        ev.push({ k: 'scrap' });
      } else {
        bonus += 40;
        ev.push({ k: 'scrap', pts: 40 });
      }
    }
  }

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

  if (reelOf(s.step) !== reel) ev.push({ k: 'reel', reel: reelOf(s.step) });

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
