// The game around the rules: title menu, acts, tool drafts, the shop, pause,
// saved progress, and the shutter clock. No DOM here, so the whole flow can be
// driven from tests; main.js only turns keys, taps and frames into calls.

import {
  newRun,
  shoot,
  shutterFor,
  perkOffer,
  dareOffer,
  dareInfo,
  darePay,
  takeDare,
  snapshot,
  restore,
  BODIES,
  weekKey,
  weeklyBench,
  takePerk,
  perkInfo,
  UPGRADES,
  upgradeCost,
  wagesFor,
  ACTS,
  actOf,
  T,
  RUNWAY,
  EDIT_TILES,
  EDIT_ITEMS,
  CYCLES,
  BENCH_MAX,
  itemFits,
  benchCode,
  parseBench,
  reelOf,
  advise,
  BRANCHES,
  canBranch,
  setBranch,
  PUZZLES,
  puzzleInfo,
  pieceRecord,
  pieceLook,
  PIECE_NAMES,
  finaleKind,
  FRIEND_NAMES,
  FRIEND_HELP,
} from './rules.js';
import { newGhost, recordShot, unrecordShot, ghostCode, parseGhost, ghostScore, ghostForm, ghostStart } from './ghost.js';
import { HELP, LETTERS, endLetter, KEEPSAKES, keepsakeFor } from './words.js';
import { SIDES, sideInfo, newSide, sideInput, sideTick } from './side.js';
import { SCENES, COUNT_SECS, SHOT_GAP, sceneSecs, sceneRun, demoPick } from './demo.js';

// how long the title can sit untouched before the opening film plays again
export const ATTRACT_SECS = 40;
// how long the game waits on a reshoot before letting the frame stand
export const BRINK_SECS = 10;
export const BONUS_SECS = 13;
// the notebook's pages: goals, letters, the bonus scene, the potter's keepsakes
export const NOTEBOOK_PAGES = 4;

export { HELP, LETTERS };

// Which piece of the soundtrack fits what's on screen.
export function themeFor(mode, run) {
  switch (mode) {
    case 'over':
      return null;
    case 'ending':
    case 'bonus':
      return 'ending';
    case 'play':
    case 'brink':
    case 'paused':
    case 'letter':
    case 'branch':
    case 'draft': {
      if (!run) return 'title';
      if (run.mode === 'rehearsal') return 'rehearsal';
      if (run.boss) return 'pugmill';
      if (run.director) return 'director';
      if (run.kiln) return 'kiln';
      if (run.caster) return 'caster';
      if (run.gallery) return 'gallery';
      const r = ((reelOf(run.step) - 1) % 15) + 1;
      return r <= 3 ? 'act1' : r <= 6 ? 'act2' : r <= 9 ? 'act3' : r <= 12 ? 'act4' : 'act5';
    }
    default:
      return 'title';
  }
}

// names for the editor's palette
export const TILE_NAMES = {
  [T.FLOOR]: 'Bench',
  [T.GAP]: 'Gap',
  [T.PLATE]: 'Hot plate',
  [T.WIRE]: 'Wire',
  [T.PRESS]: 'Press',
  [T.VENT]: 'Vent',
  [T.PUDDLE]: 'Slip',
  [T.WHEEL]: 'Wheel',
  [T.BOARD]: 'Ware board',
  [T.BEETLE]: 'Beetle',
  [T.TRIM]: 'Trimmer',
  [T.POLE]: 'Drying post',
  [T.SLOT]: 'Brick slot',
  [T.VAT]: 'Glaze vat',
  [T.SPOT]: 'Spotlight',
  [T.ROPE]: 'Rope',
};

export const letterFor = (reel) => ['act2', 'act3', 'act4', 'act5'][ACTS.slice(1).findIndex((a) => a.start === reel)] || null;

export const PALETTES = [
  { id: 'standard', name: 'Standard' },
  { id: 'deutan', name: 'Red-green safe' },
  { id: 'tritan', name: 'Blue-yellow safe' },
];
export const SHUTTERS = [
  { v: 1, name: 'Normal' },
  { v: 1.5, name: 'Slower' },
  { v: 2, name: 'Slowest' },
];
export const DIFFS = [
  { id: 'normal', name: 'Normal' },
  { id: 'beginner', name: 'Beginner' },
  { id: 'brisk', name: 'Brisk' },
];
export const ITEM_NAMES = { drop: 'Water', scrap: 'Scrap', glaze: 'Glaze', sponge: 'Sponge', heart: 'Heart' };
const STARTER_BENCH = 'KF1-FFWFFGFFUFFFR2FFFEFFFFH1FFFB';

export const SKINS = [
  { id: 'terracotta', name: 'Terracotta', need: 'yours from the start' },
  { id: 'porcelain', name: 'Porcelain', need: 'reach Act II' },
  { id: 'stoneware', name: 'Stoneware', need: 'fire 25 pots in all' },
  { id: 'raku', name: 'Raku black', need: 'outrun a pugmill without a bite' },
  { id: 'celadon', name: 'Celadon', need: 'wrap the campaign' },
];

// Finishes for Slip: purely for show, each found by ticking off notebook goals.
export const FINISHES = [
  { id: 'none', name: 'Plain', need: 0 },
  { id: 'speckle', name: 'Speckled', need: 4 },
  { id: 'crackle', name: 'Crackle', need: 9 },
  { id: 'gloss', name: 'High gloss', need: 14 },
  { id: 'stripe', name: 'Banded', need: 20 },
  { id: 'lustre', name: 'Gold lustre', need: 27 },
];
export const goalsDone = (save) => Object.keys(save.goals || {}).filter((k) => save.goals[k]).length;
export const finishUnlocked = (save, id) => goalsDone(save) >= (FINISHES.find((f) => f.id === id)?.need ?? Infinity);

export function skinUnlocked(save, id) {
  switch (id) {
    case 'porcelain':
      return save.act >= 2;
    case 'stoneware':
      return save.kiln >= 25;
    case 'raku':
      return save.cleanEscape;
    case 'celadon':
      return save.won;
    default:
      return true;
  }
}

// The studio notebook: goals that pay kiln coins once, the first time.
export const GOALS = [
  { id: 'pot', text: 'Fire your first pot', coins: 5, take: (s) => s.pots.length >= 1 },
  { id: 'perfect', text: 'Fire a perfect pot (88 degrees or more)', coins: 10, take: (s) => s.perfects >= 1 },
  { id: 'glazedHot', text: 'Fire a glazed, bone-dry pot', coins: 10, take: (s) => s.pots.some((p) => p.glazed && p.tier === 2) },
  { id: 'squish3', text: 'Squish 3 beetles in one take', coins: 10, take: (s) => s.squished >= 3 },
  { id: 'stamp5', text: 'Get stamped 5 times in one take', coins: 10, take: (s) => s.stamps >= 5 },
  { id: 'flourish', text: 'Pull off a flourish', coins: 5, take: (s) => s.flourishes >= 1 },
  { id: 'flourish5', text: 'Five flourishes in one take', coins: 15, take: (s) => s.flourishes >= 5 },
  { id: 'streak5', text: 'Reach a x5 streak', coins: 5, take: (s) => s.bestCombo >= 5 },
  { id: 'gradeS', text: 'Earn an S grade', coins: 10, take: (s) => s.grades.some((g) => g.grade === 'S') },
  { id: 'powerS', text: 'Earn an S grade in a power cut', coins: 15, take: (s) => s.grades.some((g) => g.grade === 'S' && g.cond === 'powercut') },
  { id: 'clean', text: 'Outrun a pugmill without a bite', coins: 15, take: (s) => s.cleanEscapes >= 1 },
  { id: 'ovation', text: 'Win a standing ovation', coins: 15, take: (s) => s.ovations >= 1 },
  { id: 'tools6', text: 'Carry 6 tools at once', coins: 10, take: (s) => Object.keys(s.perks).length >= 6 },
  { id: 'score50k', text: 'Score 50,000 in one take', coins: 10, take: (s) => s.score >= 50000 },
  { id: 'act2', text: 'Reach Act II', coins: 10, save: (sv) => sv.act >= 2 },
  { id: 'act3', text: 'Reach Act III', coins: 15, save: (sv) => sv.act >= 3 },
  { id: 'act4', text: 'Reach Act IV', coins: 20, save: (sv) => sv.act >= 4 },
  { id: 'act5', text: 'Reach Act V', coins: 25, save: (sv) => sv.act >= 5 },
  { id: 'cast', text: 'Fill every mould for the slip-caster', coins: 20, take: (s) => s.perfectCasts >= 1 },
  { id: 'show', text: 'Catch every pot on opening night', coins: 25, take: (s) => s.showsSaved >= 1 },
  { id: 'poses', text: 'Strike all four shapes in the spotlights', coins: 10, take: (s) => ['ball', 'flat', 'spring', 'coil'].every((f) => (s.posed || []).includes(f)) },
  { id: 'wrap', text: 'Wrap the campaign', coins: 30, save: (sv) => sv.won },
  { id: 'kiln50', text: 'Fire 50 pots in all', coins: 20, save: (sv) => sv.kiln >= 50 },
  { id: 'daily', text: 'Finish a daily take', coins: 5, end: (s) => s.daily },
  { id: 'reshoot', text: 'Reshoot a frame with a film can', coins: 10, take: (s) => s.reshoots >= 1 },
  { id: 'sStreak', text: 'Earn three S grades in a row', coins: 20, take: (s) => s.sStreak >= 3 },
  { id: 'encore', text: 'Wrap the encore', coins: 40, save: (sv) => sv.encoreWon },
  { id: 'kiln300', text: 'Last 300 frames in the endless kiln', coins: 20, take: (s) => s.mode === 'marathon' && s.step - s.start >= 300 },
  { id: 'weekly', text: "Clear this week's weekly bench", coins: 10, take: (s) => s.weekly && s.won },
  { id: 'dare', text: 'Keep a dare', coins: 10, take: (s) => s.daresWon >= 1 },
  { id: 'dares3', text: 'Keep three dares in one take', coins: 20, take: (s) => s.daresWon >= 3 },
  { id: 'overtime5', text: 'Reach reel 5 in Overtime', coins: 20, take: (s) => s.mode === 'endless' && s.step >= 4 * 48 },
  { id: 'rehearsal', text: 'Finish the rehearsal', coins: 10, end: (s) => s.cause === 'rehearsed' },
  { id: 'firing', text: 'Complete the great firing', coins: 20, take: (s) => s.firings >= 1 },
  { id: 'bench', text: 'Clear a bench you built', coins: 5, end: (s) => s.cause === 'cleared' },
  { id: 'puzzle', text: 'Solve a puzzle bench', coins: 5, end: (s) => s.cause === 'solved' },
  { id: 'puzzleGold', text: 'Solve every puzzle bench in par', coins: 30, save: (sv) => PUZZLES.every((p) => sv.puzzles?.[p.id] === 'gold') },
  { id: 'masterpiece', text: 'Fire your masterpiece', coins: 20, save: (sv) => (sv.shelf || []).length >= 1 },
  { id: 'friend', text: 'Win a boss over the kinder way', coins: 15, take: (s) => (s.friends || []).length >= 1 },
  { id: 'friends5', text: 'Win over all five bosses in one campaign', coins: 40, take: (s) => (s.friends || []).length >= 5 },
];

// The one hint for each kinder way past a boss, shown the first time it comes into view.
export const KIND_TIPS = {
  oil: ['Oil cans for Mungo', 'roll over each one as a BALL: oil it three times and it stops chasing'],
  bow: ["Ivo's last cue card: BOW", 'keep the applause at 3 or more, then go FLAT on it'],
  maud: ["M.'s pot", 'lift it FLAT, then fire it on a ware board without taking a knock'],
  blank: ['A blank mould', 'be a different shape under each of the three: show it originals'],
  shim: ['A wobbly shelf', 'go COIL on the chalk marks: three shims and the shelves hold'],
  stamp: ['Stamped: it stays on Slip', 'flat moves pay a fifth more, ball moves a fifth less'],
  burn: ['Scorched: it stays on Slip', 'heat from vents, plates, blasts and beetles bites less, but water cools less'],
  crack: ['Cracked: it stays on Slip', 'water soaks in and cools more, but every reel starts 5 degrees hotter'],
  leap: ['Changed your mind mid-leap?', 'press SPRING again to LET GO onto the floor, or BACK at the top to undo the leap'],
  road: ['A fork: the high road', 'SPRING up onto the shelf: double points and kiln coins, but breaks, no water and more heat'],
};

// one seed a day, the same for everyone who plays that day
export function dailySeed(date) {
  let h = 2166136261;
  for (const ch of 'kilnframe:' + date) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
}
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const niceDate = (d) => `${MONTHS[Number(d.slice(5, 7)) - 1]} ${Number(d.slice(8, 10))}`;

