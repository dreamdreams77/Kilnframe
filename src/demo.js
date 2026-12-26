// The opening film: a short reel of the game playing itself, cut together
// like a trailer. Each scene is a real take on a real bench, played by a
// simple bot, so it's drawn live by the game rather than loaded as a video.

import { newRun, column, phaseAt, wheelSpinning, trimLow, T, SHOTS_PER_REEL } from './rules.js';

export const COUNT_SECS = 3; // the 3-2-1 leader
export const SHOT_GAP = 0.2; // seconds between the demo's shots
export const SCENES = [
  { caption: 'Pick a shape. The world moves one frame.', reel: 1, shots: 12, bench: 'fwffgffoffflffpffb' },
  { caption: 'Outrun the pugmill', reel: 3, shots: 9 },
  { caption: 'Play to the Director', reel: 6, shots: 9 },
  { caption: 'Fire pots into the great kiln', reel: 9, shots: 9 },
  { caption: 'Be the shape in the mould', reel: 12, shots: 9 },
  { caption: 'Save the show', reel: 15, shots: 9 },
];
export const sceneSecs = (sc) => sc.shots * SHOT_GAP + 0.6;
export const LEADER_SECS = COUNT_SECS + SCENES.reduce((a, sc) => a + sceneSecs(sc), 0);

const TILE = { f: T.FLOOR, w: T.WIRE, g: T.GAP, o: T.POLE, l: T.SLOT, p: T.PRESS, b: T.BOARD };

// The take for one scene: a fixed seed, started a few frames into its reel.
export function sceneRun(k) {
  const sc = SCENES[k];
  const s = newRun(1009 + k * 31, { startReel: sc.reel });
  s.draftsOwed = 0;
  column(s, s.pos + 60);
  s.heat = sc.reel === 1 ? 50 : sc.reel === 9 ? 64 : 30;
  if (s.boss) s.boss.gap = 2.8; // close behind, for the picture
  if (sc.bench) {
    [...sc.bench].forEach((ch, j) => {
      const i = s.pos + 1 + j;
      s.cols[i] = { tile: TILE[ch], item: null, phase0: 0 };
      // the press comes down just as Slip gets there
      if (ch === 'p') s.cols[i].phase0 = (((2 - i) % 4) + 4) % 4;
    });
  }
  // no first-frames hint line across the picture
  s.start = Math.max(0, s.start - SHOTS_PER_REEL);
  return s;
}

// What the demo picks for the next frame: enough to get through a bench in style.
export function demoPick(s) {
  const ahead = (k) => column(s, s.pos + k);
  const phase = (k) => phaseAt(ahead(k), s.step + k);
  const c1 = ahead(1);
  const c2 = ahead(2);
  const c3 = ahead(3);
  if (s.air > 0) {
    const c = ahead(s.air + 1);
    if (c.tile === T.WHEEL && wheelSpinning(phase(s.air + 1))) return 'ball';
    if (c.tile === T.POLE || c.tile === T.SLOT) return 'coil';
    if (c.mould && s.caster) return c.mould;
    return c.tile === T.BEETLE ? 'ball' : 'flat';
  }
  if (c1.cue && s.director) return c1.cue === 'spring' ? 'spring' : c1.cue;
  if (c1.mould && s.caster) return c1.mould;
  if (c1.fall && s.gallery) return 'flat';
  if (c1.tile === T.VAT) return s.glaze ? 'flat' : 'ball';
  if (c1.tile === T.POLE || c1.tile === T.SLOT) return 'coil';
  // a leap passes over the next two frames: not under a mould or a falling pot
  const clearAir = (k) => !(s.caster && ahead(k).mould && ahead(k).mould !== 'spring') && !(s.gallery && ahead(k).fall);
  const leapOk = clearAir(1) && clearAir(2) && !(s.caster && c3.mould === 'spring');
  if (c1.tile === T.GAP && c2.tile === T.GAP) return leapOk ? 'spring' : 'coil';
  if (c1.tile === T.BEETLE && !c1.dead && !c1.fled && leapOk) return 'spring';
  if (c1.tile === T.TRIM) return trimLow(phase(1)) ? 'spring' : 'flat';
  if (c1.tile === T.WHEEL && wheelSpinning(phase(1))) return 'ball';
  if (c1.tile === T.GAP || c1.tile === T.WIRE || c1.tile === T.PRESS || c1.tile === T.BOARD) return 'flat';
  if (c1.tile === T.VENT && phase(1) === 2 && leapOk && c2.tile !== T.POLE && c2.tile !== T.WIRE && c3.tile !== T.GAP) return 'spring';
  // the great kiln breathes every sixth frame: brace for it
  if (s.kiln && (s.step + 1) % 6 === 0) return 'flat';
  return 'ball';
}