// how long a press has to stay down to count as a hold, with Tap or hold on
export const HOLD_SECS = 0.2;
// BACK: frames of film you can wind back in a reel, and what each one costs
export const BACKS_PER_REEL = 3;
export const BACK_COST = 25;

const DEFAULT_SAVE = {
  v: 4,
  coins: 0,
  upg: {},
  act: 1, // furthest act reached
  won: false,
  skin: 'terracotta',
  best: 0,
  bestEndless: 0,
  bestEncore: 0,
  bestKiln: 0,
  encoreWon: false,
  weekly: { week: '', best: 0, cleared: false },
  finish: 'none',
  kiln: 0, // pots fired across every take
  take: 1,
  cleanEscape: false,
  seenHelp: false,
  goals: {}, // notebook goals done
  daily: { date: '', best: 0 },
  rehearsed: false,
  bench: STARTER_BENCH, // the bench in the editor, as a code
  // sound effects, music and vibration all start off; the player switches them on
  music: false,
  vibrate: false,
  palette: 'standard', // colour-blind palettes: standard, deutan, tritan
  motion: null, // 'full' or 'reduced'; null follows the device setting
  slow: 1, // shutter wait multiplier
  film: 'smooth', // 'smooth' glides between frames; 'stop' steps like real stop motion
  diff: 'normal', // beginner: longer shutter, cooler kiln, first hit each reel caught; brisk: no warm-up
  hints: true, // chalk hints over what's coming, saying which shape gets you through
  studio: false, // behind the scenes: hit boxes, the seed and the numbers, and the autopilot
  leader: true, // the opening film at launch
  ghosts: { best: '', daily: { date: '', code: '' } },
  letters: {}, // letters read
  bonus: false, // the bonus scene, unlocked by wrapping all five acts
  bonusSeen: false, // it plays after the credits once; later, from the notebook
  puzzles: {}, // puzzle benches solved: 'gold' (in par) or 'silver'
  shelf: [], // masterpieces fired by wrapping a campaign, newest first
  lastPiece: null, // the masterpiece from the latest campaign take that didn't wrap
  sides: {}, // side quests' own best scores; nothing else in the game reads them
  keeps: {}, // the potter's keepsakes found, by reel
};

export class Game {
  constructor({ store, view, sound, seed = null, clock = () => 0, today = () => '2026-01-01', intro = false, leader = false, flip = null, calm = false }) {
    this.today = today;
    this.deviceCalm = calm;
    this.ghost = null; // the ghost being raced
    this.rec = null; // this take, being written down as a ghost
    this.flip = flip;
    this.store = store;
    this.view = view;
    this.sound = sound;
    this.seed = seed;
    this.clock = clock;
    this.save = this.load();
    this.mode = 'title';
    this.sel = this.defaultTitleSel();
    this.run = newRun(seed ?? undefined);
    this.wait = 0;
    this.waiting = true;
    this.ticked = 0;
    this.clapT = -10;
    this.newBest = false;
    this.toasts = [];
    this.lastStart = { mode: 'campaign', startReel: 1 };
    this.offers = [];
    this.rerollNonce = 0;
    this.draftAt = 0;
    this.overAt = 0;
    this.page = 0;
    this.earned = 0;
    this.muted = !!store.get('muted', true);
    sound.setMuted(this.muted);
    sound.setMusic?.(this.save.music);
    this.idleAt = clock();
    // the opening: a film leader and a reel of play, then Slip pinched out of a lump of clay
    if (intro && leader && this.save.leader && !this.calm) this.startLeader(false);
    else if (intro) this.startIntro();
  }

  startIntro() {
    this.mode = 'intro';
    this.introAt = this.clock();
    this.introCue = 0;
  }

  // ------------------------------------------------------------ the opening film

  // `attract` is the replay when the title sits idle: it goes back to the title
  // at the end; at launch it goes on into the clay pinch
  startLeader(attract) {
    this.leader = { at: this.clock(), attract, scene: -1, next: 0, tick: 0 };
    this.titleRun = this.run;
    this.mode = 'leader';
    this.view.wipe?.(this.clock());
  }

  endLeader() {
    const attract = this.leader?.attract;
    this.leader = null;
    this.run = this.titleRun || newRun(this.seed ?? undefined);
    this.view.reset(this.clock(), this.run);
    this.idleAt = this.clock();
    if (attract) {
      this.mode = 'title';
      this.view.wipe?.(this.clock());
    } else {
      this.startIntro();
      this.view.wipe?.(this.clock());
    }
  }

  tickLeader(t) {
    const L = this.leader;
    const lt = t - L.at;
    if (lt < COUNT_SECS) {
      // the projector's tick on each number
      if (Math.floor(lt) > L.tick - 1 && L.tick < COUNT_SECS) {
        L.tick++;
        this.sound.play('tick');
      }
      return;
    }
    // which scene is showing, and its start
    let start = COUNT_SECS;
    let k = 0;
    while (k < SCENES.length && lt >= start + sceneSecs(SCENES[k])) start += sceneSecs(SCENES[k++]);
    if (k >= SCENES.length) return this.endLeader();
    if (k !== L.scene) {
      L.scene = k;
      L.sceneAt = L.at + start;
      L.shots = 0;
      this.run = sceneRun(k);
      this.view.reset(t, this.run);
      this.view.wipe?.(t);
    }
    // the demo shoots on a steady beat, then holds the last frame
    const s = this.run;
    while (L.shots < SCENES[k].shots && t >= L.sceneAt + 0.3 + L.shots * SHOT_GAP && s.alive) {
      const ev = shoot(s, demoPick(s), 0.6);
      this.view.onShot(s, ev, t);
      // the replay on an idle title keeps quiet: only the music plays
      if (!L.attract) this.sound.shot(ev, s);
      L.shots++;
    }
  }

  // ------------------------------------------------------------ save

  load() {
    const saved = this.store.get('save', null);
    const s = { ...DEFAULT_SAVE, upg: {} };
    if (saved && typeof saved === 'object')
      Object.assign(s, saved, {
        upg: { ...(saved.upg || {}) },
        goals: { ...(saved.goals || {}) },
        daily: { ...DEFAULT_SAVE.daily, ...(saved.daily || {}) },
        weekly: { ...DEFAULT_SAVE.weekly, ...(saved.weekly || {}) },
        ghosts: { best: saved.ghosts?.best || '', daily: { date: '', code: '', ...(saved.ghosts?.daily || {}) } },
        letters: { ...(saved.letters || {}) },
        puzzles: { ...(saved.puzzles || {}) },
      });
    else {
      // carry over what the second take kept
      s.best = this.store.get('best', 0);
      s.kiln = this.store.get('kiln', 0);
      s.take = this.store.get('take', 1);
    }
    if (!skinUnlocked(s, s.skin)) s.skin = 'terracotta';
    // a campaign wrapped before Acts IV and V existed opens Act IV, and keeps Overtime
    if (saved && typeof saved === 'object' && (Number(saved.v) || 0) < 4) {
      if (saved.won) s.act = Math.max(Number(s.act) || 1, 4);
      s.v = 4;
    }
    // anything a hand-edited or damaged save got wrong falls back to the default
    // the Brisk shutter of version 1.4 became Brisk difficulty
    if (s.slow === 0.95) {
      s.slow = 1;
      s.diff = 'brisk';
    }
    if (!SHUTTERS.some((x) => x.v === s.slow)) s.slow = 1;
    if (!DIFFS.some((d) => d.id === s.diff)) s.diff = 'normal';
    if (typeof s.hints !== 'boolean') s.hints = true;
    s.hold = s.hold === true;
    if (typeof s.studio !== 'boolean') s.studio = false;
    if (s.film !== 'smooth' && s.film !== 'stop') s.film = 'smooth';
    if (!PALETTES.some((p) => p.id === s.palette)) s.palette = 'standard';
    if (s.motion !== 'full' && s.motion !== 'reduced') s.motion = null;
    for (const k of ['music', 'vibrate', 'won', 'rehearsed', 'seenHelp', 'cleanEscape', 'leader', 'bonus', 'bonusSeen']) s[k] = !!s[k];
    for (const k of ['coins', 'best', 'bestEndless', 'bestEncore', 'bestKiln', 'kiln', 'take', 'act']) if (!Number.isFinite(s[k])) s[k] = DEFAULT_SAVE[k];
    if (!s.weekly || typeof s.weekly !== 'object' || !Number.isFinite(s.weekly.best)) s.weekly = { ...DEFAULT_SAVE.weekly };
    s.encoreWon = !!s.encoreWon;
    if (!finishUnlocked(s, s.finish)) s.finish = 'none';
    if (typeof s.letters !== 'object' || !s.letters) s.letters = {};
    if (typeof s.bench !== 'string') s.bench = STARTER_BENCH;
    if (typeof s.puzzles !== 'object' || !s.puzzles) s.puzzles = {};
    // the kinder ways past the bosses already taught (one hint each, the first time)
    s.kindSeen = Object.fromEntries(Object.entries(s.kindSeen && typeof s.kindSeen === 'object' ? s.kindSeen : {}).filter(([k, v]) => v === true && KIND_TIPS[k]));
    s.keeps = Object.fromEntries(Object.entries(s.keeps && typeof s.keeps === 'object' ? s.keeps : {}).filter(([k, v]) => v === true && KEEPSAKES.some((x) => String(x.reel) === k)));
    s.sides = Object.fromEntries(Object.entries(s.sides && typeof s.sides === 'object' ? s.sides : {}).filter(([k, v]) => SIDES.some((x) => x.id === k) && Number.isFinite(v)));
    const okPiece = (p) => p && typeof p === 'object' && Array.isArray(p.bands) && p.bands.every((b) => ['ball', 'flat', 'spring', 'coil'].includes(b?.form));
    s.shelf = Array.isArray(s.shelf) ? s.shelf.filter(okPiece).slice(0, 4) : [];
    if (!okPiece(s.lastPiece)) s.lastPiece = null;
    for (const k of Object.keys(s.puzzles)) if (s.puzzles[k] !== 'gold' && s.puzzles[k] !== 'silver') delete s.puzzles[k];
    return s;
  }

  persist() {
    this.store.set('save', this.save);
  }

  // tick off any notebook goals this take (or the save) has reached
  checkGoals(finished = false) {
    const s = this.run;
    const sv = this.save;
    for (const g of GOALS) {
      if (sv.goals[g.id]) continue;
      const done = (g.take && g.take(s)) || (g.save && g.save(sv)) || (finished && g.end && g.end(s));
      if (!done) continue;
      sv.goals[g.id] = true;
      sv.coins += g.coins;
      this.goalCoins = (this.goalCoins || 0) + g.coins;
      this.toast(`Notebook: ${g.text}`, `+${g.coins} kiln coins`);
      this.sound.play('coin');
      const fin = FINISHES.find((f) => f.need === goalsDone(sv) && f.need > 0);
      if (fin) this.toast(`New finish for Slip: ${fin.name}`, 'pick it on the title slate');
    }
  }

  toast(text, sub = '') {
    this.toasts.push({ text, sub, t0: this.clock() });
    if (this.toasts.length > 3) this.toasts.shift();
  }

  // unlock checks that can fire mid-take, so they're kept even if you quit
  checkUnlocks() {
    for (const sk of SKINS) {
      const key = 'skin_' + sk.id;
      if (skinUnlocked(this.save, sk.id) && !this.save[key] && sk.id !== 'terracotta') {
        this.save[key] = true;
        this.toast(`New clay: ${sk.name}`, 'change it on the title slate');
      }
    }
    this.persist();
  }

  // reduced motion: the player's choice, or the device's when they haven't made one
  get calm() {
    return this.save.motion ? this.save.motion === 'reduced' : this.deviceCalm;
  }

  // a buzz in the hand: only when vibration is on
  haptic(kind) {
    if (this.save.vibrate) this.onHaptic?.(kind);
  }

  // ------------------------------------------------------------ menus

  defaultTitleSel() {
    // a new player starts on the rehearsal
    if (!this.save.rehearsed && this.save.act <= 1) return this.menu()?.items.findIndex((i) => i.id === 'rehearsal') ?? 0;
    return Math.min(this.save.act, ACTS.length) - 1;
  }

  menu() {
    const sv = this.save;
    // while the clapper snaps, the title slate is what's on screen
    switch (this.mode === 'clapping' ? 'title' : this.mode) {
      case 'title': {
        const today = this.today();
        const daily = sv.daily.date === today ? sv.daily.best : 0;
        const items = ACTS.map((a, i) => ({
          id: 'act' + (i + 1),
          label: `${a.name}  ·  ${a.title}`,
          sub: sv.act > i ? `reels ${a.start} to ${a.start + 2}` : `reach reel ${a.start} to start here`,
          locked: sv.act <= i,
        }));
        items.push({ id: 'takes', label: 'More takes', sub: daily ? `daily best ${daily} · weekly, encore, endless kiln` : 'daily, weekly, encore, endless kiln, ghosts' });
        const solved = PUZZLES.filter((p) => sv.puzzles[p.id]).length;
        const golds = PUZZLES.filter((p) => sv.puzzles[p.id] === 'gold').length;
        const piece = sv.shelf[0];
        items.push({
          id: 'shelf',
          label: 'Your masterpiece',
          sub: piece ? `${sv.shelf.length} fired  ·  latest: ${PIECE_NAMES[piece.ending].toLowerCase()}` : sv.lastPiece ? `unfired, ${sv.lastPiece.bands.length} bands: wrap a campaign to fire it` : 'a pot shaped by how you play a campaign',
        });
        items.push({ id: 'puzzles', label: 'Puzzle box', sub: solved ? `${solved} of ${PUZZLES.length} solved  ·  ${golds} in par` : 'ten handmade benches to work out' });
        items.push({ id: 'rehearsal', label: 'Rehearsal', sub: sv.rehearsed ? 'practise every move, no cost' : 'new? learn the moves here', col: 2 });
        items.push({ id: 'shop', label: 'Tool rack', sub: 'spend kiln coins on upgrades', right: `${sv.coins} coins`, col: 2 });
        const done = GOALS.filter((g) => sv.goals[g.id]).length;
        items.push({ id: 'notebook', label: 'Studio notebook', sub: 'goals that pay kiln coins', right: `${done}/${GOALS.length}`, col: 2 });
        items.push({ id: 'editor', label: 'Bench editor', sub: 'build a bench, share it as a code', col: 2 });
        const sk = SKINS.find((k) => k.id === sv.skin);
        const owned = SKINS.filter((k) => skinUnlocked(sv, k.id)).length;
        items.push({ id: 'skin', label: `Clay: ${sk.name}`, sub: BODIES[sk.id]?.trait || '', right: owned > 1 ? 'change' : '', col: 2 });
        const fin = FINISHES.find((f) => f.id === sv.finish) || FINISHES[0];
        const nextFin = FINISHES.find((f) => f.need > goalsDone(sv));
        items.push({
          id: 'finish',
          label: `Finish: ${fin.name}`,
          sub: nextFin ? `${nextFin.need - goalsDone(sv)} more goals for the next` : 'every finish found',
          right: FINISHES.filter((f) => finishUnlocked(sv, f.id)).length > 1 ? 'change' : '',
          col: 2,
        });
        items.push({ id: 'help', label: 'How to play', sub: 'the rules, page by page', col: 2 });
        items.push({ id: 'options', label: 'Options', sub: 'sound, music, vibration, colours, motion', col: 2 });
        return { title: 'KILNFRAME', items };
      }
      case 'takes': {
        const today = this.today();
        const daily = sv.daily.date === today ? sv.daily.best : 0;
        const wk = weekKey(today);
        const weekly = sv.weekly.week === wk ? sv.weekly.best : 0;
        return {
          title: 'MORE TAKES',
          items: [
            { id: 'daily', label: `Daily take  ·  ${niceDate(today)}`, sub: daily ? `today's best ${daily}` : 'a new bench every day, no upgrades' },
            { id: 'weekly', label: `Weekly bench  ·  week ${Number(wk.slice(6))}`, sub: weekly ? `this week's best ${weekly}` : "everyone's bench this week, no upgrades" },
            { id: 'marathon', label: 'Endless kiln', sub: sv.act >= 2 ? `one long reel that keeps speeding up${sv.bestKiln ? `  ·  best ${sv.bestKiln}` : ''}` : 'reach Act II to open', locked: sv.act < 2 },
            { id: 'endless', label: 'Overtime', sub: sv.won ? `the reels keep coming${sv.bestEndless ? `  ·  best ${sv.bestEndless}` : ''}` : 'wrap the campaign to open', locked: !sv.won },
            { id: 'encore', label: 'Encore', sub: sv.won ? `five acts remixed, harder, bosses in pairs${sv.bestEncore ? `  ·  best ${sv.bestEncore}` : ''}` : 'wrap the campaign to open', locked: !sv.won },
            { id: 'ghosts', label: 'Ghost race', sub: "race your best take, or a friend's" },
            { id: 'sides', label: 'Side quests', sub: 'three little studio games, just for fun' },
            { id: 'back', label: 'Back' },
          ],
        };
      }
      case 'shelf':
        return { title: 'YOUR MASTERPIECE', items: [{ id: 'back', label: 'Done' }] };
      case 'sides':
        return {
          title: 'SIDE QUESTS',
          items: [
            ...SIDES.map((x) => ({ id: 'side_' + x.id, label: x.name, sub: x.short, right: sv.sides[x.id] ? `best ${sv.sides[x.id]}${x.unit === '%' ? '%' : ''}` : '' })),
            { id: 'back', label: 'Back' },
          ],
        };
      case 'side':
        return this.side?.done ? { title: sideInfo(this.side.kind).name.toUpperCase(), items: [{ id: 'side_again', label: 'Play again' }, { id: 'sides', label: 'Side quests' }, { id: 'quit', label: 'Title' }] } : null;
      case 'puzzles': {
        const items = PUZZLES.map((p, k) => ({
          id: 'pz_' + p.id,
          label: `${k + 1}. ${p.name}`,
          sub: this.puzzleOpen(k) ? `par ${p.par} ${p.par === 1 ? 'change' : 'changes'}${p.pots ? `  ·  fire ${p.pots} pot` : ''}` : 'solve the one before to open',
          right: sv.puzzles[p.id] === 'gold' ? 'in par' : sv.puzzles[p.id] === 'silver' ? 'solved' : '',
          star: sv.puzzles[p.id] || null,
          locked: !this.puzzleOpen(k),
        }));
        items.push({ id: 'back', label: 'Back' });
        return { title: 'PUZZLE BOX', items };
      }
      case 'paused':
        return {
          title: 'PAUSED',
          items: [
            { id: 'resume', label: 'Keep shooting' },
            { id: 'sound', label: this.muted ? 'Sound effects: off' : 'Sound effects: on' },
            { id: 'music', label: this.save.music ? 'Music: on' : 'Music: off' },
            { id: 'vibrate', label: this.save.vibrate ? 'Vibration: on' : 'Vibration: off' },
            { id: 'options', label: 'More options' },
            ...((this.flip?.count || 0) > 2 ? [{ id: 'flipbook', label: "Director's cut" }] : []),
            ...(sv.studio && this.run?.mode !== 'rehearsal' ? [{ id: 'autopilot', label: this.autopilot ? 'Autopilot: on' : 'Autopilot: off' }] : []),
            ...(this.run?.mode === 'puzzle' && (this.cuts?.length || 0) > 0 ? [{ id: 'undo', label: 'Step back a frame' }] : []),
            { id: 'restart', label: this.run?.mode === 'puzzle' ? 'Start the puzzle again' : 'Restart this take' },
            { id: 'quit', label: 'Back to the title' },
          ],
        };
      case 'options': {
        const pal = PALETTES.find((p) => p.id === sv.palette) || PALETTES[0];
        const sh = SHUTTERS.find((x) => x.v === sv.slow) || SHUTTERS[0];
        return {
          title: 'OPTIONS',
          items: [
            { id: 'sound', label: 'Sound effects', right: this.muted ? 'off' : 'on' },
            { id: 'music', label: 'Music', right: sv.music ? 'on' : 'off' },
            { id: 'vibrate', label: 'Vibration', right: sv.vibrate ? 'on' : 'off' },
            { id: 'palette', label: 'Colours', right: pal.name },
            { id: 'diff', label: 'Difficulty', right: (DIFFS.find((d) => d.id === sv.diff) || DIFFS[0]).name },
            { id: 'hints', label: 'Shape hints', right: sv.hints ? 'on' : 'off' },
            { id: 'hold', label: 'Tap or hold', right: sv.hold ? 'hold for big moves' : 'off' },
            { id: 'studio', label: 'Behind the scenes', right: sv.studio ? 'on' : 'off' },
            { id: 'film', label: 'Film', right: sv.film === 'stop' ? 'stop-motion' : 'smooth' },
            { id: 'motion', label: 'Motion', right: this.calm ? 'reduced' : 'full' },
            { id: 'slow', label: 'Shutter', right: sh.name },
            { id: 'leader', label: 'Opening film', right: sv.leader ? 'on' : 'off' },
            { id: 'fullscreen', label: 'Full screen' },
            { id: 'back', label: 'Done' },
          ],
        };
      }
      case 'ghosts': {
        const best = parseGhost(sv.ghosts.best);
        const day = sv.ghosts.daily.date === this.today() ? parseGhost(sv.ghosts.daily.code) : null;
        return {
          title: 'GHOST RACE',
          items: [
            {
              id: 'race_best',
              label: 'Race your best take',
              sub: best ? `${best.final} points, from ${ACTS[actOf(best.reel) - 1].name}` : 'finish a campaign take first',
              locked: !best,
            },
            { id: 'race_daily', label: "Race today's best daily take", sub: day ? `${day.final} points` : 'play the daily take first', locked: !day },
            { id: 'race_code', label: 'Race a ghost code', sub: "a friend's take, from a code that starts KG1-" },
            { id: 'back', label: 'Done' },
          ],
        };
      }
      case 'over': {
        const m = this.run.mode;
        if (m === 'rehearsal')
          return {
            title: 'REHEARSAL DONE',
            items: [
              { id: 'act1', label: 'Start Act I' },
              { id: 'again', label: 'Rehearse again' },
              { id: 'quit', label: 'Title' },
            ],
          };
        if (m === 'puzzle') {
          const k = PUZZLES.findIndex((p) => p.id === this.run.puzzle);
          const next = this.run.won && k + 1 < PUZZLES.length ? [{ id: 'pz_' + PUZZLES[k + 1].id, label: 'Next puzzle' }] : [];
          const undo = !this.run.won && (this.cuts?.length || 0) > 0 ? [{ id: 'undo', label: 'Step back a frame' }] : [];
          return {
            title: this.run.won ? 'SOLVED!' : 'CUT!',
            items: [...next, ...undo, { id: 'again', label: this.run.won ? 'Play it again' : 'Try again' }, { id: 'puzzles', label: 'Puzzle box' }, { id: 'quit', label: 'Title' }],
          };
        }
        const share = this.rec && this.rec.steps >= 8 ? [{ id: 'ghostcode', label: 'Share as a ghost', right: 'KG1- code' }] : [];
        if (m === 'custom')
          return {
            title: this.run.won ? 'BENCH CLEARED' : 'CUT!',
            items: [{ id: 'editor', label: 'Back to the editor' }, { id: 'again', label: 'Play it again' }, ...share, { id: 'quit', label: 'Title' }],
          };
        const items = [
          { id: 'again', label: this.run.won ? 'Shoot it again' : 'Another take' },
          { id: 'shop', label: 'Tool rack', right: `${sv.coins} coins` },
          { id: 'quit', label: 'Title' },
        ];
        if ((this.flip?.count || 0) > 4) items.splice(1, 0, { id: 'flipbook', label: "Director's cut", right: `${this.flip.count} frames` });
        if (share.length) items.splice(items.length - 1, 0, ...share);
        return { title: this.run.won ? "THAT'S A WRAP!" : 'CUT!', items };
      }
      case 'editor':
        return { title: 'BENCH EDITOR', items: this.editorItems() };
      case 'branch':
        return {
          title: 'THE NEXT BENCH',
          items: [
            { id: 'bench_plain', label: 'As it comes', sub: 'the bench as planned  ·  score x1' },
            { id: 'bench_steady', label: BRANCHES.steady.name, sub: BRANCHES.steady.text },
            { id: 'bench_wild', label: BRANCHES.wild.name, sub: BRANCHES.wild.text },
          ],
        };
      case 'flipbook': {
        const can = this.canPlayOn();
        return {
          title: "DIRECTOR'S CUT",
          items: [
            ...(can ? [{ id: 'playon', label: 'Play on from here' }] : []),
            { id: 'gif', label: 'Make a GIF' },
            { id: 'back', label: 'Done' },
          ],
        };
      }
      case 'shop': {
        const items = UPGRADES.map((u) => {
          const lvl = sv.upg[u.id] || 0;
          const cost = upgradeCost(u.id, lvl);
          return {
            id: 'buy_' + u.id,
            label: u.name,
            sub: u.text,
            level: lvl,
            levels: u.costs.length,
            right: cost === null ? 'owned' : `${cost} coins`,
            locked: cost === null || cost > sv.coins,
          };
        });
        items.push({ id: 'back', label: 'Done' });
        return { title: 'TOOL RACK', items, coins: sv.coins };
      }
      case 'draft': {
        const items = this.offers.map((id) => ({ id: 'perk_' + id, label: perkInfo(id).name, sub: perkInfo(id).text, perk: id }));
        if (this.run.rerolls > 0) items.push({ id: 'reroll', label: 'Second opinion', sub: 'draw a fresh set of tools (once a take)' });
        const dare = dareOffer(this.run);
        if (dare) {
          const d = dareInfo(dare);
          const on = this.run.dare?.id === dare;
          items.push({
            id: 'dare',
            dare,
            on,
            label: on ? `Dare taken: ${d.name}` : `Take a dare: ${d.name}`,
            sub: `${d.text}. Break it and you miss a tool pick.`,
            right: on ? 'taken' : `+${darePay(reelOf(this.run.step), dare).toLocaleString('en-US')}`,
          });
        }
        return { title: 'PICK A TOOL', items };
      }
      default:
        return null;
    }
  }

  // what the three shape buttons say in each mode
  buttons() {
    const back = ['✕ BACK', 'Esc'];
    if (this.mode === 'play' || this.mode === 'clapping') return { flat: ['▼ FLAT', '↓ / S'], ball: ['● BALL', '→ / D'], spring: ['▲ SPRING', '↑ / SPACE'], coil: ['◆ COIL', '← / A'] };
    if (this.mode === 'brink') return { flat: ['', ''], ball: ['● RESHOOT', ''], spring: ['', ''], coil: ['✕ CUT', ''] };
    if (this.mode === 'help') return { flat: ['▶ NEXT', ''], ball: ['● DONE', ''], spring: ['◀ BACK', ''], coil: back };
    if (this.mode === 'notebook') return { flat: ['▶ PAGE', ''], ball: ['● DONE', ''], spring: ['◀ PAGE', ''], coil: back };
    if (this.mode === 'editor') return { flat: ['◀ LEFT', '← / S'], ball: ['● TILE', 'Enter'], spring: ['RIGHT ▶', '→ / W'], coil: back };
    if (this.mode === 'ending' || this.mode === 'intro' || this.mode === 'letter' || this.mode === 'leader' || this.mode === 'bonus') return { flat: ['● SKIP', ''], ball: ['● SKIP', ''], spring: ['● SKIP', ''], coil: ['● SKIP', ''] };
    if (this.mode === 'flipbook') return { flat: ['◀ STEP', ''], ball: [this.flipPlay ? '● PAUSE' : this.canPlayOn() ? '● PLAY ON' : '● PLAY', ''], spring: ['STEP ▶', ''], coil: back };
    if (this.mode === 'draft') return { flat: ['▶ NEXT', ''], ball: ['● TAKE', ''], spring: ['◀ PREV', ''], coil: ['', ''] };
    if (this.mode === 'side' && !this.side?.done) {
      if (this.side?.kind === 'glaze') return { flat: ['COBALT', '↓'], ball: ['AMBER', '→'], spring: ['HONEY', '↑'], coil: ['CELADON', '←'] };
      if (this.side?.kind === 'find') return { flat: ['', ''], ball: ['● HINT', 'H'], spring: ['', ''], coil: ['✕ STOP', 'Esc'] };
      const [l, r] = this.side?.kind === 'wheel' ? ['◀ IN', 'OUT ▶'] : ['◀ LEFT', 'RIGHT ▶'];
      return { flat: [r, '→'], ball: [l, ''], spring: [r, ''], coil: [l, '←'] };
    }
    if (this.mode === 'side') return { flat: ['▼ DOWN', ''], ball: ['● PICK', ''], spring: ['▲ UP', ''], coil: ['✕ BACK', ''] };
    if (this.mode === 'branch') return { flat: ['▼ DOWN', ''], ball: ['● PICK', ''], spring: ['▲ UP', ''], coil: ['', ''] };
    if (this.mode === 'title') return { flat: ['▼ DOWN', ''], ball: ['● PICK', ''], spring: ['▲ UP', ''], coil: ['⚙ OPTIONS', ''] };
    if (this.mode === 'over') return { flat: ['▼ DOWN', ''], ball: ['● PICK', ''], spring: ['▲ UP', ''], coil: ['', ''] };
    return { flat: ['▼ DOWN', ''], ball: ['● PICK', ''], spring: ['▲ UP', ''], coil: back };
  }

  // ------------------------------------------------------------ input

  // Tap or hold (Options): on the bench a press waits to see whether it's a tap
  // (lifted inside HOLD_SECS: the shape as usual) or a hold (still down at
  // HOLD_SECS: the big version of it). With it off, a press shoots at once, as
  // always. `src` names the key, button or finger, so its lift can be matched.
  pressDown(form, src) {
    if (!this.save.hold || this.mode !== 'play' || this.autopilot || !form) return this.press(form);
    this.sound.wake();
    // a second press while one is still waiting: the first one was a tap
    if (this.held && this.held.src !== src) this.releaseHeld();
    if (this.held && this.held.src === src) {
      // the same finger, now swiping: it becomes that shape, still waiting
      this.held.form = form;
      return;
    }
    this.held = { form, src, t0: this.clock() };
  }
  pressUp(src) {
    if (!this.held || this.held.src !== src) return;
    this.releaseHeld();
  }
  releaseHeld(big = false) {
    const h = this.held;
    this.held = null;
    if (h && this.mode === 'play') this.press(h.form, big);
  }

  press(form, big = false) {
    this.sound.wake();
    const t = this.clock();
    this.idleAt = t;
    if (this.mode === 'leader') return this.skipLeader();
    if (this.mode === 'brink') {
      if (form === 'ball') return this.reshoot();
      if (form === 'coil') return this.cut();
      return;
    }
    // a side quest in progress takes every button as its own
    if (this.mode === 'side' && this.side && !this.side.done) return this.sidePress(form);
    // off the bench, the coil button is a way back (or, on the title, to the options)
    if (form === 'coil' && this.mode !== 'play') {
      if (this.mode === 'title') return this.choose('options');
      if (this.mode === 'clapping') {
        this.buffered = { form, t };
        return;
      }
      if (this.mode === 'draft' || this.mode === 'over' || this.mode === 'branch') return;
      if (this.mode === 'ending' || this.mode === 'intro' || this.mode === 'letter') form = 'ball';
      else return this.back();
    }
    switch (this.mode) {
      case 'play':
        this.waiting = false;
        this.takeShot(form, big);
        return;
      case 'letter':
        return this.closeLetter();
      case 'clapping':
        // a press while the clapperboard is still closing is kept, and shot the
        // moment the take starts, so an eager first tap isn't lost
        this.buffered = { form, t };
        return;
      case 'notebook':
        if (form === 'ball') return this.choose(this.page === 2 && this.save.bonus ? 'bonus' : 'back');
        this.page = (this.page + (form === 'spring' ? NOTEBOOK_PAGES - 1 : 1)) % NOTEBOOK_PAGES;
        this.sound.play('page');
        return;
      case 'bonus':
        if (t - this.bonusAt > 1.2) this.endBonus();
        return;
      case 'ending':
        if (t - this.endAt > 1.5) this.toOver();
        return;
      case 'intro':
        return this.endIntro();
      case 'flipbook': {
        const n = this.flip?.count || 0;
        if (!n) return;
        // paused on a frame: BALL plays on from it (the director's cut)
        if (form === 'ball' && !this.flipPlay && this.canPlayOn()) return this.choose('playon');
        if (form === 'ball') this.flipPlay = !this.flipPlay;
        else {
          this.flipPlay = false;
          this.flipIdx = (this.flipIdx + (form === 'flat' ? n - 1 : 1)) % n;
        }
        this.sound.play('page');
        return;
      }
      case 'editor':
        if (this.codeBox) return;
        if (form === 'ball') return this.choose('cycle');
        this.edit.cur = Math.max(0, Math.min(this.edit.cols.length - 1, this.edit.cur + (form === 'flat' ? -1 : 1)));
        this.syncEditor();
        this.sound.play('menu');
        return;
      case 'help':
        if (form === 'ball' || (form === 'flat' && this.page === HELP.length - 1)) return this.choose('back');
        this.page = (this.page + (form === 'flat' ? 1 : HELP.length - 1)) % HELP.length;
        this.sound.play('page');
        return;
      case 'over':
        if (t - this.overAt < 1.3) return;
        break;
      case 'draft':
      case 'branch':
        if (t < this.draftAt) return;
        break;
    }
    const m = this.menu();
    if (!m) return;
    if (form === 'ball') return this.choose(m.items[this.sel].id);
    const n = m.items.length;
    this.sel = (this.sel + (form === 'flat' ? 1 : n - 1)) % n;
    this.sound.play('menu');
  }

  // a tap during the opening film: straight to the title
  skipLeader() {
    if (!this.leader || this.clock() - this.leader.at < 0.3) return;
    this.leader.attract = true;
    this.endLeader();
  }

  // Escape / P / the pause button
  back() {
    this.idleAt = this.clock();
    switch (this.mode) {
      case 'leader':
        return this.skipLeader();
      case 'play':
        this.mode = 'paused';
        this.sel = 0;
        this.sound.play('menu');
        return;
      case 'brink':
        return this.cut();
      case 'paused':
        return this.choose('resume');
      case 'shop':
      case 'help':
      case 'notebook':
      case 'options':
      case 'takes':
      case 'puzzles':
      case 'shelf':
        return this.choose('back');
      case 'sides':
        this.mode = 'takes';
        this.sel = Math.max(0, this.menu().items.findIndex((i) => i.id === 'sides'));
        this.view.wipe?.(this.clock());
        return;
      case 'side':
        return this.choose('sides');
      case 'ghosts':
        if (this.codeBox) return this.closeCode();
        return this.choose('back');
      case 'over':
        if (this.codeBox) return this.closeCode();
        return;
      case 'letter':
        return this.closeLetter();
      case 'editor':
        if (this.codeBox) return this.closeCode();
        return this.choose('back');
      case 'ending':
        return this.toOver();
      case 'bonus':
        return this.endBonus();
      case 'intro':
        return this.endIntro();
      case 'flipbook':
        return this.choose('back');
    }
  }

  // a tap on a menu row, or a pick from the keys
  choose(id) {
    const sv = this.save;
    const t = this.clock();
    this.idleAt = t;
    if (this.mode === 'clapping') return;
    if (this.mode === 'leader') return this.skipLeader();
    if (this.mode === 'intro') return this.endIntro();
    if (this.mode === 'letter') return this.closeLetter();
    if (this.mode === 'draft' && t < this.draftAt) return;
    if (this.mode === 'editor' && this.editorChoose(id)) return;
    if (this.mode === 'notebook' && /^keep_\d+$/.test(id)) {
      this.keepSel = Number(id.slice(5));
      this.sound.play('page');
      return;
    }
    if (this.mode === 'side' && /^(lane\d|dip_|side_in$|side_out$)/.test(id)) return this.sideTap(id);
    if (this.mode === 'over' && t - this.overAt < 1.3) return;
    const m = this.menu();
    const item = m?.items.find((i) => i.id === id);
    if (m && item) this.sel = m.items.indexOf(item);
    if (item?.locked) {
      this.sound.play('nope');
      this.view.nudge?.();
      return;
    }
    // a locked take refuses wherever it is chosen from
    const lockedTake = (id === 'endless' || id === 'encore') ? !sv.won : id === 'marathon' ? sv.act < 2 : /^act\d$/.test(id) ? sv.act < Number(id[3]) : false;
    if (lockedTake) {
      this.sound.play('nope');
      this.view.nudge?.();
      return;
    }
    if (id === 'rehearsal') return this.clap({ mode: 'rehearsal', startReel: 1 });
    if (id === 'encore') return this.clap({ mode: 'encore', startReel: 1 });
    if (id === 'marathon') return this.clap({ mode: 'marathon', startReel: 1 });
    if (id === 'weekly') {
      const wk = weekKey(this.today());
      return this.clap({ mode: 'custom', startReel: 1, bench: weeklyBench(wk), weekly: wk });
    }
    if (id.startsWith('race_')) {
      if (id === 'race_code') {
        this.codeBox = { mode: 'load', what: 'ghost', code: '' };
        return;
      }
      const code = id === 'race_best' ? sv.ghosts.best : sv.ghosts.daily.code;
      return this.raceGhost(parseGhost(code), id === 'race_best' ? 'your best' : "today's best");
    }
    if (id === 'editor') return this.openEditor();
    if (id.startsWith('pz_')) {
      const k = PUZZLES.findIndex((p) => p.id === id.slice(3));
      if (k < 0 || !this.puzzleOpen(k)) {
        this.sound.play('nope');
        this.view.nudge?.();
        return;
      }
      return this.clap({ mode: 'puzzle', startReel: 1, puzzle: PUZZLES[k].id });
    }
    if (id.startsWith('act') || id === 'endless' || id === 'daily') {
      const start =
        id === 'endless'
          ? { mode: 'endless', startReel: 1 }
          : id === 'daily'
            ? { mode: 'campaign', startReel: 1, daily: this.today() }
            : { mode: 'campaign', startReel: ACTS[Number(id[3]) - 1].start };
      return this.clap(start);
    }
    if (id.startsWith('buy_')) {
      const uid = id.slice(4);
      const lvl = sv.upg[uid] || 0;
      const cost = upgradeCost(uid, lvl);
      if (cost === null || cost > sv.coins) return this.sound.play('nope');
      sv.coins -= cost;
      sv.upg[uid] = lvl + 1;
      this.persist();
      this.sound.play('coin');
      this.toast(`Bought: ${UPGRADES.find((u) => u.id === uid).name}`, 'it lasts for every take from now on');
      return;
    }
    if (id.startsWith('perk_')) {
      takePerk(this.run, id.slice(5));
      this.sound.play('perk');
      this.view.onPerk?.(this.run, id.slice(5), t);
      this.rerollNonce = 0;
      return this.nextDraftOrPlay();
    }
    switch (id) {
      case 'bench_plain':
      case 'bench_steady':
      case 'bench_wild': {
        if (this.mode !== 'branch' || t < this.draftAt) return;
        const kind = id.slice(6);
        if (kind !== 'plain' && setBranch(this.run, kind)) {
          // the bench ahead is rebuilt: the director's cut forgets the old one,
          // and the ghost of this take would no longer fit the seed's bench
          for (const k of [...(this.pristine?.keys() || [])]) if (k >= this.run.pos + 3) this.pristine.delete(k);
          this.notePristine();
          this.rec = null;
          this.toast(BRANCHES[kind].name, BRANCHES[kind].text);
        }
        this.sound.play('menu');
        this.mode = 'play';
        this.waiting = true;
        this.wait = 0;
        this.view.wipe?.(t);
        if (this.pendingLetter) {
          const pl = this.pendingLetter;
          this.pendingLetter = null;
          this.queueLetter(pl);
        }
        return;
      }
      case 'playon': {
        const f = this.flip?.frames?.[this.flipIdx];
        if (f && Number.isInteger(f.cut)) this.playOn(f.cut);
        return;
      }
      case 'flipbook':
        this.codeBox = null;
        this.flipFrom = this.mode;
        this.mode = 'flipbook';
        // from the pause menu it opens on the latest frame, paused, ready to scrub back
        this.flipIdx = this.flipFrom === 'paused' ? Math.max(0, (this.flip?.count || 1) - 1) : 0;
        this.flipPlay = this.flipFrom !== 'paused';
        this.flipT = 0;
        this.view.wipe?.(t);
        return;
      case 'gif':
        this.gifWanted = true;
        return;
      case 'music':
        return this.toggleMusic();
      case 'vibrate':
        sv.vibrate = !sv.vibrate;
        this.persist();
        this.haptic('test');
        return;
      case 'palette': {
        const i = PALETTES.findIndex((p) => p.id === sv.palette);
        sv.palette = PALETTES[(i + 1) % PALETTES.length].id;
        this.persist();
        this.sound.play('menu');
        return;
      }
      case 'leader':
        sv.leader = !sv.leader;
        this.persist();
        this.sound.play('menu');
        return;
      case 'diff': {
        const i = DIFFS.findIndex((d) => d.id === sv.diff);
        sv.diff = DIFFS[(i + 1) % DIFFS.length].id;
        if (this.run && !this.run.daily && !this.run.weekly) this.run.diff = sv.diff;
        this.persist();
        this.sound.play('menu');
        return;
      }
      case 'studio':
        sv.studio = !sv.studio;
        if (!sv.studio) this.autopilot = false;
        this.persist();
        this.sound.play('menu');
        return;
      case 'autopilot':
        this.toggleAutopilot();
        if (this.mode === 'paused') {
          this.mode = 'play';
          this.waiting = true;
        }
        return;
      case 'hints':
        sv.hints = !sv.hints;
        this.persist();
        this.sound.play('menu');
        return;
      case 'hold':
        sv.hold = !sv.hold;
        this.persist();
        this.sound.play('menu');
        if (sv.hold) this.toast('Tap or hold', 'tap a shape as usual; hold it a moment for the big version');
        return;
      case 'film':
        sv.film = sv.film === 'stop' ? 'smooth' : 'stop';
        this.persist();
        this.sound.play('menu');
        return;
      case 'motion':
        sv.motion = this.calm ? 'full' : 'reduced';
        this.persist();
        this.sound.play('menu');
        return;
      case 'slow': {
        const i = SHUTTERS.findIndex((x) => x.v === sv.slow);
        sv.slow = SHUTTERS[(i + 1) % SHUTTERS.length].v;
        this.run.slow = sv.slow;
        this.persist();
        this.sound.play('menu');
        return;
      }
      case 'options':
        this.optFrom = this.mode;
        this.optSel = this.sel;
        this.mode = 'options';
        this.sel = 0;
        if (this.optFrom !== 'paused') this.view.wipe?.(t);
        this.sound.play('menu');
        return;
      case 'takes':
        this.mode = 'takes';
        this.sel = 0;
        this.view.wipe?.(t);
        this.sound.play('menu');
        return;
      case 'puzzles': {
        this.codeBox = null;
        this.mode = 'puzzles';
        // the first puzzle not yet solved in par, or the last one open
        const k = PUZZLES.findIndex((p, i) => this.puzzleOpen(i) && sv.puzzles[p.id] !== 'gold');
        this.sel = k >= 0 ? k : 0;
        this.view.wipe?.(t);
        this.sound.play('menu');
        return;
      }
      case 'undo':
        return this.undoPuzzle();
      case 'sides':
        this.side = null;
        this.mode = 'sides';
        this.sel = 0;
        this.view.wipe?.(t);
        this.sound.play('menu');
        return;
      case 'side_again':
        return this.startSide(this.side?.kind || 'wheel');
      case 'side_wheel':
      case 'side_cat':
      case 'side_find':
      case 'side_glaze':
        return this.startSide(id.slice(5));
      case 'shelf':
        this.mode = 'shelf';
        this.sel = 0;
        this.view.wipe?.(t);
        this.sound.play('page');
        return;
      case 'finish': {
        const owned = FINISHES.filter((f) => finishUnlocked(sv, f.id));
        const i = owned.findIndex((f) => f.id === sv.finish);
        sv.finish = owned[(i + 1) % owned.length].id;
        this.persist();
        this.sound.play(owned.length > 1 ? 'glaze' : 'nope');
        return;
      }
      case 'ghosts':
        this.mode = 'ghosts';
        this.sel = sv.ghosts.best ? 0 : 2;
        this.codeBox = null;
        this.view.wipe?.(t);
        this.sound.play('menu');
        return;
      case 'bonus':
        if (!sv.bonus) return this.sound.play('nope');
        return this.startBonus('notebook');
      case 'ghostcode':
        this.codeBox = { mode: 'share', what: 'ghost', code: ghostCode(this.rec) };
        return;
      case 'fullscreen':
        this.onFullscreen?.();
        return;
      case 'dare': {
        // take or drop the dare for the coming reel; the draft stays open
        if (this.mode !== 'draft') return;
        const on = !this.run.dare;
        takeDare(this.run, on);
        this.sound.play(on ? 'job' : 'menu');
        return;
      }
      case 'reshoot':
        return this.mode === 'brink' ? this.reshoot() : undefined;
      case 'cut':
        return this.mode === 'brink' ? this.cut() : undefined;
      case 'reroll':
        this.run.rerolls--;
        this.rerollNonce++;
        this.offers = perkOffer(this.run, this.rerollNonce);
        this.sel = 0;
        this.sound.play('page');
        return;
      case 'shop':
        this.codeBox = null;
        this.from = this.mode;
        this.mode = 'shop';
        this.sel = 0;
        this.view.wipe?.(t);
        this.sound.play('menu');
        return;
      case 'skin': {
        const owned = SKINS.filter((k) => skinUnlocked(sv, k.id));
        const i = owned.findIndex((k) => k.id === sv.skin);
        sv.skin = owned[(i + 1) % owned.length].id;
        this.persist();
        this.sound.play(owned.length > 1 ? 'squish' : 'nope');
        return;
      }
      case 'notebook':
        this.mode = 'notebook';
        this.page = 0;
        this.view.wipe?.(t);
        this.sound.play('page');
        return;
      case 'help':
        this.mode = 'help';
        this.page = 0;
        this.view.wipe?.(t);
        sv.seenHelp = true;
        this.persist();
        return;
      case 'back':
        if (this.mode === 'options') {
          this.mode = this.optFrom === 'paused' ? 'paused' : 'title';
          this.sel = this.optFrom === 'paused' ? 4 : this.optSel ?? 0;
          if (this.mode === 'title') this.view.wipe?.(t);
          this.sound.play('menu');
          return;
        }
        if (this.mode === 'flipbook') {
          if (this.flipFrom === 'paused') {
            this.mode = 'paused';
            this.sel = 0;
            this.view.wipe?.(t);
            return;
          }
          this.mode = 'over';
          this.overAt = t - 2;
          this.sel = 1;
          this.view.wipe?.(t);
          return;
        }
        if (this.mode === 'shop' && this.from === 'over') {
          this.mode = 'over';
          this.sel = 1;
        } else if (this.mode === 'sides') {
          return this.back();
        } else if (this.mode === 'puzzles' || this.mode === 'shelf') {
          const from = this.mode;
          this.mode = 'title';
          this.sel = Math.max(0, this.menu().items.findIndex((i) => i.id === from));
        } else {
          this.mode = 'title';
          this.sel = this.defaultTitleSel();
        }
        this.view.wipe?.(t);
        this.sound.play('menu');
        return;
      case 'sound':
        return this.toggleMute();
      case 'resume':
        this.mode = 'play';
        this.waiting = true;
        return;
      case 'restart':
        return this.clap(this.lastStart);
      case 'again':
        sv.take += 1;
        this.persist();
        this.codeBox = null;
        return this.clap(this.lastStart);
      case 'quit':
        this.mode = 'title';
        this.codeBox = null;
        this.lastStart = { mode: 'campaign', startReel: 1 };
        this.sel = this.defaultTitleSel();
        this.view.wipe?.(t);
        return;
    }
  }

  toggleMusic() {
    this.save.music = !this.save.music;
    this.sound.setMusic?.(this.save.music);
    this.persist();
    this.onMute?.(this.muted);
  }

  toggleMute() {
    this.muted = !this.muted;
    this.sound.setMuted(this.muted);
    this.store.set('muted', this.muted);
    this.onMute?.(this.muted);
  }

  // the clapperboard snaps, then the take starts
  clap(start) {
    this.lastStart = start;
    this.clapT = this.clock();
    this.sound.play('clap');
    this.mode = 'clapping';
    this.clapUntil = this.clapT + 0.38;
  }

  startTake() {
    const { mode, startReel, daily, bench, ghost } = this.lastStart;
    const seed = this.lastStart.seed ?? (daily ? dailySeed(daily) : this.seed ?? undefined);
    const plain = daily || this.lastStart.plain || mode === 'rehearsal' || mode === 'custom' || mode === 'puzzle';
    this.run = newRun(seed, { mode, startReel, upg: plain ? {} : this.save.upg, daily: !!daily, bench, slow: this.save.slow, diff: this.save.diff, body: plain ? 'terracotta' : this.save.skin, weekly: !!this.lastStart.weekly, puzzle: this.lastStart.puzzle });
    this.snap = null;
    this.ghost = ghost || null;
    this.raced = null;
    this.letter = null;
    this.pendingLetter = null;
    this.bonusSeenThisTake = false;
    this.codeBox = null;
    this.puzzleStar = null;
    // write this take down as a ghost (not the rehearsal)
    const kind = mode === 'custom' ? 'x' : daily || this.lastStart.plain ? 'd' : mode === 'campaign' ? 'c' : null;
    this.rec = kind ? newGhost(this.run, kind, bench) : null;
    this.goalCoins = 0;
    this.flip?.reset();
    // the director's cut: the take as it stood after every shot, so it can be
    // played on from any frame, and the bench as it first came into view
    this.branchDue = false;
    this.autopilot = false;
    this.cuts = [];
    this.backs = [];
    this.backsLeft = BACKS_PER_REEL;
    this.pristine = new Map();
    this.notePristine();
    this.wait = 0;
    this.waiting = true;
    this.newBest = false;
    this.earned = 0;
    this.view.reset(this.clock(), this.run);
    if (this.run.draftsOwed > 0) this.openDraft(0.2);
    else this.mode = 'play';
    // the potter's first letter, the first time a campaign starts at the beginning
    if (mode === 'campaign' && !daily && !this.lastStart.plain && startReel === 1) this.queueLetter('act1');
  }

  // ------------------------------------------------------------ ghosts and letters

  raceGhost(g, who) {
    if (!g) {
      this.sound.play('nope');
      return false;
    }
    const start = ghostStart(g, this.today());
    // a daily ghost from another day races on that day's bench, with no upgrades
    if (start.daily && dailySeed(start.daily) !== g.seed) {
      delete start.daily;
      start.plain = true;
    }
    this.codeBox = null;
    this.clap({ ...start, ghost: { ...g, who } });
    return true;
  }

  // the ghost alongside this frame: its shape, its score and how far it leads
  ghostNow() {
    const g = this.ghost;
    if (!g) return null;
    const n = this.run.step - this.run.start;
    const score = ghostScore(g, n);
    return { who: g.who, form: ghostForm(g, n), score, lead: score - this.run.score, done: n >= g.steps, final: g.final };
  }

  queueLetter(id, then = 'play') {
    if (this.save.letters[id] && id !== 'end') return false;
    this.letter = { id, then, at: this.clock() };
    this.letterFrom = this.mode;
    this.backs = [];
    this.mode = 'letter';
    this.view.wipe?.(this.clock());
    this.sound.play('page');
    return true;
  }

  closeLetter() {
    if (!this.letter) return;
    if (this.clock() - this.letter.at < 0.6) return; // a beat to see it
    this.save.letters[this.letter.id] = true;
    this.persist();
    const then = this.letter.then;
    this.letter = null;
    this.view.wipe?.(this.clock());
    if (then === 'ending') {
      this.mode = 'ending';
      this.endAt = this.clock();
      return;
    }
    if (this.letterFrom === 'draft') return this.nextDraftOrPlay();
    this.mode = 'play';
    this.waiting = true;
    this.wait = 0;
  }

  openDraft(delay) {
    this.backs = []; // a tool card taken can't be wound back
    this.mode = 'draft';
    this.offers = perkOffer(this.run, this.rerollNonce);
    this.sel = 0;
    this.draftAt = this.clock() + delay;
    if (!this.offers.length) this.nextDraftOrPlay();
  }

  openBranch(delay) {
    this.branchDue = false;
    this.backs = [];
    this.mode = 'branch';
    this.sel = 0;
    this.draftAt = this.clock() + delay;
    this.view.wipe?.(this.clock());
  }

  nextDraftOrPlay() {
    if (this.run.draftsOwed > 0 && perkOffer(this.run).length) return this.openDraft(0.15);
    this.run.draftsOwed = 0;
    if (this.branchDue) return this.openBranch(0.15);
    this.mode = 'play';
    this.waiting = true;
    this.wait = 0;
    if (this.pendingLetter) {
      const id = this.pendingLetter;
      this.pendingLetter = null;
      this.queueLetter(id);
    }
  }

  // ------------------------------------------------------------ shots

  takeShot(choice, big = false) {
    const s = this.run;
    const t = this.clock();
    const T = shutterFor(s);
    const quick = choice ? 1 - this.wait / T : 0;
    // with a film can in the bag, keep the frame as it was in case it has to be reshot
    // the take as it stood: for a reshoot, and for BACK (a few frames of it)
    const before = snapshot(s);
    this.snap = s.cans > 0 && ['campaign', 'endless', 'encore', 'marathon'].includes(s.mode) ? before : null;
    (this.backs ||= []).push({ snap: before, air: s.air > 0 || s.inAir });
    if (this.backs.length > 8) this.backs.shift();
    const ev = shoot(s, choice, quick, big);
    // the rehearsal sending Slip back to try a stretch again: nothing to wind back
    if (s.pos !== before.pos + 1) this.backs = [];
    // a new reel: the film can't be wound back into the last one, and BACK refills
    if (ev.some((e) => e.k === 'reel')) {
      this.backs = [];
      this.backsLeft = BACKS_PER_REEL;
    }
    recordShot(this.rec, s);
    this.noteCut();
    this.view.onShot(s, ev, t);
    this.sound.shot(ev, s);
    this.feel(ev);
    this.wait = 0;
    this.ticked = 0;
    let unlocks = false;
    for (const e of ev) {
      if (e.k === 'bank') {
        this.save.kiln += 1;
        unlocks = true;
      }
      if (e.k === 'escape' && e.clean) {
        this.save.cleanEscape = true;
        unlocks = true;
      }
      if (e.k === 'reel' && s.mode === 'campaign' && !s.daily && !this.lastStart.plain && letterFor(e.reel)) this.pendingLetter = letterFor(e.reel);
      // Ivo slates the scene before each finale, the first time you reach it
      if (e.k === 'reel' && s.mode === 'campaign' && !s.daily && !this.lastStart.plain && finaleKind(e.reel) && !this.pendingLetter && !this.save.letters['boss_' + finaleKind(e.reel)]) this.pendingLetter = 'boss_' + finaleKind(e.reel);
      if (e.k === 'keepsake' && !s.daily && !this.lastStart.plain && !s.cut) {
        const kp = keepsakeFor(e.reel);
        if (kp && !this.save.keeps[e.reel]) {
          this.save.keeps[e.reel] = true;
          this.keepSel = e.reel;
          const n = Object.keys(this.save.keeps).length;
          this.toast(`Keepsake: ${kp.name.toLowerCase()}`, n === KEEPSAKES.length ? 'all fifteen: the whole story is in the notebook' : `${n} of ${KEEPSAKES.length}  ·  read it in the notebook`);
          this.persist();
        }
      }
      if (e.k === 'mark' && !this.save.kindSeen[e.mark]) {
        this.save.kindSeen[e.mark] = true;
        this.toast(...KIND_TIPS[e.mark]);
        this.persist();
      }
      if (e.k === 'friend' && !s.cut) this.toast(`${FRIEND_NAMES[e.who][0].toUpperCase()}${FRIEND_NAMES[e.who].slice(1)} is won over`, FRIEND_HELP[e.who]);
      if (e.k === 'reel' && s.mode === 'campaign') {
        const act = actOf(e.reel);
        if (act > this.save.act) {
          this.save.act = act;
          this.toast(`${ACTS[act - 1].name} unlocked`, 'you can start a take from here now');
          unlocks = true;
        }
      }
    }
    // the first leap on a save: how to let go of it or take it back
    if (s.alive && s.inAir && (s.rope === null || s.rope === undefined) && !this.save.kindSeen.leap && s.mode !== 'rehearsal') {
      this.save.kindSeen.leap = true;
      this.toast(...KIND_TIPS.leap);
      this.persist();
    }
    // the first time a kinder way past a boss comes into view: one short hint
    if (s.alive && !this.save.kindSeen.road && [...Array(7).keys()].some((k) => s.cols[s.pos + k + 1]?.hStart)) {
      this.save.kindSeen.road = true;
      this.toast(...KIND_TIPS.road);
      this.persist();
    }
    if (s.kindWays && s.alive) {
      for (let k = 1; k <= 5; k++) {
        const c = s.cols[s.pos + k];
        if (c?.kind && !c.took && !this.save.kindSeen[c.kind]) {
          this.save.kindSeen[c.kind] = true;
          this.toast(...KIND_TIPS[c.kind]);
          this.persist();
          break;
        }
      }
    }
    if (unlocks) this.checkUnlocks();
    if (ev.length > 1) this.checkGoals();
    if (!s.alive && s.cause !== 'wrapped' && this.snap) {
      // the frame that ends the take: reshoot it with a film can, or let it stand
      this.mode = 'brink';
      this.brinkAt = t;
      return;
    }
    if (!s.alive) return this.finish();
    // a new reel: after the tool draft, the choice of bench (steady or wild)
    if (ev.some((e) => e.k === 'reel') && s.alive && canBranch(s)) this.branchDue = true;
    if (ev.some((e) => e.k === 'reel') && s.draftsOwed > 0) this.openDraft(0.9);
    else if (this.branchDue) this.openBranch(0.9);
    else if (this.pendingLetter) {
      const id = this.pendingLetter;
      this.pendingLetter = null;
      this.queueLetter(id);
    }
  }

  // what a shot feels like in the hand
  feel(ev) {
    const HURT = new Set(['cut', 'fall', 'squash', 'crack', 'flung', 'burn', 'trimmed', 'bite', 'blast', 'booed', 'bonk', 'sunk', 'moulded', 'smashed']);
    if (ev.some((e) => e.k === 'bank' && e.perfect)) this.haptic('perfect');
    else if (ev.some((e) => e.k === 'bank')) this.haptic('pot');
    else if (ev.some((e) => e.k === 'bite')) this.haptic('bite');
    else if (ev.some((e) => HURT.has(e.k) && !e.saved)) this.haptic('hit');
    else if (ev.some((e) => e.k === 'over')) this.haptic('over');
  }

  // Spend a film can: the take goes back to just before the fatal frame.
  // the bench a little way ahead, kept as it was before anything touched it
  notePristine() {
    const s = this.run;
    if (!s || !this.pristine) return;
    for (let c = s.pos; c <= s.pos + 8; c++) if (!this.pristine.has(c) && s.cols[c]) this.pristine.set(c, { ...s.cols[c] });
  }

  noteCut() {
    if (!this.cuts) return;
    this.notePristine();
    this.cuts.push(snapshot(this.run));
  }

  // Behind the scenes: a bot that plays the take live, using the same hint the
  // player sees, plus a little sense about heat. Its takes are practice.
  toggleAutopilot() {
    if (!this.save.studio || !this.run || this.run.mode === 'rehearsal') return;
    this.autopilot = !this.autopilot;
    if (this.autopilot) {
      this.run.cut = true;
      this.rec = null;
    }
    this.toast(this.autopilot ? 'Autopilot on' : 'Autopilot off', this.autopilot ? 'the bot is playing: practice, no records' : 'your hands again');
  }

  botPick() {
    const s = this.run;
    const a = advise(s);
    const next = s.cols[s.pos + 1] || {};
    // the kinder ways past the bosses: the bot takes them when that shape is safe
    if (next.kind && !next.took && s.kindWays) {
      const used = s.caster?.originals || [];
      const want = next.kind === 'blank' ? ['flat', 'coil', 'ball', 'spring'].find((f) => !used.includes(f) && (!a?.need || a.safe.includes(f))) : { oil: 'ball', maud: 'flat', bow: 'flat', shim: 'coil' }[next.kind];
      if (want && (!a?.need || a.safe.includes(want))) return want;
    }
    // a fork: the bot takes the high road when it's cool and has clay to spare
    if (!s.lane && next.hStart && !s.inAir && s.heat < 55 && s.mass >= 3 && (!a?.need || a.safe.includes('spring'))) return 'spring';
    if (a && a.need) {
      // keep the shape you're in if it works (no needless reshaping), else the hint's
      if (a.safe.includes(s.form) && s.form !== 'spring') return s.form;
      if (s.heat > 66 && a.safe.includes('flat')) return 'flat';
      return a.safe[0];
    }
    // nothing in the way: fire a pot when hot, drink when hot, otherwise roll
    if (next.tile === 'board' && (s.heat > 45 || s.kiln?.carry)) return 'flat';
    if (s.heat > 70 && next.item === 'drop') return 'flat';
    return s.form === 'coil' ? 'ball' : s.form === 'spring' ? 'ball' : s.form || 'ball';
  }

  // ------------------------------------------------------------ side quests

  // a side quest: its own little game with its own best score, and nothing else
  startSide(kind) {
    const t = this.clock();
    this.side = newSide(kind, ((this.seed ?? Math.floor(t * 1000)) * 2654435761 + Math.floor(t * 997)) >>> 0, t);
    this.mode = 'side';
    this.sel = 0;
    this.view.wipe?.(t);
    this.sound.play('clap');
  }

  sidePress(form) {
    const st = this.side;
    if (st.kind === 'find') {
      if (form === 'coil') return this.choose('sides');
      if (form === 'ball') this.sideEvents(sideInput(st, 'hint', this.clock()));
      return;
    }
    const act = st.kind === 'glaze' ? form : form === 'coil' || form === 'ball' ? 'left' : 'right';
    this.sideEvents(sideInput(st, act, this.clock()));
  }

  // a tap on the picture, where it landed (for the hidden things)
  sideTapAt(x, y) {
    const st = this.side;
    if (this.mode !== 'side' || !st || st.done || st.kind !== 'find') return false;
    this.sideEvents(sideInput(st, { x, y }, this.clock()));
    return true;
  }

  // a lane or a glaze pot tapped on the picture
  sideTap(id) {
    const st = this.side;
    if (!st || st.done) return;
    const t = this.clock();
    if (id.startsWith('lane')) this.sideEvents(sideInput(st, Number(id.slice(4)), t));
    else if (id.startsWith('dip_')) this.sideEvents(sideInput(st, id.slice(4), t));
    else if (id === 'side_in' || id === 'side_out') this.sideEvents(sideInput(st, id === 'side_in' ? 'left' : 'right', t));
  }

  sideEvents(ev) {
    const st = this.side;
    const SOUND = { found: 'point', miss: 'nope', hint: 'glaze', notYet: 'tick', nudge: 'squish', roll: 'squish', paw: 'tick', swat: 'swish', catch: 'point', smash: 'thud', tangle: 'nope', bounce: 'boing', dip: 'drip', recipe: 'coin', wrong: 'nope', yourTurn: 'page', spin: 'reel', thrown: 'glaze', row: null };
    for (const e of ev) {
      if (SOUND[e.k]) this.sound.play(SOUND[e.k]);
      if (e.k === 'catch') this.haptic('pot');
      if (e.k === 'smash' || e.k === 'wrong' || e.k === 'tangle') this.haptic('hit');
      if (e.k === 'over') {
        const best = this.save.sides[st.kind] || 0;
        this.sideBest = st.score > best;
        if (st.score > best) {
          this.save.sides[st.kind] = st.score;
          this.persist();
        }
        this.sel = 0;
      }
    }
    this.view.onSide?.(st, ev, this.clock());
  }

  // the letter on show; the last one follows how your masterpiece came out
  letterNow() {
    const lt = { ...LETTERS.find((l) => l.id === this.letter.id), at: this.letter.at };
    if (lt.id === 'end' && this.run?.piece?.bands.length) lt.lines = endLetter(pieceLook(this.run.piece), this.run.friends || []);
    return lt;
  }

  // a puzzle is open once the one before it is solved
  puzzleOpen(k) {
    return k === 0 || !!this.save.puzzles[PUZZLES[k - 1]?.id];
  }

  // Step a puzzle back by one frame: as it stood after the shot before last.
  // Unlike the director's cut this is part of solving it, so the star still counts.
  undoPuzzle() {
    const s = this.run;
    if (s.mode !== 'puzzle' || !this.cuts?.length) return false;
    const was = s.cols.length;
    this.cuts.pop();
    if (this.cuts.length) restore(s, this.cuts[this.cuts.length - 1]);
    else {
      this.startTake();
      return true;
    }
    for (let c = s.pos; c < was; c++) if (this.pristine.has(c) && c >= s.pos + 8) s.cols[c] = { ...this.pristine.get(c) };
    this.flip?.trimTo?.(this.cuts.length - 1);
    this.puzzleStar = null;
    this.mode = 'play';
    this.waiting = true;
    this.wait = 0;
    this.view.reset(this.clock(), s);
    this.sound.play('reel');
    return true;
  }

  // can the take be played on from the flipbook frame on show?
  canPlayOn() {
    const f = this.flip?.frames?.[this.flipIdx];
    const s = this.run;
    return !!(f && Number.isInteger(f.cut) && this.cuts?.[f.cut] && s && !['wrapped', 'cleared', 'rehearsed'].includes(s.cause) && s.mode !== 'rehearsal');
  }

  // jump the flipbook to a frame (from the scrub bar)
  seekFlip(i) {
    const n = this.flip?.count || 0;
    if (!n) return;
    this.flipPlay = false;
    this.flipIdx = Math.max(0, Math.min(n - 1, i));
  }

  // Director's cut: wind the take back to how it stood after shot `idx` and
  // play on from there. A cut take is practice: it sets no records and pays
  // no coins, so rewinding can't be used to farm them.
  playOn(idx) {
    const cut = this.cuts?.[idx];
    if (!cut) return false;
    const s = this.run;
    const was = s.cols.length;
    restore(s, cut);
    this.backs = [];
    for (let c = cut.pos + 8; c < was; c++) if (this.pristine.has(c)) s.cols[c] = { ...this.pristine.get(c) };
    s.cut = true;
    this.cuts.length = idx + 1;
    this.flip?.trimTo?.(idx);
    this.rec = null;
    this.ghost = null;
    this.snap = null;
    this.flipPlay = false;
    this.mode = 'play';
    this.waiting = true;
    this.wait = 0;
    this.ticked = 0;
    this.view.reset(this.clock(), s);
    this.view.wipe?.(this.clock());
    this.toast("Director's cut", 'playing on from this frame: practice, no records');
    if (s.draftsOwed > 0) this.openDraft(0.4);
    return true;
  }

  reshoot() {
    if (this.mode !== 'brink' || !this.snap) return;
    const s = this.run;
    restore(s, this.snap);
    this.backs?.pop();
    this.cuts?.pop();
    s.cans--;
    s.reshoots++;
    this.snap = null;
    unrecordShot(this.rec, s);
    this.mode = 'play';
    this.waiting = true;
    this.wait = 0;
    this.ticked = 0;
    this.view.onReshoot?.(s, this.clock());
    this.sound.play('reel');
    this.checkGoals();
  }

  // BACK: wind the film back one frame. Slip goes back to where it was a shot
  // ago, and the bench with it; in the middle of a leap it goes back to before
  // the take-off. Three a reel, 25 points each; free in the puzzles and the rehearsal.
  stepBack() {
    const s = this.run;
    if (this.mode !== 'play' || !s?.alive || this.autopilot) return false;
    const free = s.mode === 'puzzle' || s.mode === 'rehearsal';
    this.backsLeft ??= BACKS_PER_REEL;
    if (!this.backs?.length || (!free && this.backsLeft <= 0)) {
      this.sound.play('nope');
      this.view.onBack?.(s, this.clock(), !free && this.backsLeft <= 0 ? 'none' : 'start');
      return false;
    }
    let b = this.backs.pop();
    let n = 1;
    while (b.air && this.backs.length) {
      b = this.backs.pop();
      n++;
    }
    this.held = null;
    restore(s, b.snap);
    for (let k = 0; k < n; k++) {
      this.cuts?.pop();
      unrecordShot(this.rec, s);
    }
    this.flip?.trimTo?.((this.cuts?.length || 0) - 1);
    if (!free) {
      this.backsLeft--;
      s.score = Math.max(0, s.score - BACK_COST);
    }
    s.backs = (s.backs || 0) + 1;
    this.snap = null;
    this.waiting = true;
    this.wait = 0;
    this.ticked = 0;
    this.view.onBack?.(s, this.clock(), free ? 'free' : this.backsLeft);
    this.sound.play('reel');
    return true;
  }

  // Let the fatal frame stand.
  cut() {
    if (this.mode !== 'brink') return;
    this.snap = null;
    this.sound.play('nope');
    this.finish();
  }

  finish() {
    const s = this.run;
    const sv = this.save;
    this.mode = 'over';
    this.overAt = this.clock();
    this.sel = 0;
    if (s.cause === 'rehearsed') sv.rehearsed = true;
    if (s.cut) {
      // a director's cut is practice: no coins, records, ghosts or unlocks
      this.earned = 0;
      this.newBest = false;
      this.persist();
      return;
    }
    if (s.mode === 'puzzle') {
      // a puzzle pays no wages: it keeps a star, gold for solving it in par
      this.earned = 0;
      this.newBest = false;
      if (s.won) {
        const used = s.par + 1 - s.budget;
        const star = used <= s.par ? 'gold' : 'silver';
        const was = sv.puzzles[s.puzzle];
        if (was !== 'gold') sv.puzzles[s.puzzle] = star;
        this.puzzleStar = { star, used, par: s.par, first: !was, better: was === 'silver' && star === 'gold' };
        this.sel = 0;
      } else this.puzzleStar = null;
      this.checkGoals(true);
      this.persist();
      return;
    }
    this.earned = wagesFor(s, sv.upg);
    // your masterpiece: fired and put on the shelf when the campaign wraps,
    // or kept as it stands, unfired, when the take ends early
    if (s.piece?.bands.length && s.mode === 'campaign' && !s.daily && !this.lastStart.plain) {
      const rec = pieceRecord(s.piece, s.won);
      if (s.won) {
        sv.shelf = [rec, ...(sv.shelf || [])].slice(0, 4);
        sv.lastPiece = null;
        this.toast('Your masterpiece is fired', `${PIECE_NAMES[rec.ending]}: it's on the shelf on the title`);
      } else sv.lastPiece = rec;
    }
    // the campaign gets its closing scene before the wrap slate
    if (s.won && s.mode === 'campaign') {
      this.mode = 'ending';
      this.endAt = this.clock();
    }
    sv.coins += this.earned;
    const key = { endless: 'bestEndless', encore: 'bestEncore', marathon: 'bestKiln', campaign: 'best' }[s.mode];
    if (key && !s.daily && s.score > sv[key]) {
      sv[key] = s.score;
      this.newBest = true;
    }
    if (s.daily && s.score > sv.best) {
      sv.best = s.score;
      this.newBest = true;
    }
    // the weekly bench keeps its own best for the week
    if (s.weekly) {
      const wk = this.lastStart.weekly;
      if (sv.weekly.week !== wk) sv.weekly = { week: wk, best: 0, cleared: false };
      if (s.score > sv.weekly.best) this.newBest = true;
      sv.weekly.best = Math.max(sv.weekly.best, s.score);
      if (s.won) sv.weekly.cleared = true;
    }
    if (s.won && s.mode === 'encore' && !sv.encoreWon) {
      sv.encoreWon = true;
      this.toast('Encore wrapped!', 'all five acts, remixed and harder');
    }
    if (s.won && s.mode === 'campaign' && !sv.bonus) {
      sv.bonus = true;
      this.toast('Bonus scene unlocked', 'watch it again in the notebook');
    }
    if (s.won && s.mode === 'campaign' && !sv.won) {
      sv.won = true;
      this.toast('Overtime and the encore are open', 'find them under More takes on the title');
    }
    if (s.daily) {
      const d = this.lastStart.daily;
      if (sv.daily.date !== d) sv.daily = { date: d, best: 0 };
      sv.daily.best = Math.max(sv.daily.best, s.score);
    }
    // the ghosts: keep the best ones, and settle any race
    if (this.rec && this.rec.steps >= 8) {
      const code = ghostCode(this.rec);
      if (this.rec.kind === 'c' && !this.lastStart.plain) {
        const old = parseGhost(sv.ghosts.best);
        if (!old || s.score > old.final) sv.ghosts.best = code;
      }
      if (s.daily) {
        const d = this.lastStart.daily;
        const old = sv.ghosts.daily.date === d ? parseGhost(sv.ghosts.daily.code) : null;
        if (!old || s.score > old.final) sv.ghosts.daily = { date: d, code };
      }
    }
    if (this.ghost) {
      const lead = s.score - this.ghost.final;
      this.raced = { lead, who: this.ghost.who };
      this.toast(lead > 0 ? `You beat ${this.ghost.who} by ${lead}` : lead === 0 ? `A dead heat with ${this.ghost.who}` : `${this.ghost.who} wins by ${-lead}`, `ghost ${this.ghost.final}  ·  you ${s.score}`);
    }
    this.checkGoals(true);
    this.checkUnlocks();
    this.persist();
    // the potter's last letter comes before the closing scene
    if (this.mode === 'ending') this.queueLetter('end', 'ending');
  }

  endIntro() {
    this.idleAt = this.clock();
    this.mode = 'title';
    this.sel = this.defaultTitleSel();
    this.view.wipe?.(this.clock());
  }

  toOver() {
    // the first time all five acts are wrapped, the bonus scene plays after the credits
    if (this.mode === 'ending' && this.run.won && this.run.mode === 'campaign' && !this.bonusSeenThisTake && !this.save.bonusSeen) {
      this.bonusSeenThisTake = true;
      this.save.bonusSeen = true;
      this.persist();
      return this.startBonus('over');
    }
    this.mode = 'over';
    this.overAt = this.clock();
    this.view.wipe?.(this.overAt);
  }

  // ------------------------------------------------------------ the bonus scene

  startBonus(then) {
    this.bonusThen = then;
    this.bonusAt = this.clock();
    this.mode = 'bonus';
    this.view.wipe?.(this.bonusAt);
  }

  endBonus() {
    if (this.bonusThen === 'notebook') {
      this.mode = 'notebook';
      this.page = 2;
      this.view.wipe?.(this.clock());
      return;
    }
    this.mode = 'over';
    this.overAt = this.clock();
    this.view.wipe?.(this.overAt);
  }

  // ------------------------------------------------------------ the bench editor

  openEditor() {
    const cols = parseBench(this.save.bench) || parseBench(STARTER_BENCH);
    this.edit = { cols, cur: Math.min(2, cols.length - 1) };
    this.mode = 'editor';
    this.codeBox = null;
    this.sel = -1;
    this.syncEditor();
    this.view.wipe?.(this.clock());
  }

  // the bench is shown with the real art: a preview run, parked so the
  // selected frame sits two squares ahead of Slip
  syncEditor() {
    const e = this.edit;
    this.save.bench = benchCode(e.cols);
    this.persist();
    const run = newRun(1, { mode: 'custom', bench: e.cols });
    run.step = run.pos = run.start + RUNWAY + e.cur - 2;
    this.run = run;
    this.view.reset(this.clock(), run, true);
  }

  editorItems() {
    const e = this.edit;
    const c = e.cols[e.cur];
    const items = EDIT_TILES.map((t) => ({ id: 'tile_' + t, label: TILE_NAMES[t], on: c.tile === t, group: 'tile' }));
    EDIT_ITEMS.forEach((it) =>
      items.push({ id: 'item_' + (it || 'none'), label: it ? ITEM_NAMES[it] : 'Nothing', on: (c.item || null) === it, locked: !itemFits(c.tile, it), group: 'item' }),
    );
    items.push({ id: 'phase', label: CYCLES[c.tile] ? `Pose ${(c.phase0 || 0) + 1} of ${CYCLES[c.tile]}` : 'No pose', locked: !CYCLES[c.tile], group: 'tool' });
    items.push({ id: 'ins', label: 'Add frame', locked: e.cols.length >= BENCH_MAX, group: 'tool' });
    items.push({ id: 'del', label: 'Cut frame', locked: e.cols.length <= 1, group: 'tool' });
    items.push({ id: 'play', label: 'Play it', group: 'act' });
    items.push({ id: 'share', label: 'Share code', group: 'act' });
    items.push({ id: 'load', label: 'Load code', group: 'act' });
    items.push({ id: 'clear', label: 'Clear', group: 'act' });
    items.push({ id: 'back', label: 'Done', group: 'act' });
    return items;
  }

  // returns true when it handled the pick
  editorChoose(id) {
    const e = this.edit;
    const c = e.cols[e.cur];
    const ok = () => {
      this.syncEditor();
      this.sound.play('squish');
      return true;
    };
    if (id.startsWith('col_')) {
      const k = Number(id.slice(4));
      if (k >= 0 && k < e.cols.length) e.cur = k;
      this.syncEditor();
      this.sound.play('menu');
      return true;
    }
    if (id.startsWith('tile_') || id === 'cycle') {
      const t = id === 'cycle' ? EDIT_TILES[(EDIT_TILES.indexOf(c.tile) + 1) % EDIT_TILES.length] : id.slice(5);
      e.cols[e.cur] = { tile: t, phase0: 0, item: itemFits(t, c.item) ? c.item : null };
      return ok();
    }
    if (id.startsWith('item_')) {
      const it = id === 'item_none' ? null : id.slice(5);
      if (!itemFits(c.tile, it)) {
        this.sound.play('nope');
        return true;
      }
      c.item = it;
      return ok();
    }
    switch (id) {
      case 'phase':
        if (!CYCLES[c.tile]) return true;
        c.phase0 = ((c.phase0 || 0) + 1) % CYCLES[c.tile];
        return ok();
      case 'ins':
        if (e.cols.length >= BENCH_MAX) return true;
        e.cols.splice(e.cur + 1, 0, { tile: T.FLOOR, phase0: 0, item: null });
        e.cur++;
        return ok();
      case 'del':
        if (e.cols.length <= 1) return true;
        e.cols.splice(e.cur, 1);
        e.cur = Math.min(e.cur, e.cols.length - 1);
        return ok();
      case 'clear':
        e.cols = Array.from({ length: 12 }, () => ({ tile: T.FLOOR, phase0: 0, item: null }));
        e.cur = 0;
        return ok();
      case 'play':
        this.clap({ mode: 'custom', startReel: 1, bench: e.cols.map((x) => ({ ...x })) });
        return true;
      case 'share':
        this.codeBox = { mode: 'share', code: benchCode(e.cols) };
        return true;
      case 'load':
        this.codeBox = { mode: 'load', code: '' };
        return true;
      case 'back':
        return false; // the usual back to the title
    }
    return false;
  }

  // a code typed or pasted into the load box
  loadCode(code) {
    if (this.codeBox?.what === 'ghost') {
      const g = parseGhost(code);
      if (!g) {
        this.sound.play('nope');
        return false;
      }
      return this.raceGhost(g, 'your friend');
    }
    const cols = parseBench(code);
    if (!cols) {
      this.sound.play('nope');
      return false;
    }
    this.edit = { cols, cur: 0 };
    this.codeBox = null;
    this.syncEditor();
    this.toast('Bench loaded', `${cols.length} frames`);
    this.sound.play('page');
    return true;
  }

  closeCode() {
    this.codeBox = null;
  }

  // ------------------------------------------------------------ clock

  tick(dt) {
    const t = this.clock();
    if (this.mode === 'clapping' && t >= this.clapUntil) this.startTake();
    if (this.mode === 'leader') this.tickLeader(t);
    // the title left alone plays the opening film again
    else if (this.mode === 'title' && this.save.leader && !this.calm && !this.codeBox && t - this.idleAt > ATTRACT_SECS) this.startLeader(true);
    let frac = 0;
    if (this.mode === 'ending' && t - this.endAt > 18) this.toOver();
    if (this.mode === 'bonus' && t - this.bonusAt > BONUS_SECS) this.endBonus();
    if (this.mode === 'brink' && t - this.brinkAt > BRINK_SECS) this.cut();
    if (this.mode === 'intro') {
      // the sounds of the pinch, timed to the pictures
      const cues = [
        [0.9, 'squish'],
        [1.5, 'squish'],
        [2.1, 'squelch'],
        [2.9, 'boing'],
        [3.6, 'point'],
        [4.4, 'clap'],
      ];
      while (this.introCue < cues.length && t - this.introAt >= cues[this.introCue][0]) this.sound.play(cues[this.introCue++][1]);
      if (t - this.introAt > 6.4) this.endIntro();
    }
    if (this.mode === 'flipbook' && this.flipPlay && this.flip?.count) {
      this.flipT += dt;
      while (this.flipT >= 1 / 12) {
        this.flipT -= 1 / 12;
        this.flipIdx = (this.flipIdx + 1) % this.flip.count;
      }
    }
    // a press held long enough is a hold: the big move
    if (this.held && (this.mode !== 'play' || !this.save.hold)) this.held = null;
    if (this.held && t - this.held.t0 >= HOLD_SECS) this.releaseHeld(true);
    if (this.buffered && this.mode === 'play') {
      const b = this.buffered;
      this.buffered = null;
      if (t - b.t < 0.45) this.press(b.form);
    } else if (this.buffered && this.mode !== 'clapping') this.buffered = null;
    // behind the scenes: the autopilot plays the take, a beat into each shutter
    if (this.autopilot && this.mode === 'play' && this.run.alive) {
      const T = shutterFor(this.run);
      if (this.waiting || this.wait >= T * 0.42) {
        this.waiting = false;
        this.press(this.botPick());
      }
    }
    // the rehearsal waits for you, except on its timed lap at the end
    const clocked = this.run.mode === 'puzzle' ? false : this.run.mode !== 'rehearsal' || !!this.run.cols[this.run.pos + 1]?.clock;
    if (this.mode === 'play' && !this.waiting && clocked && !this.held) {
      const T = shutterFor(this.run);
      this.wait += dt;
      frac = this.wait / T;
      // the camera ticks as the shutter is about to fire on its own
      const marks = [0.55, 0.75, 0.9];
      while (this.ticked < marks.length && frac >= marks[this.ticked]) {
        this.sound.play('tick');
        this.ticked++;
      }
      if (this.wait >= T) this.takeShot(null);
    }
    if (this.mode === 'side' && this.side && !this.side.done) this.sideEvents(sideTick(this.side, t));
    this.frac = frac;
    this.toasts = this.toasts.filter((x) => t - x.t0 < 3.2);
  }

  // the chalk hint: which shapes get Slip through what's next. Worked out once per
  // frame of film (not per screen refresh), on a throwaway copy of the take.
  advice() {
    const s = this.run;
    // a puzzle is for working out yourself: no hints
    const on = s.mode !== 'puzzle' && (s.mode === 'rehearsal' || s.diff === 'beginner' || this.save.hints);
    if (!on || !s.alive || !['play', 'paused', 'brink'].includes(this.mode) || this.mode === 'brink') return null;
    const key = `${s.seed}|${s.step}|${s.pos}|${s.form}|${s.heat}|${s.mass}|${s.air}`;
    if (this.adviceKey !== key) {
      this.adviceKey = key;
      this.adviceNow = advise(s);
    }
    return this.adviceNow;
  }

  // everything the renderer needs to draw the frame
  ui(touch) {
    const s = this.run;
    const mode = this.mode === 'clapping' ? 'title' : this.mode;
    return {
      mode,
      shutter: this.frac || 0,
      waiting: this.waiting,
      // a press waiting to be read as a tap or a hold, and how far to a hold it is
      backsLeft: this.run && (this.run.mode === 'puzzle' || this.run.mode === 'rehearsal') ? null : this.backsLeft ?? BACKS_PER_REEL,
      held: this.held ? { form: this.held.form, p: Math.min(1, (this.clock() - this.held.t0) / HOLD_SECS) } : null,
      best: this.save.best,
      take: this.save.take,
      kiln: this.save.kiln,
      coins: this.save.coins,
      earned: this.earned,
      newBest: this.newBest,
      clapT: this.clapT,
      skin: this.save.skin,
      finish: this.save.finish,
      menu: this.menu(),
      sel: this.sel,
      page: this.page,
      help: HELP,
      edit: this.mode === 'editor' ? this.edit : null,
      introAt: this.introAt,
      leader: this.leader ? { at: this.leader.at, scene: this.leader.scene, caption: SCENES[this.leader.scene]?.caption, attract: this.leader.attract } : null,
      flip: this.mode === 'flipbook' ? { frames: this.flip?.frames || [], idx: this.flipIdx, playing: this.flipPlay, cut: true } : null,
      theme: themeFor(this.mode === 'clapping' ? 'title' : this.mode === 'options' && this.optFrom === 'paused' ? 'paused' : this.mode, s),
      ghost: this.ghostNow(),
      raced: this.raced,
      letter: this.letter ? this.letterNow() : null,
      piece: s.piece?.bands.length && ['branch', 'draft', 'ending'].includes(this.mode) ? pieceRecord(s.piece, this.mode === 'ending') : null,
      shelf: this.save.shelf,
      side: this.mode === 'side' ? this.side : null,
      sideBest: this.mode === 'side' ? { best: this.save.sides[this.side?.kind] || 0, fresh: !!this.sideBest } : null,
      lastPiece: this.save.lastPiece,
      // M.'s letters on the notebook's letters page; Ivo's notes play in the take
      letters: LETTERS.filter((l) => this.save.letters[l.id] && !l.from),
      keeps: KEEPSAKES.map((k) => ({ ...k, found: !!this.save.keeps[k.reel] })),
      keepSel: this.keepSel ?? null,
      keepsAll: KEEPSAKES.every((k) => this.save.keeps[k.reel]),
      optFrom: this.optFrom,
      palette: this.save.palette,
      calm: this.calm,
      film: this.save.film,
      advice: this.advice(),
      clocked: s.mode === 'puzzle' ? false : s.mode !== 'rehearsal' || !!s.cols[s.pos + 1]?.clock,
      puzzle: s.mode === 'puzzle' ? { ...puzzleInfo(s.puzzle), n: PUZZLES.findIndex((p) => p.id === s.puzzle) + 1, star: this.puzzleStar, best: this.save.puzzles[s.puzzle] || null } : null,
      studio: this.save.studio,
      autopilot: !!this.autopilot,
      seed: s.seed,
      endAt: this.endAt,
      bonusAt: this.bonusAt,
      bonus: this.save.bonus,
      goals: GOALS.map((g) => ({ text: g.text, coins: g.coins, done: !!this.save.goals[g.id] })),
      goalCoins: this.goalCoins || 0,
      toasts: this.toasts,
      draftAt: this.draftAt,
      brinkAt: this.brinkAt,
      brinkSecs: BRINK_SECS,
      overAt: this.overAt,
      save: this.save,
      touch,
      hints:
        s.mode === 'rehearsal' || s.mode === 'puzzle'
          ? null
          : s.step - s.start < 24
          ? touch
            ? 'swipe up to leap, down to flatten, left to coil, tap to roll'
            : '→ ball   ↓ flat   ↑ / space spring   ← coil   ·   M mute   P pause'
          : null,
    };
  }
}
