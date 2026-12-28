// Everything you see. The renderer never changes game state; it reads the run
// and the events from the latest shot, and animates them "on twos" so motion
// steps like hand-moved clay instead of gliding.

import { TAU, clamp, lerp, hash, makeRng } from './rng.js';
import { SIDES, WHEEL_SHAPES, WHEEL_ROWS, WHEEL_POTS, rowScore, potFall, CAT_LANES, CAT_MISSES, glazeLit, FIND_NAMES, FIND_SHELVES, FIND_HINT_SECS } from './side.js';
import {
  T,
  PUZZLES,
  PIECE_NAMES,
  phaseAt,
  SAFE_SHAPES,
  column,
  hasKiln,
  tierOf,
  HEAT_TIERS,
  reelOf,
  reelInfo,
  wheelSpinning,
  trimLow,
  potValue,
  actOf,
  ACTS,
  streakOf,
  streakStep,
  PUG_MAX,
  SHOTS_PER_REEL,
  CAMPAIGN_REELS,
  APPLAUSE_MAX,
  BOW_APPLAUSE,
  conditionInfo,
  blastAt,
  KILN_NEED,
  RUNWAY,
  lateIn,
  dareInfo,
  darePay,
  FAMILIES,
  familyOf,
  setCount,
} from './rules.js';
import {
  makeCanvas,
  patternOf,
  fingerprintTile,
  grainTiles,
  lumpPath,
  clayFill,
  lump,
  contact,
  castShadow,
  firedPot,
  wallLayer,
  themedWall,
  gradeCanvas,
  foreLayer,
  midLayer,
  MID_W,
  WALL_W,
  WINDOWS,
  KILNS,
  FORE_W,
  hex,
  rgb,
  mix,
  shade,
  ramp,
} from './textures.js';

export const W = 960;
export const H = 540;
const STRIP = 24; // film strip bands top and bottom
const CW = 96; // one column = one frame of travel
const PX = 240; // Slip's screen x
const HIGH = 120; // how far the high road's shelf sits above the bench
const FY = 396; // where things sit on the bench
const BENCH_BACK = FY - 22;
const BENCH_FRONT = FY + 8;
const BENCH_BOTTOM = 482;
const SHOT_DUR = 0.18;
const SMOOTH_DUR = 0.22; // a touch longer, so the glide reads as a glide
const CAM_SMOOTH = 0.12;
// the colour grade baked into the back wall and the studio floor behind the bench
const WALL_GRADE = { contrast: 1.5, sat: 1.35, bright: 0.74, warm: 0.06 };
const MID_GRADE = { contrast: 1.35, sat: 1.3, bright: 0.84, warm: 0.04 };
const CREEP = 0.3; // how far it creeps on towards the next column as the shutter runs

const ROUND = "'Arial Rounded MT Bold','Nunito','Varela Round','Trebuchet MS',system-ui,sans-serif";
const CHALK = "'Chalkboard SE','Marker Felt','Comic Neue','Segoe Print','Bradley Hand',cursive";
const MONO = "'Courier New',ui-monospace,Menlo,monospace";

const LIGHTS = [
  // morning: cool window key from the right, warm kiln rim from the left
  { sky: ['#a9d8ee', '#fbeec8'], tint: '#fff6e8', shaft: 0.22, shaftCol: '#fff3cf', key: [0.6, -0.75], rim: '#ff9a5a', lamp: 0, night: 0 },
  { sky: ['#8cc8ec', '#e8f4f6'], tint: '#ffffff', shaft: 0.16, shaftCol: '#ffffff', key: [0.45, -0.85], rim: '#ff9a5a', lamp: 0, night: 0 },
  { sky: ['#f39a58', '#fde3a0'], tint: '#ffe2bd', shaft: 0.3, shaftCol: '#ffc77a', key: [0.8, -0.5], rim: '#ff8040', lamp: 0, night: 0 },
  { sky: ['#4b5c97', '#e3998a'], tint: '#c9c3da', shaft: 0.1, shaftCol: '#c8b6ff', key: [0.7, -0.6], rim: '#ff7a3a', lamp: 0.5, night: 0.4 },
  { sky: ['#0d1430', '#2a3566'], tint: '#5a5478', shaft: 0, shaftCol: '#ffffff', key: [0.05, -1], rim: '#ff6a2a', lamp: 1, night: 1 },
  // midnight: the lamp is all there is
  { sky: ['#05070f', '#141a33'], tint: '#4a4466', shaft: 0, shaftCol: '#ffffff', key: [-0.1, -1], rim: '#ff5a1a', lamp: 1, night: 1 },
  // firing dawn: pink sky, the kiln roaring
  { sky: ['#5a6aa8', '#f6b2a0'], tint: '#e9c6c6', shaft: 0.14, shaftCol: '#ffc2b0', key: [0.65, -0.7], rim: '#ff6a2a', lamp: 0.4, night: 0.3 },
  // kiln-light: everything glows orange
  { sky: ['#7a3a2a', '#f39a58'], tint: '#ffcfa0', shaft: 0.2, shaftCol: '#ff9a50', key: [-0.6, -0.7], rim: '#ff5020', lamp: 0.3, night: 0.15 },
  // last light: long, low sun
  { sky: ['#c25a48', '#ffd890'], tint: '#ffd6a8', shaft: 0.36, shaftCol: '#ffb860', key: [0.9, -0.38], rim: '#ff7030', lamp: 0.2, night: 0.1 },
  // Act IV, the glaze room: a grey morning after the firing, then cool tube light
  { sky: ['#9fb3bd', '#e6ecea'], tint: '#e8f2ee', shaft: 0.12, shaftCol: '#e8fff8', key: [0.5, -0.8], rim: '#8fd0c4', lamp: 0, night: 0 },
  { sky: ['#7fa6b0', '#d9efe8'], tint: '#d8ece6', shaft: 0.08, shaftCol: '#dffff4', key: [0.2, -0.95], rim: '#6fd0bc', lamp: 0.2, night: 0.05 },
  // the slip-caster: flat white plaster light
  { sky: ['#c9d3d6', '#f4f2ec'], tint: '#f2f2ee', shaft: 0.05, shaftCol: '#ffffff', key: [-0.2, -1], rim: '#b0c8d8', lamp: 0.1, night: 0 },
  // Act V, the gallery: an evening hanging the show, doors open, then opening night
  { sky: ['#d9825a', '#f7d39a'], tint: '#ffe6c8', shaft: 0.26, shaftCol: '#ffd08a', key: [0.85, -0.45], rim: '#ffb070', lamp: 0.3, night: 0.05 },
  { sky: ['#2a2f5a', '#a8708a'], tint: '#e2cbbf', shaft: 0.04, shaftCol: '#ffe0b0', key: [0.0, -1], rim: '#ffc080', lamp: 0.8, night: 0.5 },
  { sky: ['#0b0f24', '#1f2448'], tint: '#d8c0a8', shaft: 0, shaftCol: '#ffe0b0', key: [-0.15, -1], rim: '#ffd090', lamp: 1, night: 1 },
];
// which room the bench is in: the studio for the first three acts, then the glaze room, then the gallery
const roomOf = (reel) => {
  const r = ((reel - 1) % 15) + 1;
  return r <= 9 ? 'studio' : r <= 12 ? 'glaze' : 'gallery';
};
// what the encore banner calls each boss
const FORMS_ALL = ['ball', 'flat', 'spring', 'coil'];
// what gets over a gap: a pancake bridges one alone, a coil stretches up to two,
// and a rope's three-wide gap is only crossed on the rope
function gapPass(s, i) {
  let a = i;
  let b = i;
  while (column(s, a - 1).tile === T.GAP) a--;
  while (column(s, b + 1).tile === T.GAP) b++;
  if (column(s, a - 1).tile === T.ROPE) return ['spring'];
  return b - a + 1 === 1 ? ['flat', 'spring', 'coil'] : b - a + 1 <= 2 ? ['spring', 'coil'] : ['spring'];
}
// the tiles that cycle through poses, for behind the scenes
const CYCLE_OF = { press: 1, vent: 1, wheel: 1, trim: 1 };
// the shape buttons' colours and marks, shared with the chalk hints
const FORM_TINT = { ball: '#f09a6a', flat: '#7fb0ef', spring: '#ffc35a', coil: '#79d6c0' };
// how to make each shape: [keys, touch]
const HOW = {
  ball: ['→ or D, or the BALL button', 'tap the picture, or the BALL pebble'],
  flat: ['↓ or S, or the FLAT button', 'swipe down, or the FLAT pebble'],
  spring: ['↑ or Space, or the SPRING button', 'swipe up, or the SPRING pebble'],
  coil: ['← or A, or the COIL button', 'swipe left, or the COIL pebble'],
};
const HAZARD_WORD = {
  gap: 'Gap',
  plate: 'Hot plate',
  wire: 'Cutting wire',
  press: 'Press',
  vent: 'Kiln vent',
  puddle: 'Slip puddle',
  wheel: 'Banding wheel',
  board: 'Ware board',
  beetle: 'Ember beetle',
  trim: 'Trimmer',
  pole: 'Drying post',
  slot: 'Brick slot',
  vat: 'Glaze vat',
  spot: 'Spotlight',
  rope: 'Rope swing',
};
const BOSS_NAMES = { pugmill: 'the pugmill', director: 'the director', kiln: 'the great kiln', caster: 'the slip-caster', gallery: 'the falling gallery' };
// each tool family's colour, for its ring and its line on the draft card
const FAMILY_COL = { wet: '#5fb8d8', tough: '#d08a5a', flair: '#e070c8', trade: '#d9a030' };
const FAMILY_INK = { wet: '#1f6a8a', tough: '#8a4a1c', flair: '#8e2a78', trade: '#7a5408' };
// what each boss does when it gets serious, for its banner
const PHASE2_LINES = {
  pugmill: ['THE PUGMILL SPEEDS UP', 'it grinds faster now, but every trick shoves it back twice as far'],
  director: ['THE DIRECTOR WANTS MORE', 'the cues come thick and fast to the end of the reel'],
  kiln: ['THE KILN ROARS', 'it blasts every fourth frame now: stay low'],
  caster: ['THE CASTER SPEEDS UP', 'a mould every third frame to the end of the reel'],
  gallery: ['THE CROWD SURGES IN', 'the pots fall faster now: keep catching'],
};
// overtime cycles back through the day
const lightFor = (reel) => LIGHTS[(reel - 1) % LIGHTS.length];

function blendLight(a, b, t) {
  if (t >= 1) return b;
  const m = (x, y) => rgb(mix(x, y, t));
  return {
    sky: [m(a.sky[0], b.sky[0]), m(a.sky[1], b.sky[1])].map((c) => '#' + toHex(c)),
    tint: '#' + toHex(m(a.tint, b.tint)),
    shaft: lerp(a.shaft, b.shaft, t),
    shaftCol: b.shaftCol,
    key: [lerp(a.key[0], b.key[0], t), lerp(a.key[1], b.key[1], t)],
    rim: b.rim,
    lamp: lerp(a.lamp, b.lamp, t),
    night: lerp(a.night, b.night, t),
  };
}
function toHex(rgbStr) {
  const m = rgbStr.match(/\d+/g).map(Number);
  return m
    .slice(0, 3)
    .map((v) => v.toString(16).padStart(2, '0'))
    .join('');
}

// Slip's colour from wet to fired, per clay body
const RAMPS = {
  terracotta: [[0, '#c4643e'], [40, '#a66a4a'], [75, '#c8a887'], [100, '#eee3d2']],
  porcelain: [[0, '#d9d3cb'], [40, '#c9bfb3'], [75, '#ece6dc'], [100, '#ffffff']],
  stoneware: [[0, '#857a70'], [40, '#94877a'], [75, '#bdb09d'], [100, '#e6dccb']],
  raku: [[0, '#40342f'], [40, '#4f4038'], [75, '#857463'], [100, '#d9cbb5']],
  celadon: [[0, '#6fa38c'], [40, '#83a189'], [75, '#b9c8ad'], [100, '#eaf0e0']],
};
const CLAY_RAMP = RAMPS.terracotta;

// How Slip's body is stretched for each shape, and the in-between poses a
// change of shape steps through (12 frames a second, with overshoot).
const BASE = { ball: [1, 1], flat: [1.8, 0.44], spring: [0.8, 1.25], coil: [2.6, 0.27] };

// Signal colours: danger, warning and safe. The colour-blind palettes swap
// them for pairs that stay apart (Okabe and Ito's set) and the danger pips get
// a ring as well, so colour is never the only clue.
const SIGNALS = {
  standard: { danger: '#ff5a4a', warn: '#ffe27a', safe: '#9fe8d8', ring: false },
  deutan: { danger: '#ff8c1a', warn: '#56b4e9', safe: '#f0e442', ring: true },
  tritan: { danger: '#ff3d7f', warn: '#ffffff', safe: '#00c2a8', ring: true },
};
const SIG = { ...SIGNALS.standard };
// Squash-and-stretch keys, 12 a second: each change of shape gathers itself
// first (anticipation), overshoots, then settles into the new shape. The last
// key of a change sits near the new shape's resting proportions (BASE), so the
// hand-off at the end is seamless.
const MORPHS = {
  'ball>flat': [[0.92, 1.12], [2.1, 0.32], [1.62, 0.52], [1.86, 0.42]],
  'flat>ball': [[1.6, 0.55], [0.78, 1.3], [1.12, 0.9], [0.97, 1.03]],
  'ball>ball': [[1.12, 0.88], [0.97, 1.03]],
  'flat>flat': [[1.95, 0.38], [1.75, 0.47]],
  'ball>coil': [[0.9, 1.1], [1.6, 0.65], [3.0, 0.22], [2.5, 0.29]],
  'flat>coil': [[2.2, 0.32], [2.9, 0.23], [2.52, 0.28]],
  'coil>ball': [[2.2, 0.35], [1.3, 0.8], [0.84, 1.22], [1.07, 0.94], [0.98, 1.02]],
  'coil>flat': [[2.2, 0.34], [1.65, 0.5], [1.86, 0.42]],
  'coil>coil': [[2.75, 0.24], [2.55, 0.28]],
  land: [[1.55, 0.55], [0.88, 1.16], [1.06, 0.95], [0.98, 1.02]],
  takeoff: [[1.3, 0.65], [0.72, 1.42], [0.84, 1.26]],
  hurt: [[1.35, 0.66], [0.8, 1.2], [1.12, 0.9], [0.97, 1.03]],
};

const LABELS = {
  keep: "a keepsake: land on it to pick it up",
  [T.GAP]: 'gap: go flat to bridge',
  gap2: 'wide gap: spring',
  [T.PLATE]: 'hot plate: adds heat',
  [T.WIRE]: 'wire: go flat',
  [T.PRESS]: 'press: flat when it comes down',
  [T.VENT]: 'vent: leap the flare',
  [T.PUDDLE]: 'slip: roll for clay, flat to skim',
  [T.WHEEL]: 'wheel: roll on when it spins',
  [T.BEETLE]: 'beetle: leap it, or land on it',
  [T.TRIM]: 'trimmer: leap LOW, flat under HIGH',
  [T.POLE]: 'drying post: COIL to wrap round it',
  [T.SLOT]: 'brick slot: COIL threads it, or leap',
  [T.VAT]: 'glaze vat: BALL dips for a coat, FLAT floats',
  [T.SPOT]: 'spotlight: strike a new pose',
  [T.ROPE]: 'rope: SPRING to grab it and climb across',
  heart: 'clay heart: two hearts of clay back',
  glaze: 'glaze: a shield, but seals out water',
  sponge: 'sponge: a big cool-down',
};

// One frame of bench, drawn into its own tile with its top-left corner at
// (1, 0) and the top face starting at y = 0. Everything in it is fixed by `i`.
// It's a rustic plank bench: three boards along the top, worn honey-brown, and
// a thick dark beam along the front with a bolt every other frame.
function benchColumn(g, i) {
  const x = 1;
  const top = BENCH_FRONT - BENCH_BACK;
  const bot = BENCH_BOTTOM - BENCH_BACK;
  const boards = [
    [0, 9, '#b98250', '#cf9a63'],
    [9, 19, '#c48b57', '#dca46b'],
    [19, top, '#cf965f', '#e8b47a'],
  ];
  boards.forEach(([y0, y1, c0, c1], k) => {
    // each board a shade different, with its own run of grain
    const tone = (hash(i >> 1, 40 + k) - 0.5) * 0.12;
    const gr = g.createLinearGradient(0, y0, 0, y1);
    gr.addColorStop(0, rgb(shade(hex(c0), tone)));
    gr.addColorStop(1, rgb(shade(hex(c1), tone)));
    g.fillStyle = gr;
    g.fillRect(0, y0, CW + 2, y1 - y0);
    g.strokeStyle = 'rgba(110,60,30,0.28)';
    g.lineWidth = 0.8;
    for (let n = 0; n < 2; n++) {
      const yy = y0 + 2.5 + n * ((y1 - y0 - 4) / 1.6) + hash(i, k * 7 + n) * 1.5;
      g.beginPath();
      g.moveTo(0, yy);
      g.bezierCurveTo(30, yy + hash(i, k + n) * 2 - 1, 60, yy - 1 + hash(i + 1, k) * 2, CW + 2, yy + hash(i + 1, n + k) * 1.4 - 0.7);
      g.stroke();
    }
    // the seam between boards
    g.fillStyle = 'rgba(60,30,16,0.55)';
    g.fillRect(0, y1 - 1, CW + 2, 1);
    g.fillStyle = 'rgba(255,226,180,0.25)';
    g.fillRect(0, y0, CW + 2, 0.8);
  });
  // where one board ends and the next begins: a butt joint and two nails
  const joint = hash(i, 51);
  if (joint > 0.5) {
    const jx = x + 10 + joint * (CW - 20);
    const row = Math.floor(hash(i, 52) * 3);
    const [y0, y1] = boards[row];
    g.fillStyle = 'rgba(55,28,14,0.6)';
    g.fillRect(jx, y0, 1.2, y1 - y0);
    g.fillStyle = 'rgba(40,24,18,0.8)';
    for (const dx of [-3.5, 3.5]) {
      g.beginPath();
      g.arc(jx + dx, (y0 + y1) / 2, 1.1, 0, TAU);
      g.fill();
    }
  }
  // a knot now and then
  const knot = hash(i, 53);
  if (knot > 0.72) {
    const kx = x + knot * CW * 0.9;
    const ky = 4 + hash(i, 54) * (top - 8);
    g.strokeStyle = 'rgba(100,52,24,0.45)';
    g.lineWidth = 0.9;
    for (const r of [1.6, 3.2]) {
      g.beginPath();
      g.ellipse(kx, ky, r * 1.8, r * 0.7, 0, 0, TAU);
      g.stroke();
    }
  }
  // clay smears worked into the wood
  const h1 = hash(i, 1);
  if (h1 > 0.55) {
    g.fillStyle = `rgba(150,78,48,${(0.14 + h1 * 0.15).toFixed(2)})`;
    g.beginPath();
    g.ellipse(x + h1 * CW, 14, 14 + h1 * 10, 3.5, 0, 0, TAU);
    g.fill();
  }
  // the worn, rounded front edge catches the light
  let gr = g.createLinearGradient(0, top - 4, 0, top + 4);
  gr.addColorStop(0, 'rgba(255,236,196,0)');
  gr.addColorStop(0.5, 'rgba(255,236,196,0.55)');
  gr.addColorStop(1, 'rgba(120,64,34,0.9)');
  g.fillStyle = gr;
  g.fillRect(0, top - 4, CW + 2, 8);
  // front beam
  gr = g.createLinearGradient(0, top + 4, 0, bot);
  gr.addColorStop(0, '#7e4a2a');
  gr.addColorStop(0.35, '#6a3c22');
  gr.addColorStop(1, '#3e2214');
  g.fillStyle = gr;
  g.fillRect(0, top + 4, CW + 2, bot - top - 4);
  // a dark line of shadow tucked under the lip
  g.fillStyle = 'rgba(30,14,8,0.55)';
  g.fillRect(0, top + 4, CW + 2, 3);
  // grain along the beam
  g.strokeStyle = 'rgba(30,14,6,0.3)';
  g.lineWidth = 1;
  for (let k = 0; k < 5; k++) {
    const yy = top + 14 + k * 13 + hash(i, k) * 4;
    g.beginPath();
    g.moveTo(0, yy);
    g.bezierCurveTo(x + 30, yy + 3, x + 60, yy - 3, CW + 2, yy + hash(i + 1, k) * 3);
    g.stroke();
  }
  g.strokeStyle = 'rgba(255,200,150,0.08)';
  for (let k = 0; k < 3; k++) {
    const yy = top + 20 + k * 19 + hash(i, k + 9) * 4;
    g.beginPath();
    g.moveTo(0, yy);
    g.bezierCurveTo(x + 30, yy - 2, x + 60, yy + 2, CW + 2, yy);
    g.stroke();
  }
  // an iron bolt on every other frame
  if (i % 2 === 0) {
    const bx = x + CW * 0.5;
    const by = top + 44;
    g.fillStyle = 'rgba(20,10,6,0.5)';
    g.beginPath();
    g.arc(bx + 1, by + 1.5, 4.2, 0, TAU);
    g.fill();
    gr = g.createRadialGradient(bx - 1.2, by - 1.2, 0.5, bx, by, 4);
    gr.addColorStop(0, '#9a8a7a');
    gr.addColorStop(1, '#3a302a');
    g.fillStyle = gr;
    g.beginPath();
    g.arc(bx, by, 3.6, 0, TAU);
    g.fill();
  }
  // the animator's chalk ticks on the bench edge: one per frame of travel
  if (i < 0) return;
  g.strokeStyle = 'rgba(255,250,235,0.6)';
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(x + 2, top + 8);
  g.lineTo(x + 2 + hash(i, 2) * 2, top + (i % 4 === 0 ? 24 : 15));
  g.stroke();
  if (i % 4 === 0) {
    g.font = `bold 12px ${CHALK}`;
    g.textAlign = 'center';
    g.fillStyle = 'rgba(255,250,235,0.62)';
    g.fillText(String(i).padStart(3, '0'), x + CW / 2, top + 26);
  }
}

// A slot cut right through the bench, drawn into its own tile (top at y = 0):
// you look down between the sawn board ends into the dark under the bench,
// past the beam's cut end grain, with the studio floor far below.
function benchGap(g, i, prevGap, nextGap) {
  const top = BENCH_FRONT - BENCH_BACK;
  const bot = BENCH_BOTTOM - BENCH_BACK;
  const deep = H - BENCH_BACK;
  let gr = g.createLinearGradient(0, 0, 0, deep);
  gr.addColorStop(0, '#24140f');
  gr.addColorStop(0.2, '#120a08');
  gr.addColorStop(1, '#050203');
  g.fillStyle = gr;
  g.fillRect(0, 0, CW, deep);
  // the far side of the slot: the inside of the beam, in shadow
  gr = g.createLinearGradient(0, top, 0, bot);
  gr.addColorStop(0, 'rgba(80,44,26,0.4)');
  gr.addColorStop(1, 'rgba(40,20,12,0)');
  g.fillStyle = gr;
  g.fillRect(8, 2, CW - 16, (bot - 6) * 0.6);
  // dust and clay crumbs fallen to the floor far below
  for (let k = 0; k < 9; k++) {
    g.fillStyle = `rgba(150,100,70,${(0.2 + hash(i, k + 30) * 0.3).toFixed(2)})`;
    g.beginPath();
    g.ellipse(6 + hash(i, k + 20) * (CW - 12), deep - 18 + hash(i, k + 40) * 10, 1.5 + hash(i, k) * 2.5, 1 + hash(i, k + 1), 0, 0, TAU);
    g.fill();
  }
  // the sawn ends of the boards and the beam, lit on the side facing the window
  const end = (x0, lit) => {
    // boards: end grain rings
    gr = g.createLinearGradient(x0, 0, x0 + 8, 0);
    gr.addColorStop(0, lit ? '#e2a66a' : '#7a4a2a');
    gr.addColorStop(1, lit ? '#c48850' : '#5a3420');
    g.fillStyle = gr;
    g.fillRect(x0, 0, 8, top + 2);
    g.strokeStyle = lit ? 'rgba(120,64,30,0.5)' : 'rgba(30,14,6,0.5)';
    g.lineWidth = 0.7;
    for (let k = 0; k < 3; k++) {
      g.beginPath();
      g.ellipse(x0 + 4, 5 + k * 9.5, 2.6, 3.4, 0, 0, TAU);
      g.stroke();
    }
    // beam
    gr = g.createLinearGradient(0, top, 0, bot);
    gr.addColorStop(0, lit ? '#9a5e36' : '#4a2a18');
    gr.addColorStop(1, lit ? '#6a3c22' : '#2a160c');
    g.fillStyle = gr;
    g.fillRect(x0, top + 2, 8, bot - top - 2);
    g.strokeStyle = 'rgba(30,14,6,0.35)';
    for (let k = 0; k < 4; k++) {
      g.beginPath();
      g.ellipse(x0 + 4, top + 16 + k * 16, 2.8, 6, 0, 0, TAU);
      g.stroke();
    }
  };
  if (!prevGap) end(0, true);
  if (!nextGap) end(CW - 8, false);
  // crumbs caught at the lip
  for (let k = 0; k < 5; k++) {
    g.fillStyle = 'rgba(200,160,118,0.85)';
    g.fillRect(hash(i, k + 7) * CW, hash(i, k) * 10, 2, 2);
  }
}

export class View {
  static seen = {};

  constructor(canvas) {
    this.canvas = canvas;
    this.g = canvas.getContext('2d');
    this.tex = fingerprintTile();
    this.grain = grainTiles();
    // the back wall is drawn at half resolution and scaled up: it sits behind
    // the focal plane, so it should be a little soft
    const wall = wallLayer(this.tex);
    this.wall = makeCanvas(WALL_W / 2, wall.height / 2);
    this.wall.getContext('2d').drawImage(wall, 0, 0, WALL_W / 2, wall.height / 2);
    gradeCanvas(this.wall, WALL_GRADE);
    this.wallBase = wall;
    this.walls = { studio: this.wall };
    this.wallH = wall.height;
    this.fore = foreLayer();
    const mid = midLayer(this.tex);
    this.mid = makeCanvas(Math.round(mid.width * 0.7), Math.round(mid.height * 0.7));
    this.mid.getContext('2d').drawImage(mid, 0, 0, this.mid.width, this.mid.height);
    gradeCanvas(this.mid, MID_GRADE);
    this.midH = mid.height;
    this.sprites = new Map(); // props that are costly to sculpt, drawn once per light
    this.lightGen = 0;
    this.reset(0);
  }

  // Draws a prop from a cached picture, sculpting it the first time it's needed
  // under this reel's light. (x0, y0, w, h) is the box it covers, around cx.
  sprite(g, key, cx, x0, y0, w, h, fn) {
    const S = 2;
    const k = `${key}:${this.lightGen}`;
    let c = this.sprites.get(k);
    if (!c) {
      if (this.sprites.size > 48) this.sprites.clear();
      c = makeCanvas(Math.ceil(w * S), Math.ceil(h * S));
      const cg = c.getContext('2d');
      cg.scale(S, S);
      cg.translate(-x0, -y0);
      fn(cg, this.lightTo.key);
      this.sprites.set(k, c);
    }
    g.drawImage(c, cx + x0, y0, w, h);
  }

  // Draws something that never changes from a cached picture at the screen's
  // own sharpness, drawing it the first time it's needed. `fn` draws it with
  // (0, 0) at the top left of a `w` by `h` box. Drawing a few hundred shapes a
  // frame is what makes a phone stutter; drawing a few dozen pictures isn't.
  tile(g, key, x, y, w, h, fn) {
    stamp(g, key, x, y, w, h, fn);
  }

  // draws the golem's body into the picture cache, off screen
  warmGolem() {
    if (!this.warmG) this.warmG = makeCanvas(1, 1).getContext('2d');
    const dpr = this.canvas.width / W;
    this.warmG.setTransform(dpr, 0, 0, dpr, 0, 0);
    const x = W - 260;
    const top = FY - 220;
    this.tile(this.warmG, 'golem|body', x - 80, top - 130, 370, FY - top + 132, (cg) => {
      cg.translate(80 - x, 130 - top);
      golemBody(cg, x, top);
    });
  }

  reset(now, s = null, quiet = false) {
    this.whip = null;
    if (s && (hasKiln(reelOf(s.step), s.mode) || hasKiln(reelOf(s.step) + 1, s.mode))) this.warmGolem();
    const pos = s ? s.pos : 0;
    this.camFrom = pos;
    this.camTo = pos;
    // smooth film's camera: where it is, how fast it's going, and how far it has
    // crept on toward the next column while the shutter runs
    this.camX = pos;
    this.camV = 0;
    this.camAt = now;
    this.creep = 0;
    this.hits = [];
    this.wipeT = quiet ? -10 : now;
    this.rewindT = -10;
    this.prints = []; // the animator's fingerprints, pressed into Slip by each reshape
    this.nudgeT = -10;
    this.perkT = -10;
    this.pugT = -10;
    this.cueT = -10;
    this.booT = -10;
    this.shotT0 = -10;
    this.morph = null;
    this.prevH = 0;
    this.airH = 0;
    this.parts = [];
    this.pops = [];
    this.flashT = -10;
    this.hurtT = -10;
    this.shake = 0;
    this.banner = null;
    this.lightFrom = lightFor(s ? reelOf(s.step) : 1);
    this.lightTo = this.lightFrom;
    this.lightGen = (this.lightGen || 0) + 1;
    this.lightT0 = now - 10;
    this.sprocket = 0;
    this.overT = null;
    this.firedT = null;
    this.tier = undefined;
    this.smears = new Map(); // bench column -> mark left on it
    this.boardPots = new Map(); // bench column -> pot fired there
    this.leakT = -10; // light leak sweeping the frame at a reel change
    this.face = { mood: 'idle', t0: -10 };
    this.roll = 0; // how far Slip has rolled, in quarter turns
    this.jobT = -10;
    this.shatterT = -10;
    this.labels = new Map(); // tile/item kind -> first column it appears in
    this.labelRows = new Map(); // column -> which row of chalk notes
    this.pendingLabels = [];
  }

  // ------------------------------------------------------------ events in

  onShot(s, ev, now) {
    this.laneFrom = this.laneY;
    this.camFrom = this.cam(now);
    this.camTo = s.pos;
    this.shotT0 = now;
    this.flashT = now;
    this.sprocket++;
    this.prevH = this.airH;
    // on a rope Slip hangs high, a little higher with every climb
    if (s.rope !== null && s.rope !== undefined && s.inAir) this.airH = Math.min(150, (this.prevH > 100 ? this.prevH : 112) + (ev.some((x) => x.k === 'climb') ? 14 : 0));
    else this.airH = s.form === 'spring' ? ((s.air === 1 ? 128 : 92) + (s.superLeap && s.inAir ? 30 : 0)) * (s.lane === 'high' ? 0.35 : 1) : 0;
    const wx = s.pos * CW;
    const clay = rgb(this.clayColor(s));
    const tier = tierOf(s.heat);
    if (this.tier !== undefined && tier !== this.tier && s.alive) {
      const T_ = HEAT_TIERS[tier];
      this.pop(wx, FY - 230, `${T_.name.toUpperCase()}  x${T_.mult}`, tier > this.tier ? '#ffb25a' : '#7fd3ff', now + 0.15);
    }
    this.tier = tier;
    if (s.form === 'ball' && !s.inAir) this.roll++;
    // what Slip leaves on the bench: soft smears, slip streaks, stamped spirals
    if (!s.inAir && s.alive) {
      const col = column(s, s.pos);
      if (col.tile !== T.GAP && col.tile !== T.BOARD) {
        let kind = null;
        if (ev.some((e) => e.k === 'stamp')) kind = 'stamp';
        else if (s.soggy > 0 || col.tile === T.PUDDLE) kind = 'slip';
        else if (tier === 0) kind = 'smear';
        else if (tier === 2) kind = 'dust';
        if (kind) this.smears.set(s.pos, { kind, color: this.clayColor(s), form: s.form });
      }
    }
    for (const k of this.smears.keys()) if (k < s.pos - 14) this.smears.delete(k);
    for (const k of this.boardPots.keys()) if (k < s.pos - 14) this.boardPots.delete(k);
    const mood = (m) => (this.face = { mood: m, t0: now });
    // every time the animator reshapes Slip, a fingertip leaves a print; water smooths them out
    for (const e of ev) {
      if (e.k === 'morph' || e.k === 'land') {
        const r = makeRng((s.step * 7919) >>> 0);
        this.prints.push({ u: r() * 1.2 - 0.6, v: r() * 1.0 - 0.6, a: r() * TAU, size: 0.7 + r() * 0.5 });
        if (this.prints.length > 7) this.prints.shift();
      }
      if (e.k === 'drink' || e.k === 'soak' || e.k === 'sponge') this.prints.splice(0, 3);
    }
    for (const e of ev) {
      switch (e.k) {
        case 'cut':
        case 'fall':
        case 'squash':
        case 'crack':
        case 'flung':
        case 'burn':
        case 'trimmed':
        case 'bite':
          mood('ouch');
          break;
        case 'squish':
        case 'vault':
        case 'duck':
        case 'escape':
        case 'stamp':
        case 'bridge':
        case 'under':
        case 'center':
        case 'bank':
        case 'skim':
        case 'commission':
          mood('grin');
          break;
        case 'jump':
          mood('whee');
          break;
        case 'drink':
        case 'soak':
        case 'sponge':
          mood('gulp');
          break;
        case 'flare':
        case 'sizzle':
        case 'singe':
          mood('hot');
          break;
        case 'soggy':
          mood('heavy');
          break;
      }
    }
    for (const e of ev) {
      const saved = e.practice ? 'PRACTICE: NO HARM' : e.caught ? 'CAUGHT! (BEGINNER)' : e.cushion ? 'CUSHIONED' : e.saved ? 'GLAZE TOOK IT' : null;
      switch (e.k) {
        case 'soak':
          this.pop(wx, FY - 100, e.pts ? `SOAKED +${e.pts}` : 'SOAKED UP SLIP +1', '#c9a0ff', now);
          this.burst(wx, FY - 6, 14, 'splash', '#c4927a', now);
          break;
        case 'skim':
          this.pop(wx, FY - 90, `SKIM +${e.pts}`, '#9fe8d8', now);
          this.burst(wx, FY - 4, 10, 'splash', '#d2a58c', now);
          break;
        case 'drop':
          this.pop(wx, FY - 120, 'LET GO', '#ffe9b8', now);
          this.burst(wx, FY - 6, 8, 'dust', '#d9c4a4', now);
          break;
        case 'nodrop':
          this.pop(wx, FY - 150, 'NO FLOOR TO DROP TO', '#ffd6a0', now);
          break;
        case 'soggy':
          this.pop(wx, FY - 150, 'TOO SOGGY TO LEAP', '#c9a0ff', now);
          this.burst(wx, FY - 30, 6, 'drip', '#b77d62', now);
          break;
        case 'center':
          this.pop(wx, FY - 120, `CENTRED +${e.pts}`, '#ffe27a', now);
          this.burst(wx, FY - 20, 8, 'dust', '#d9c4a4', now);
          break;
        case 'flung':
          this.hurt(now);
          this.pop(wx, FY - 120, saved || 'FLUNG OFF -1', SIG.danger, now);
          this.burst(wx + 30, FY - 30, 14, 'crumb', clay, now);
          break;
        case 'toowet':
          this.pop(wx, FY - 120, 'TOO WET TO FIRE', '#7fd3ff', now);
          break;
        case 'thin':
          this.pop(wx, FY - 120, 'NOT ENOUGH CLAY', '#ffd6a0', now);
          break;
        case 'bank':
          this.shake = 5;
          this.boardPots.set(s.pos, { color: e.glazed ? '#2f8f88' : e.tier === 2 ? '#e8cfb0' : '#c98d66', glazed: e.glazed, tier: e.tier });
          this.pop(wx, FY - 170, `${e.perfect ? 'PERFECT ' : ''}${e.glazed ? 'GLAZED ' : ''}POT +${e.pts}`, '#ffe27a', now);
          if (e.perfect) this.burst(wx, FY - 90, 24, 'spark', '#ffffff', now + 0.1);
          this.burst(wx, FY - 60, 18, 'spark', '#ffd36a', now);
          this.burst(wx, FY - 40, 8, 'steam', '#ffffff', now);
          break;
        case 'glaze':
          this.pop(wx, FY - (e.fresh ? 150 : 100), e.pts ? `GLAZE +${e.pts}` : e.fresh ? 'FRESH GLAZE' : 'GLAZED', '#6fe0d0', now);
          this.burst(wx, FY - 30, 10, 'splash', '#4fc0b8', now);
          break;
        case 'shatter':
          if (ev.some((x) => x.cushion || x.practice)) break;
          this.shatterT = now;
          this.burst(wx, FY - 40, 16, 'shard', '#5fd0c6', now);
          break;
        case 'quench':
          this.pop(wx, FY - 160, `QUENCHED +${e.pts}`, '#7fd3ff', now + 0.1);
          this.burst(wx, FY - 50, 14, 'steam', '#ffffff', now);
          break;
        case 'commission':
          this.jobT = now;
          this.banner = { text: 'COMMISSION DONE', sub: `${e.text}  ·  +${e.pts}`, t0: now };
          this.burst(wx, FY - 120, 26, 'spark', '#ffd36a', now);
          break;
        case 'morph':
          this.morph = { key: `${e.from === 'spring' ? 'ball' : e.from}>${e.to}`, t0: now, to: e.to };
          break;
        case 'dip':
          this.pop(wx, FY - 120, `DIPPED +${e.pts}`, '#5fd0c6', now);
          this.burst(wx, FY - 10, 10, 'shard', '#5fd0c6', now);
          break;
        case 'float':
          this.pop(wx, FY - 90, `FLOATED +${e.pts}`, '#9fe8d8', now);
          break;
        case 'sunk':
          this.hurt(now);
          this.pop(wx, FY - 100, saved || 'SUNK -1', SIG.danger, now);
          break;
        case 'pose':
          this.pop(wx, FY - 200, e.fresh ? `NEW POSE +${e.pts}` : `POSE +${e.pts}`, '#ffe27a', now);
          if (e.fresh) this.burst(wx, FY - 120, 12, 'spark', '#ffe27a', now);
          break;
        // Tap or hold: the big version of a shape
        case 'big': {
          const NAME = { spring: 'HIGH LEAP', flat: 'SPREAD WIDE', coil: 'LONG ROPE', ball: 'TUCKED TIGHT' };
          this.pop(wx, FY - 170, NAME[e.form], FORM_TINT[e.form] || '#ffe27a', now);
          break;
        }
        case 'bowl':
          this.pop(wx, FY - 200, `BOWLED OVER +${e.pts}`, '#ffd36a', now);
          this.burst(wx + 40, FY - 10, 10, 'dust', '#c86a3a', now);
          break;
        // the clay remembers
        case 'mark': {
          const NAME = { stamp: 'STAMPED', burn: 'SCORCHED', crack: 'CRACKED' };
          this.pop(wx, FY - 270, `${NAME[e.mark]} ${e.n}/3: IT STAYS`, '#d8b48a', now + 0.3);
          (this.markT ||= {})[e.mark] = now;
          break;
        }
        // the high road
        case 'roadUp':
          this.pop(wx, FY - HIGH - 200, 'HIGH ROAD: DOUBLE POINTS', '#ffd36a', now);
          break;
        case 'roadDown':
          this.pop(wx, FY - 200, 'BACK ON THE BENCH', '#efe6d6', now);
          break;
        case 'roadFall':
          this.pop(wx, FY - 230, 'THROUGH THE SHELF', SIG.danger, now + 0.1);
          this.burst(wx, FY - HIGH, 10, 'dust', '#e8c48e', now);
          break;
        case 'coin':
          this.pop(wx, FY - HIGH - 90, `KILN COIN +${e.pts}`, '#ffd36a', now);
          this.burst(wx, FY - HIGH - 40, 10, 'spark', '#ffd36a', now);
          break;
        // the kinder ways past the bosses
        case 'oil':
          this.pop(wx, FY - 200, `OILED ${e.n}/3`, '#d9f08a', now);
          this.burst(wx, FY - 20, 10, 'splash', '#c8b84a', now);
          break;
        case 'shim':
          this.pop(wx, FY - 200, `SHIMMED ${e.n}/3`, '#ffe27a', now);
          this.burst(wx, FY - 20, 8, 'dust', '#e8d8b8', now);
          break;
        case 'original':
          this.pop(wx, FY - 230, `AN ORIGINAL ${e.n}/3`, '#ffe27a', now);
          this.burst(wx, FY - 60, 10, 'spark', '#ffe27a', now);
          break;
        case 'copy':
          this.pop(wx, FY - 230, 'ONLY A COPY: TRY ANOTHER SHAPE', '#efe6d6', now);
          break;
        case 'spared':
          this.pop(wx, FY - 230, 'THE CASTER LIFTS IT FOR YOU', '#9fe8d8', now);
          break;
        case 'maudPot':
          this.pop(wx, FY - 200, "M.'S POT: GET IT TO A WARE BOARD", '#ffd36a', now);
          break;
        case 'maudBroke':
          this.pop(wx, FY - 260, "M.'S POT BROKE", SIG.danger, now + 0.2);
          this.burst(wx, FY - 90, 14, 'shard', '#d8b48a', now);
          break;
        case 'bowMiss':
          this.pop(wx, FY - 230, e.why === 'pose' ? 'NO BOW: IT WANTED FLAT' : 'NO BOW: NOT ENOUGH APPLAUSE', '#efe6d6', now);
          break;
        case 'friend': {
          const NAME = { mungo: 'MUNGO PURRS', ivo: 'IVO TAKES A BOW TOO', kiln: "THE KILN TAKES M.'S POT", caster: 'THE CASTER IS WON OVER', town: 'THE SHELVES HOLD' };
          this.pop(wx, FY - 300, `${NAME[e.who] || 'WON OVER'} +${e.pts}`, '#ffd36a', now + 0.1);
          this.burst(wx, FY - 120, 18, 'spark', '#ffd36a', now);
          this.friendT = now;
          break;
        }
        case 'friendHelp':
          if (e.who === 'mungo') this.pop(wx, FY - 270, 'MUNGO SAVED YOU SOME CLAY +1', '#d9f08a', now + 0.4);
          break;
        case 'cast':
          this.pop(wx, FY - 230, `CAST +${e.pts}`, '#f3e7d3', now);
          this.burst(wx, FY - 60, 10, 'dust', '#efeae0', now);
          break;
        case 'moulded':
          this.hurt(now);
          this.pop(wx, FY - 150, saved || `WRONG SHAPE -1`, SIG.danger, now);
          this.burst(wx, FY - 40, 14, 'dust', '#efeae0', now);
          this.shake = 6;
          break;
        case 'catch':
          this.pop(wx, FY - 150, `CAUGHT +${e.pts}`, '#9fe8d8', now);
          this.burst(wx, FY - 30, 10, 'spark', '#ffe27a', now);
          break;
        case 'dodge':
          this.pop(wx, FY - 120, 'SLIPPED ASIDE', '#efe6d6', now);
          this.burst(wx + 30, FY - 6, 14, 'shard', '#e9b53c', now);
          break;
        case 'smashed':
          this.hurt(now);
          this.pop(wx, FY - 150, saved || 'CRASH -1', SIG.danger, now);
          this.burst(wx, FY - 50, 16, 'shard', '#e9b53c', now);
          this.shake = 7;
          break;
        case 'phase2': {
          const [text, sub] = PHASE2_LINES[e.kind] || ['THE BOSS GETS SERIOUS', 'to the end of the reel'];
          this.banner = { t0: now, text, sub };
          this.shake = Math.max(this.shake || 0, 6);
          this.angryT = now;
          break;
        }
        case 'can':
          this.canT = now;
          this.pop(wx, FY - 290, e.why === 'perfect' ? 'FILM CAN (PERFECT POT)' : e.why === 'ivo' ? 'A FILM CAN FROM IVO' : 'FILM CAN (S GRADE)', '#d8e8ff', now + 0.35);
          break;
        case 'cansPaid':
          this.pop(wx, FY - 300, `UNUSED FILM +${e.pts}`, '#d8e8ff', now + 0.4);
          break;
        case 'faster':
          this.pop(wx, FY - 230, 'THE KILN BURNS HOTTER', '#ff9a4a', now + 0.1);
          this.leakT = now;
          this.lightFrom = this.light(now);
          break;
        case 'mend':
          this.pop(wx, FY - 200, 'TOUGH CLAY: PELLET BACK', '#d08a5a', now + 0.3);
          break;
        case 'dareBroken':
          this.dareT = now;
          this.pop(wx, FY - 250, 'DARE BROKEN', '#ff9a7a', now + 0.15);
          break;
        case 'dare':
          this.dareResult = { ...e, t0: now };
          this.pop(wx, FY - 270, e.won ? `DARE KEPT +${e.pts}` : 'DARE LOST: NO TOOL PICK', e.won ? '#ffe27a' : '#ff9a7a', now + 0.2);
          if (e.won) this.burst(wx, FY - 200, 18, 'spark', '#ffe27a', now);
          break;
        case 'castEnd':
          this.banner = { t0: now, text: e.missed ? 'THE CASTING' : 'A PERFECT CASTING', sub: `${e.cast} cast  ·  ${e.missed} missed${e.pts ? `  ·  +${e.pts}` : ''}` };
          break;
        case 'showEnd':
          this.banner = { t0: now, text: e.smashed ? 'THE SHOW GOES ON' : 'THE SHOW IS SAVED', sub: `${e.saved} caught  ·  ${e.smashed} broken${e.pts ? `  ·  +${e.pts}` : ''}` };
          break;
        case 'keepsake':
          this.pop(wx, FY - 200, 'A KEEPSAKE!', '#ffe9b0', now);
          this.burst(wx, FY - 30, 10, 'spark', '#ffe27a', now);
          break;
        case 'superleap':
          this.pop(wx, FY - 250, `SUPER LEAP +${e.pts}`, '#ffd36a', now);
          this.burst(wx, FY - 6, 14, 'dust', '#d9c4a4', now);
          this.burst(wx, FY - 40, 10, 'spark', '#ffe27a', now);
          break;
        case 'springboard':
          this.pop(wx, FY - 230, 'SPRINGBOARD', '#ffe2a0', now);
          this.burst(wx, FY - 6, 8, 'dust', '#d9c4a4', now);
          break;
        case 'whip':
          this.pop(wx + CW * 0.5, FY - 160, e.hit === 'rope' ? `LASSO! +${e.pts}` : `ROPE WHIP +${e.pts}`, '#9fe8d8', now);
          this.whip = { t0: now, from: wx, hit: e.hit };
          this.burst(wx + CW, FY - 40, 12, 'spark', '#9fe8d8', now + 0.08);
          break;
        case 'whipMiss':
          this.whip = { t0: now, from: wx, hit: null };
          break;
        case 'spin':
          this.pop(wx, FY - 150, `SPIN-OUT +${e.pts}`, '#9fe8d8', now);
          this.burst(wx, FY - 50, 10, 'steam', '#ffffff', now);
          break;
        case 'nochange':
          this.pop(wx, FY - 200, 'NO CHANGES LEFT', SIG.danger, now);
          this.shake = 3;
          break;
        case 'wrap':
          this.pop(wx, FY - 230, `WRAPPED +${e.pts}`, '#d7b8ff', now);
          this.burst(wx, FY - 60, 8, 'dust', '#d9c4a4', now);
          break;
        case 'thread':
          this.pop(wx, FY - 130, `THREADED +${e.pts}`, '#d7b8ff', now);
          break;
        case 'stretch':
          this.pop(wx, FY - 90, `STRETCH +${e.pts}`, '#d7b8ff', now);
          break;
        case 'slither':
          this.pop(wx, FY - 90, `SLITHER +${e.pts}`, '#d7b8ff', now);
          break;
        case 'bonk':
          this.hurt(now);
          this.pop(wx, FY - 130, saved || 'BONK -1', SIG.danger, now);
          this.burst(wx, FY - (e.air ? 120 : 40), 10, 'crumb', clay, now);
          this.shake = 5;
          break;
        case 'land':
          this.morph = { key: 'land', t0: now + SHOT_DUR * 0.6, to: e.form };
          this.burst(wx, FY - 4, 8, 'dust', '#d9c4a4', now + SHOT_DUR * 0.6);
          break;
        case 'jump':
          this.morph = { key: 'takeoff', t0: now, to: 'spring' };
          break;
        case 'cut':
          this.hurt(now);
          this.pop(wx, FY - 120, saved || 'SLICED -1', SIG.danger, now);
          this.burst(wx, FY - (e.air ? 130 : 44), 12, 'crumb', clay, now);
          break;
        case 'fall':
          this.hurt(now);
          this.pop(wx, FY - 100, saved || 'DROPPED -2', SIG.danger, now);
          this.burst(wx, FY, 14, 'crumb', clay, now);
          break;
        case 'squash':
          this.hurt(now);
          this.pop(wx, FY - 130, saved || 'SQUASHED -2', SIG.danger, now);
          this.burst(wx, FY - 20, 16, 'crumb', clay, now);
          break;
        case 'crack':
          this.hurt(now);
          this.pop(wx, FY - 150, saved || (e.shock ? 'THERMAL SHOCK -1' : 'CRACK -1'), '#ffd6a0', now);
          this.burst(wx, FY - 40, 8, 'chip', rgb(shade(this.clayColor(s), 0.3)), now);
          break;
        case 'stamp':
          this.shake = 6;
          this.pop(wx, FY - 110, `STAMPED +${e.pts}`, '#ffe27a', now);
          this.burst(wx, FY - 10, 10, 'dust', '#d9c4a4', now);
          break;
        case 'bridge':
          this.pop(wx, FY - 90, `BRIDGE +${e.pts}`, '#9fe8d8', now);
          break;
        case 'under':
          this.pop(wx, FY - 90, `UNDER +${e.pts}`, '#9fe8d8', now);
          break;
        case 'close':
          this.pop(wx, FY - 150, `CLOSE SHAVE +${e.pts}`, '#9fe8d8', now);
          break;
        case 'clear':
          this.pop(wx, FY - 190, `+${e.pts}`, '#9fe8d8', now);
          break;
        case 'sizzle':
          this.pop(wx, FY - 100, `SIZZLE +${e.heat}°`, '#ff9a4a', now);
          this.burst(wx, FY - 20, 10, 'steam', '#ffffff', now);
          break;
        case 'flare':
          this.shake = 4;
          this.pop(wx, FY - 120, `SCORCHED +${e.heat}°`, '#ff7a3a', now);
          this.burst(wx, FY - 30, 12, 'ember', '#ffb347', now);
          break;
        case 'singe':
          this.pop(wx, FY - 200, 'SINGED +10°', '#ff9a4a', now);
          break;
        case 'drink':
          this.pop(wx, FY - 100, `COOLED -${e.cool}°`, '#7fd3ff', now);
          this.burst(wx, FY - 10, 14, 'splash', '#8fd8ff', now);
          this.burst(wx, FY - 50, 6, 'steam', '#ffffff', now);
          break;
        case 'scrap':
          this.pop(wx, FY - 100, e.pts ? `SCRAP +${e.pts}` : 'MORE CLAY +1', '#ffd18a', now);
          break;
        case 'burn':
          this.hurt(now);
          this.pop(wx, FY - 120, saved || 'BURNT -1', '#ff7a3a', now);
          this.burst(wx, FY - 30, 12, 'ember', '#ffb347', now);
          this.burst(wx, FY - 30, 8, 'crumb', clay, now);
          break;
        case 'squish':
          this.shake = 5;
          this.pop(wx, FY - 120, `SQUISHED +${e.pts}`, '#ffe27a', now);
          this.burst(wx, FY - 8, 14, 'ember', '#ff8a3a', now);
          this.burst(wx, FY - 8, 10, 'dust', '#d9c4a4', now);
          break;
        case 'hop':
          this.pop(wx, FY - 200, `HOP +${e.pts}`, '#9fe8d8', now);
          break;
        case 'skitter':
          this.pop(wx, FY - 90, 'SCUTTLED PAST', '#ffd18a', now);
          break;
        case 'vault':
          this.pop(wx, FY - 200, `VAULT +${e.pts}`, '#9fe8d8', now);
          break;
        case 'duck':
          this.pop(wx, FY - 90, `DUCKED +${e.pts}`, '#9fe8d8', now);
          break;
        case 'trimmed':
          this.hurt(now);
          this.pop(wx, FY - 120, saved || 'TRIMMED -1', SIG.danger, now);
          this.burst(wx, FY - (e.air ? 120 : e.low ? 10 : 40), 12, 'crumb', clay, now);
          break;
        case 'bite':
          this.hurt(now);
          this.shake = 12;
          this.pugT = now;
          this.pop(wx, FY - 170, saved || 'PUGMILL BITE -2', SIG.danger, now);
          this.burst(wx - 40, FY - 40, 22, 'crumb', clay, now);
          break;
        case 'escape':
          this.banner = {
            text: e.clean ? 'PUGMILL JAMMED!' : 'OUTRAN THE PUGMILL',
            sub: `${e.clean ? 'not a single bite' : `${e.bites} bite${e.bites > 1 ? 's' : ''}`}  ·  +${e.pts}`,
            t0: now,
          };
          this.burst(wx - 200, FY - 60, 30, 'spark', '#ffd36a', now);
          break;
        case 'grade':
          this.reelGrade = { ...e, t0: now };
          break;
        case 'rewind': {
          this.rewindT = now + 0.25;
          // say which shape would have got through, if the hint knew
          const want = this.lastAdvice?.need ? this.lastAdvice.safe[0] : null;
          this.pop(wx, FY - 150, want ? `TRY ${want.toUpperCase()} THERE` : 'TRY THAT AGAIN', want ? FORM_TINT[want] : '#9fe8d8', now);
          break;
        }
        case 'blast':
          this.hurt(now);
          this.shake = 9;
          this.pop(wx, FY - 150, saved || 'SCORCHED -1', SIG.danger, now);
          this.burst(wx, FY - 30, 16, 'ember', '#ffb347', now);
          break;
        case 'brace':
          this.shake = 5;
          this.pop(wx, FY - 120, e.learned ? `IT KNOWS YOUR BRACE +${e.pts}` : `BRACED +${e.pts}`, e.learned ? '#ffb07a' : '#9fe8d8', now);
          this.burst(wx, FY - 20, 10, 'ember', '#ffb347', now);
          break;
        case 'updraft':
          this.pop(wx, FY - 220, `UPDRAFT +${e.heat}°`, '#ff9a4a', now);
          break;
        case 'firing':
          this.banner = {
            text: e.success ? 'THE GREAT FIRING!' : 'THE KILN COOLS',
            sub: `${e.pots} pots in the great kiln  ·  +${e.pts}`,
            t0: now,
          };
          this.burst(wx, FY - 160, 36, 'spark', '#ffd36a', now);
          break;
        case 'cue':
          this.cueT = now;
          this.pop(wx, FY - 230, `ON CUE +${e.pts}`, '#ffe27a', now);
          this.burst(wx, FY - 200, 10, 'spark', '#ffe27a', now);
          break;
        case 'miss':
          this.cueT = now;
          this.pop(wx, FY - 230, `MISSED THE CUE`, '#ff9a7a', now);
          break;
        case 'booed':
          this.hurt(now);
          this.booT = now;
          this.pop(wx, FY - 170, saved || 'BOOED OFF -1', SIG.danger, now + 0.1);
          this.burst(wx, FY - 40, 14, 'crumb', clay, now);
          break;
        case 'ovation':
          this.banner = {
            text: e.standing ? 'STANDING OVATION!' : 'THE DIRECTOR CLAPS',
            sub: `${e.hits} cues hit  ·  ${e.applause} stars  ·  +${e.pts}`,
            t0: now,
          };
          this.burst(wx, FY - 160, 30, 'spark', '#ffe27a', now);
          break;
        case 'flourish':
          this.shake = 4;
          this.pop(wx, FY - 260, `FLOURISH +${e.pts}`, '#ff9af0', now + 0.12);
          this.burst(wx, FY - 120, 18, 'spark', '#ff9af0', now);
          break;
        case 'tut':
          this.pop(wx + 60, FY - 70, 'CRITIC: -150', '#ffd6a0', now + 0.2);
          break;
        case 'noticed': {
          const who = s.boss ? 'THE PUGMILL' : s.director ? 'THE DIRECTOR' : s.kiln ? 'THE KILN' : s.caster ? 'THE CASTER' : 'THE GALLERY';
          this.pop(wx, FY - 250, `${who} HAS NOTICED YOUR ${e.form.toUpperCase()}`, FORM_TINT[e.form], now + 0.1);
          this.noticedT = now;
          break;
        }
        case 'heart':
          this.heartT = now;
          this.heartN = e.n || 0;
          this.pop(wx, FY - 110, e.n ? `+${e.n} HEART${e.n > 1 ? 'S' : ''}` : `HEART +${e.pts}`, '#ff8a7a', now);
          this.burst(wx, FY - 30, 10, 'splash', '#d0563f', now);
          break;
        case 'grab':
          this.ropeHand = null;
          this.pop(wx, FY - 200, `ROPE! +${e.pts}`, '#ffd36a', now);
          break;
        case 'climb':
          this.pop(wx, FY - 230, `CLIMB +${e.pts}`, '#ffd36a', now);
          break;
        case 'sponge':
          this.pop(wx, FY - 100, `SPONGED -${e.cool}°`, '#7fd3ff', now);
          this.burst(wx, FY - 10, 18, 'splash', '#9fe0f0', now);
          this.burst(wx, FY - 50, 10, 'steam', '#ffffff', now);
          break;
        case 'reel': {
          // sculpt the great kiln's bricks a reel early, so it doesn't stall the
          // frame it first walks in
          if (hasKiln(e.reel + 1, s.mode) || hasKiln(e.reel, s.mode)) this.warmGolem();
          const info = reelInfo(e.reel);
          const act = actOf(e.reel);
          const actStart = e.reel <= CAMPAIGN_REELS && (e.reel - 1) % 3 === 0;
          const pair = e.encore && e.bosses?.length > 1 ? e.bosses.map((b) => BOSS_NAMES[b]).join(' and ') : null;
          this.pendingBanner = {
            text: (e.encore ? 'ENCORE · ' : '') + (actStart ? `${ACTS[act - 1].name.toUpperCase()}: ${ACTS[act - 1].title.toUpperCase()}` : e.finale ? `FINALE · REEL ${e.reel}` : `REEL ${e.reel}`),
            sub: pair
              ? `${info.name}  ·  ${pair}, together`
              : e.finale === 'pugmill'
                ? `${info.name}  ·  outrun the pugmill!`
                : e.finale === 'director'
                  ? `${info.name}  ·  the director is watching: hit your cues`
                  : e.finale === 'kiln'
                    ? `${info.name}  ·  the great kiln: fire ${KILN_NEED} pots, go flat when it blasts`
                    : e.finale === 'caster'
                      ? `${info.name}  ·  every fourth frame a mould comes down: be the shape cut in it`
                      : e.finale === 'gallery'
                        ? `${info.name}  ·  the shelves are giving way: go flat to catch the pots`
                        : e.cond
                      ? `${info.name}  ·  ${conditionInfo(e.cond).name}: ${conditionInfo(e.cond).text}`
                      : `${info.name}  ·  job: ${e.job}`,
          };
          this.leakT = now;
          this.lightFrom = this.light(now);
          this.lightTo = lightFor(e.reel);
          this.lightGen++;
          this.lightT0 = now;
          break;
        }
        case 'over':
          this.overT = now;
          if (e.cause === 'fired') this.firedT = now;
          this.burst(wx, FY - 40, 24, e.cause === 'fired' ? 'chip' : 'crumb', clay, now);
          break;
      }
    }
  }

  hurt(now) {
    this.hurtT = now;
    this.shake = 7;
    this.morph = { key: 'hurt', t0: now, to: null };
  }

  pop(wx, y, text, color, now) {
    // several words from one shot stack up instead of printing over each other
    for (let tries = 0; tries < 8; tries++) {
      const clash = this.pops.some((p) => Math.abs(p.t0 - now) < 0.45 && Math.abs(p.wx - wx) < CW * 2 && Math.abs(p.y - y) < 24);
      if (!clash) break;
      y -= 26;
    }
    this.pops.push({ wx, y, text, color, t0: now });
    if (this.pops.length > 12) this.pops.shift();
  }

  burst(wx, y, n, kind, color, now) {
    const r = makeRng((now * 1000) | 0);
    for (let i = 0; i < n; i++) {
      const spread = kind === 'steam' || kind === 'ember' ? 0.9 : kind === 'spark' || kind === 'shard' ? 5.5 : kind === 'drip' ? 0.6 : 2.6;
      const a = -Math.PI / 2 + (r() - 0.5) * spread + (kind === 'drip' ? Math.PI : 0);
      const sp = kind === 'steam' ? 40 + r() * 50 : kind === 'drip' ? 10 + r() * 30 : kind === 'spark' ? 120 + r() * 200 : 90 + r() * 170;
      this.parts.push({
        wx: wx + (r() - 0.5) * 30,
        y,
        vx: Math.cos(a) * sp * (kind === 'steam' ? 0.4 : 1),
        vy: Math.sin(a) * sp,
        g: kind === 'steam' ? -30 : kind === 'ember' ? -60 : kind === 'spark' ? 160 : 520,
        life: kind === 'steam' ? 1.1 : kind === 'spark' ? 0.9 + r() * 0.5 : 0.8 + r() * 0.4,
        spin: (r() - 0.5) * 14,
        size: kind === 'crumb' ? 3 + r() * 5 : kind === 'chip' ? 2 + r() * 4 : 3 + r() * 6,
        kind,
        color: colorArr(color),
        seed: r() * 1000,
        t0: now,
      });
    }
    if (this.parts.length > 220) this.parts.splice(0, this.parts.length - 220);
  }

  // ------------------------------------------------------------ helpers

  // Smooth film (the default) moves things on every screen refresh; stop-motion
  // film steps them 24 times a second, like the real thing. Phones read the
  // stepped kind as jumpy, so it's an option now rather than the default.
  tq(now) {
    return this.smooth ? now : q24(now);
  }

  cam(now) {
    if (this.smooth) return this.follow(now);
    const p = this.shotProgress(now);
    const e = 1 - (1 - p) * (1 - p);
    return lerp(this.camFrom, this.camTo, e);
  }

  // Smooth film's camera rides a soft spring towards Slip's column, plus a
  // little creep on towards the next one while the shutter runs, so walking is
  // one even glide rather than a dart and a dead stop every step. The spring
  // keeps its speed from one step into the next, and it's worked out from the
  // time that passed, so a slow frame on a slow phone doesn't make it jump.
  follow(now) {
    const target = this.camTo + (this.creep || 0);
    if (this.camX === undefined) {
      this.camX = target;
      this.camV = 0;
      this.camAt = now;
    }
    const dt = clamp(now - this.camAt, 0, 0.1);
    this.camAt = now;
    if (dt > 0) {
      const w = 2 / CAM_SMOOTH;
      const x = w * dt;
      const ex = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
      const change = this.camX - target;
      const temp = (this.camV + w * change) * dt;
      this.camV = (this.camV - w * temp) * ex;
      this.camX = target + (change + temp) * ex;
      if (Math.abs(this.camX - target) < 0.0005 && Math.abs(this.camV) < 0.01) {
        this.camX = target;
        this.camV = 0;
      }
    }
    return this.camX;
  }

  // whether the camera has (nearly) stopped gliding: the quiet moment to copy
  // the picture into the flipbook, where a hitch can't be seen
  camQuiet() {
    return !this.smooth || Math.abs(this.camV || 0) < 1;
  }

  shotProgress(now) {
    return clamp((this.tq(now) - this.shotT0) / (this.smooth ? SMOOTH_DUR : SHOT_DUR), 0, 1);
  }

  light(now) {
    return blendLight(this.lightFrom, this.lightTo, clamp((now - this.lightT0) / 1.6, 0, 1));
  }

  clayColor(s) {
    return ramp(this.ramp || CLAY_RAMP, s.heat);
  }

  // an iris wipe between slates
  wipe(now) {
    this.wipeT = now;
  }

  // a locked menu row shakes its head
  nudge() {
    this.nudgeT = this.lastNow ?? 0;
  }

  onPerk(s, id, now) {
    this.perkT = now;
    this.perkId = id;
  }

  // the rope whip: a coil of clay lashes out to the next frame and snaps back
  drawWhip(g, cam, now) {
    const w = this.whip;
    if (!w) return;
    const t = (now - w.t0) / 0.34;
    if (t < 0 || t > 1) {
      if (t > 1) this.whip = null;
      return;
    }
    const reach = Math.sin(Math.PI * Math.min(1, t * 1.25));
    const x0 = this.sx(w.from, cam) + 18;
    const y0 = FY - 34;
    const x1 = x0 + (CW + 10) * reach;
    const y1 = FY - (w.hit === 'rope' ? 150 : 56);
    g.save();
    g.lineCap = 'round';
    for (const [lw, col] of [
      [13, 'rgba(60,24,12,0.55)'],
      [9, '#c98d66'],
      [3, 'rgba(255,230,200,0.5)'],
    ]) {
      g.lineWidth = lw;
      g.strokeStyle = col;
      g.beginPath();
      g.moveTo(x0, y0);
      for (let k = 1; k <= 12; k++) {
        const u = k / 12;
        const wave = Math.sin(u * 9 - t * 14) * 9 * (1 - u) * reach;
        g.lineTo(x0 + (x1 - x0) * u, y0 + (y1 - y0) * u * u + wave - (lw === 3 ? 2 : 0));
      }
      g.stroke();
    }
    if (reach > 0.9) {
      // the crack at the tip
      g.strokeStyle = '#fff6d8';
      g.lineWidth = 2;
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * Math.PI * 2 + t;
        g.beginPath();
        g.moveTo(x1 + Math.cos(a) * 8, y1 + Math.sin(a) * 8);
        g.lineTo(x1 + Math.cos(a) * 16, y1 + Math.sin(a) * 16);
        g.stroke();
      }
    }
    g.restore();
  }

  hitAt(x, y) {
    for (let i = this.hits.length - 1; i >= 0; i--) {
      const h = this.hits[i];
      if (x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) return h.id;
    }
    return null;
  }

  sx(wx, cam) {
    return PX + wx - cam * CW;
  }

  // the back wall dressed for each room, made the first time it's needed
  wallFor(room) {
    if (!this.walls[room]) {
      const full = themedWall(this.wallBase, this.tex, room);
      const c = makeCanvas(WALL_W / 2, full.height / 2);
      c.getContext('2d').drawImage(full, 0, 0, WALL_W / 2, full.height / 2);
      this.walls[room] = gradeCanvas(c, WALL_GRADE);
    }
    return this.walls[room];
  }

  // ------------------------------------------------------------ frame

  draw(s, now, ui) {
    const g = this.g;
    const dpr = this.canvas.width / W;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.imageSmoothingEnabled = true;
    const stop = Math.floor(now * 12);
    this.lastNow = now;
    this.heatNow = s.heat;
    this.cond = s.cond;
    this.run = s;
    this.ramp = RAMPS[ui.skin] || CLAY_RAMP;
    this.finish = ui.finish || 'none';
    this.editing = ui.mode === 'editor';
    this.filming = ui.mode === 'leader';
    this.dark = s.cond === 'powercut' && s.alive && (ui.mode === 'play' || ui.mode === 'paused');
    this.hits = [];
    Object.assign(SIG, SIGNALS[ui.palette] || SIGNALS.standard);
    // reduced motion: no gate weave, shake, flicker, light leaks or boil
    this.calm = !!ui.calm;
    this.smooth = ui.film !== 'stop';
    // how much the lamps, the gate and the props wander between frames:
    // a whisper on smooth film, the full stop-motion wobble on stop-motion film
    const wob = this.calm ? 0 : this.smooth ? 0.3 : 1;
    this.wob = wob;
    // and how fast: smooth film lets things settle for a third of a second at a time
    const jit = this.smooth ? Math.floor(now * 3) : stop >> 1;
    this.jit = jit;
    if (ui.mode === 'play' && this.pendingBanner && !this.banner) {
      this.banner = { ...this.pendingBanner, t0: now + 0.1 };
      this.pendingBanner = null;
    }
    // creep on towards the next column while the shutter runs (smooth film only:
    // every shot moves Slip one column on, so the creep never points the wrong way)
    if (ui.mode === 'play') this.creep = this.smooth && !this.calm && s.alive ? CREEP * clamp(ui.shutter || 0, 0, 1) : 0;
    else if (ui.mode !== 'paused') this.creep = 0;
    const cam = this.cam(now);
    const L0 = this.light(now);
    // the studio lamps never sit quite still between frames
    const L = !wob ? L0 : { ...L0, key: [L0.key[0] + (hash(jit, 41) - 0.5) * 0.05 * wob, L0.key[1] + (hash(jit, 42) - 0.5) * 0.04 * wob] };
    this.L = L;
    const heat = s.heat;

    // gate weave + impact shake, both stepped per stop frame
    const weave = (ui.mode === 'play' ? 1.2 : 0.6) * wob;
    if (this.calm) this.shake = 0;
    let ox = (hash(jit, 3) - 0.5) * weave;
    let oy = (hash(jit, 4) - 0.5) * weave;
    if (this.shake > 0.2) {
      if (this.smooth) {
        // a short, soft nudge rather than a rattle, and it fades with time, not frames
        const dt = clamp(now - (this.shakeAt ?? now), 0, 0.1);
        const a = this.shake * 0.45;
        ox += Math.sin(now * 47) * a;
        oy += Math.cos(now * 39) * a * 0.6;
        this.shake *= Math.exp(-dt * 11);
      } else {
        ox += (hash(stop, 5) - 0.5) * this.shake * 2;
        oy += (hash(stop, 6) - 0.5) * this.shake * 2;
        this.shake *= 0.86;
      }
    }
    this.shakeAt = now;
    g.save();
    g.translate(ox, oy);

    this.drawRoom(g, cam, now, stop, L, heat);
    // a side quest has the studio to itself: no bench, nothing on it
    const sideScene = ui.mode === 'side';
    if (!sideScene) this.drawBench(g, s, cam);
    if (!sideScene) this.drawTrack(g, s, cam, now, stop, 'back');
    const slate = ['title', 'shop', 'help', 'notebook', 'editor', 'intro', 'flipbook', 'ghosts', 'letter', 'bonus', 'side', 'sides'].includes(ui.mode) || (ui.mode === 'options' && ui.optFrom !== 'paused');
    this.ghostNow = ui.mode === 'play' || ui.mode === 'paused' ? ui.ghost : null;
    if (!slate && !sideScene && s.caster) this.drawCasterRig(g, s, cam);
    if (!slate && !sideScene && s.gallery) this.drawGalleryShelf(g, s, cam, now, stop);
    // up on the high road, Slip is drawn on the shelf; it eases up and down between them
    const laneTo = s.lane === 'high' ? HIGH : 0;
    if (this.laneY === undefined || slate) this.laneY = laneTo;
    if (this.laneY !== laneTo) {
      const sp = this.shotProgress(now);
      const from = this.laneFrom ?? this.laneY;
      this.laneY = from + (laneTo - from) * (this.smooth ? 1 - Math.pow(1 - sp, 2) : sp < 0.5 ? 0.5 : 1);
      if (sp >= 1) this.laneY = laneTo;
    }
    if (this.laneY) {
      g.save();
      g.translate(0, -this.laneY);
    }
    // a press waiting to be a tap or a hold: Slip gathers itself, so it answers at once
    this.heldP = ui.mode === 'play' && ui.held ? ui.held.p : 0;
    if (!slate) this.drawPlayer(g, s, cam, now, stop, L);
    // M.'s pot, held up on top of Slip on the way to a ware board
    if (!slate && s.kiln?.carry && s.alive) this.drawMaudPot(g, PX - 2, (this.slipTop ?? FY - 60) + 6);
    if (this.laneY) g.restore();
    if (!slate) this.drawGhost(g, s, now, stop);
    if (!slate) this.drawWhip(g, cam, now);
    if (!sideScene) this.drawTrack(g, s, cam, now, stop, 'front');
    if (!slate) this.drawPugmill(g, s, cam, now, stop);
    // oiled and won over, Mungo purrs along behind
    if (!slate && s.boss?.friend && this.pugGap != null) {
      const mx = PX - 44 - this.pugGap * 20;
      const t = this.smooth ? now : stop / 12;
      for (let k = 0; k < 3; k++) {
        const u = (t * 0.6 + k / 3) % 1;
        g.globalAlpha = Math.sin(u * Math.PI) * 0.9;
        heartPath(g, mx - 10 + k * 14 + Math.sin(u * 6 + k) * 6, FY - 170 - u * 60, 7);
        g.fillStyle = '#ff9a8a';
        g.fill();
      }
      g.globalAlpha = 1;
      g.font = `bold 12px ${MONO}`;
      g.textAlign = 'center';
      g.fillStyle = '#d9f08a';
      g.fillText('purr', mx + 4, FY - 158);
      g.textAlign = 'left';
    }
    this.drawParticles(g, cam, now);
    this.drawGrade(g, L);
    // the kiln burns with its own light and Ivo has his own lamp, so they sit
    // over the time-of-day grade rather than under it
    if (!slate) this.drawGreatKiln(g, s, now, stop);
    // the ware boards you fire on stay in front of the golem, signs and all
    if (!slate && s.kiln) this.boardsAgain(g, s, cam, stop);
    if (!slate) this.drawDirector(g, s, now, stop);
    this.drawLabels(g);
    this.drawPops(g, cam, now);
    this.lastAdvice = ui.advice;
    if (ui.advice?.need && (ui.mode === 'play' || ui.mode === 'paused') && s.alive && s.mode !== 'rehearsal') this.drawHint(g, s, cam, now, ui.advice);
    this.drawFore(g, cam, L);
    this.drawPost(g, now, stop, L, heat);
    if (this.dark) this.drawPowerCut(g, stop);
    g.restore();

    this.drawStrips(g, s, now);
    if (ui.mode === 'play' || ui.mode === 'paused' || ui.mode === 'brink') this.drawHud(g, s, now, stop, ui);
    if (ui.mode === 'play') {
      this.drawReshoot(g, now, stop);
      this.drawBack(g, now, stop);
    }
    if (this.banner) this.drawBanner(g, now);
    switch (ui.mode) {
      case 'title':
        this.drawTitle(g, now, stop, ui);
        break;
      case 'over':
        this.drawOver(g, s, now, stop, ui);
        break;
      case 'brink':
        this.drawBrink(g, s, now, stop, ui);
        break;
      case 'paused':
        this.drawPaused(g, now, stop, ui);
        break;
      case 'draft':
        this.drawDraft(g, s, now, stop, ui);
        break;
      case 'shop':
        this.drawShop(g, now, stop, ui);
        break;
      case 'help':
        this.drawHelp(g, now, stop, ui);
        break;
      case 'notebook':
        this.drawNotebook(g, now, stop, ui);
        break;
      case 'editor':
        this.drawEditor(g, s, now, stop, ui);
        break;
      case 'ending':
        this.drawEnding(g, s, now, stop, ui);
        break;
      case 'intro':
        this.drawIntro(g, now, stop, ui);
        break;
      case 'flipbook':
        this.drawFlipbook(g, now, stop, ui);
        break;
      case 'options':
        this.drawPaused(g, now, stop, ui);
        break;
      case 'ghosts':
        this.drawGhostMenu(g, now, stop, ui);
        break;
      case 'branch':
        this.drawBranch(g, now, stop, ui);
        break;
      case 'takes':
        this.drawTakes(g, now, stop, ui);
        break;
      case 'puzzles':
        this.drawPuzzles(g, now, stop, ui);
        break;
      case 'shelf':
        this.drawPieceShelf(g, now, stop, ui);
        break;
      case 'sides':
        this.drawTakes(g, now, stop, ui);
        break;
      case 'side':
        this.drawSide(g, now, stop, ui);
        break;
      case 'letter':
        this.drawLetter(g, now, stop, ui);
        break;
      case 'leader':
        this.drawLeader(g, now, stop, ui);
        break;
      case 'bonus':
        this.drawBonus(g, now, stop, ui);
        break;
    }
    this.drawToasts(g, now, ui.toasts || []);
    this.drawWipe(g, now);
  }

  // ------------------------------------------------------------ room

  drawRoom(g, cam, now, stop, L, heat) {
    // sky (only seen through the windows)
    let gr = g.createLinearGradient(0, STRIP, 0, 300);
    gr.addColorStop(0, L.sky[0]);
    gr.addColorStop(1, L.sky[1]);
    g.fillStyle = gr;
    g.fillRect(0, 0, W, FY);
    if (L.night > 0.2) {
      const r = makeRng(11);
      for (let i = 0; i < 70; i++) {
        const tw = hash(i, stop >> 2) > 0.85 ? 0.3 : 1;
        g.fillStyle = `rgba(255,248,220,${(L.night * 0.8 * tw).toFixed(2)})`;
        g.fillRect(r() * W, STRIP + r() * 260, 1.6, 1.6);
      }
    }
    // a drifting cloud, moved by hand a notch every few frames
    if (L.night < 0.6) {
      // (smooth film lets it drift at an even pace)
      const cx = ((this.smooth ? (now * 12) / 8 : stop >> 3) * 3) % (W + 300) - 150;
      g.fillStyle = 'rgba(255,255,255,0.75)';
      for (let i = 0; i < 4; i++) {
        lumpPath(g, cx + i * 34, 120 + (i % 2) * 10, 34, 20, 40 + i, stop >> 3, 0.1);
        g.fill();
      }
    }

    if (this.cond === 'humid') this.drawRain(g, stop);

    // back wall, slow parallax
    const wallY = STRIP + 4;
    const wx = -((cam * CW * 0.32) % WALL_W);
    const room = this.run && !this.editing ? roomOf(reelOf(this.run.step)) : 'studio';
    const wall = this.wallFor(room);
    g.drawImage(wall, wx, wallY, WALL_W, this.wallH);
    g.drawImage(wall, wx + WALL_W, wallY, WALL_W, this.wallH);

    // kiln glow grows with Slip's heat: the room gets hotter as you do
    const glow = 0.12 + (heat / 100) * 0.6;
    for (const rep of [0, 1]) {
      for (const k of KILNS) {
        const kx = wx + rep * WALL_W + k.x + k.w / 2;
        if (kx < -300 || kx > W + 300) continue;
        const ky = wallY + k.y + 105;
        // the gallery's kiln is covered over: only the cat stays
        if (room === 'gallery') {
          if (this.run) this.drawCat(g, kx, wallY + k.y, this.run, now, stop);
          continue;
        }
        const flick = 0.85 + hash(stop, 9) * 0.3;
        g.save();
        g.globalCompositeOperation = 'lighter';
        gr = g.createRadialGradient(kx, ky, 2, kx, ky, 260);
        gr.addColorStop(0, `rgba(255,140,60,${(glow * flick).toFixed(3)})`);
        gr.addColorStop(0.25, `rgba(255,90,30,${(glow * 0.35).toFixed(3)})`);
        gr.addColorStop(1, 'rgba(255,60,20,0)');
        g.fillStyle = gr;
        g.fillRect(kx - 300, ky - 300, 600, 600);
        g.restore();
        // controller readout tracks your heat
        g.fillStyle = heat > 75 ? '#ff6a4a' : '#ffb25a';
        g.font = `bold 11px ${MONO}`;
        g.fillText(String(Math.round(600 + heat * 6.5)).padStart(4, '0'), kx + 118, ky - 52);
        if (this.run) this.drawCat(g, kx, wallY + k.y, this.run, now, stop);
      }
    }

    // middle distance: the studio floor behind the bench
    const mx = -((cam * CW * 0.62) % MID_W);
    const my = BENCH_BACK - this.midH + 8;
    g.drawImage(this.mid, mx, my, MID_W, this.midH);
    g.drawImage(this.mid, mx + MID_W, my, MID_W, this.midH);
    // a band of shade where the floor recedes, to push it back
    const fog = g.createLinearGradient(0, my, 0, BENCH_BACK);
    fog.addColorStop(0, 'rgba(60,40,40,0.14)');
    fog.addColorStop(1, 'rgba(60,40,40,0.28)');
    g.fillStyle = fog;
    g.fillRect(0, my, W, BENCH_BACK - my);

    // colour grade for the time of day
    g.save();
    g.globalCompositeOperation = 'multiply';
    g.fillStyle = L.tint;
    g.fillRect(0, 0, W, FY + 10);
    g.restore();

    // sunbeams from the windows onto the bench, with dust moved frame by frame
    if (L.shaft > 0.01) {
      g.save();
      g.globalCompositeOperation = 'lighter';
      for (const rep of [0, 1]) {
        for (const win of WINDOWS) {
          const x0 = wx + rep * WALL_W + win.x;
          if (x0 < -500 || x0 > W + 200) continue;
          const y0 = wallY + win.y + win.h;
          const dx = -L.key[0] * 150;
          gr = g.createLinearGradient(0, y0 - win.h, 0, FY);
          // a narrow, bright beam that fades to nothing, so it reads as light
          // falling through the room rather than a pale wash over it
          gr.addColorStop(0, rgb(hex(L.shaftCol), L.shaft * 0.55));
          gr.addColorStop(0.7, rgb(hex(L.shaftCol), L.shaft * 0.12));
          gr.addColorStop(1, rgb(hex(L.shaftCol), 0));
          g.fillStyle = gr;
          g.beginPath();
          g.moveTo(x0, y0 - win.h);
          g.lineTo(x0 + win.w, y0 - win.h);
          g.lineTo(x0 + win.w + dx + 120, FY);
          g.lineTo(x0 + dx - 40, FY);
          g.closePath();
          g.fill();
          for (let i = 0; i < 18; i++) {
            const t = hash(i, 21);
            const yy = y0 - win.h + ((t * 260 + (this.smooth ? now * 6 : stop >> 1) * (1 + (i % 3))) % 260);
            const xx = x0 + hash(i, 22) * win.w + (dx * (yy - y0 + win.h)) / 260;
            g.fillStyle = rgb(hex(L.shaftCol), L.shaft * 2.2);
            g.fillRect(xx, yy, 1.8, 1.8);
          }
        }
      }
      g.restore();
    }

  }

  // The time-of-day grade over the bench and everything on it, and the desk
  // lamp's pool of light once night falls.
  drawGrade(g, L) {
    g.save();
    g.globalCompositeOperation = 'multiply';
    g.globalAlpha = 0.7;
    g.fillStyle = L.tint;
    g.fillRect(0, BENCH_BACK, W, H - BENCH_BACK);
    g.restore();
    // the workshop grade: golden light pooled where Slip works, falling off to
    // warm brown at the edges of the frame, and a little richer colour all over
    // (one cached layer, so it costs a single draw a frame)
    if (!this.gradeLayer) {
      const c = makeCanvas(W / 2, H / 2);
      const cg = c.getContext('2d');
      cg.scale(0.5, 0.5);
      const gr = cg.createRadialGradient(W * 0.36, H * 0.6, 60, W * 0.45, H * 0.55, W * 0.72);
      gr.addColorStop(0, 'rgb(255,244,224)');
      gr.addColorStop(0.42, 'rgb(244,208,166)');
      gr.addColorStop(0.78, 'rgb(186,124,82)');
      gr.addColorStop(1, 'rgb(118,70,46)');
      cg.fillStyle = gr;
      cg.fillRect(0, 0, W, H);
      this.gradeLayer = c;
    }
    g.save();
    g.globalCompositeOperation = 'multiply';
    g.drawImage(this.gradeLayer, 0, 0, W, H);
    // a warm soft-light wash: richer colour and a little more contrast all over
    g.globalCompositeOperation = 'soft-light';
    g.globalAlpha = 0.4;
    g.fillStyle = '#e8955a';
    g.fillRect(0, 0, W, H);
    g.restore();
    // the kiln throws warm light along the bench from the left, more as you heat
    const kh = this.heatNow || 0;
    if (kh > 20) {
      g.save();
      g.globalCompositeOperation = 'lighter';
      const a = ((kh - 20) / 80) * 0.22;
      const gr0 = g.createRadialGradient(-60, FY - 20, 20, -60, FY - 20, 520);
      gr0.addColorStop(0, `rgba(255,120,50,${a.toFixed(3)})`);
      gr0.addColorStop(1, 'rgba(255,90,30,0)');
      g.fillStyle = gr0;
      g.fillRect(0, BENCH_BACK - 160, W, H - BENCH_BACK + 160);
      g.restore();
    }
    // desk lamp at night: darken the room, then a warm pool on the bench
    if (L.lamp > 0.02) {
      g.save();
      g.globalCompositeOperation = 'multiply';
      let gr = g.createRadialGradient(PX + 120, FY - 40, 110, PX + 120, FY - 40, 560);
      gr.addColorStop(0, 'rgba(255,255,255,1)');
      gr.addColorStop(1, rgb(mix('#ffffff', '#1a1630', L.lamp)));
      g.fillStyle = gr;
      g.fillRect(0, 0, W, H);
      g.globalCompositeOperation = 'lighter';
      gr = g.createRadialGradient(PX + 160, FY, 10, PX + 160, FY - 40, 380);
      gr.addColorStop(0, `rgba(255,214,150,${(0.22 * L.lamp).toFixed(3)})`);
      gr.addColorStop(1, 'rgba(255,200,140,0)');
      g.fillStyle = gr;
      g.fillRect(0, 0, W, H);
      g.restore();
    }
  }

  // ------------------------------------------------------------ bench

  drawBench(g, s, cam) {
    const first = Math.floor(cam) - 3;
    const last = Math.ceil(cam) + 9;
    // canvas-covered wedging bench, one frame of travel at a time, each drawn
    // once and kept: top face, the wooden front, and the chalk tick
    for (let i = first; i <= last; i++) {
      const col = column(s, Math.max(0, i));
      const x = this.sx(i * CW - CW / 2, cam);
      if (col.tile === T.GAP) {
        const prevGap = column(s, Math.max(0, i - 1)).tile === T.GAP;
        const nextGap = column(s, i + 1).tile === T.GAP;
        this.tile(g, `gap:${i}:${prevGap}:${nextGap}`, x, BENCH_BACK, CW, H - BENCH_BACK, (cg) => benchGap(cg, i, prevGap, nextGap));
        continue;
      }
      this.tile(g, `bench:${i}`, x - 1, BENCH_BACK, CW + 2, BENCH_BOTTOM - BENCH_BACK, (cg) => benchColumn(cg, i));
      // what Slip left behind on this frame of bench
      const mark = this.smears.get(i);
      if (mark) this.drawSmear(g, mark, x + CW / 2, i);
    }
    // under-bench shadow
    const gr = g.createLinearGradient(0, BENCH_BOTTOM, 0, H);
    gr.addColorStop(0, 'rgba(20,10,15,0.9)');
    gr.addColorStop(1, 'rgba(10,5,10,1)');
    g.fillStyle = gr;
    g.fillRect(0, BENCH_BOTTOM, W, H - BENCH_BOTTOM);
  }

  drawSmear(g, m, cx, i) {
    const y = BENCH_BACK + 15;
    g.save();
    if (m.kind === 'smear') {
      // soft clay drags a streak behind it
      g.fillStyle = rgb(m.color, 0.32);
      lumpPath(g, cx - 18, y, m.form === 'flat' ? 40 : 26, 4, i, 0, 0.25);
      g.fill();
      g.fillStyle = rgb(shade(m.color, 0.3), 0.25);
      g.fillRect(cx - 34, y - 2, 30, 1.5);
    } else if (m.kind === 'slip') {
      g.fillStyle = 'rgba(120,70,50,0.35)';
      lumpPath(g, cx - 14, y, 34, 5, i + 3, 0, 0.3);
      g.fill();
      g.fillStyle = 'rgba(255,240,225,0.35)';
      g.fillRect(cx - 20, y - 2, 12, 1.5);
    } else if (m.kind === 'dust') {
      for (let k = 0; k < 7; k++) {
        g.fillStyle = rgb(shade(m.color, 0.2), 0.6);
        g.fillRect(cx - 30 + hash(i, k) * 50, y - 3 + hash(k, i) * 7, 2, 2);
      }
    } else if (m.kind === 'stamp') {
      // the press left its spiral in the canvas
      g.strokeStyle = rgb(shade(hex('#2f8f88'), -0.3), 0.45);
      g.lineWidth = 1.5;
      g.beginPath();
      for (let a = 0; a < TAU * 2; a += 0.25) {
        const r = 1 + a * 2.4;
        const xx = cx + Math.cos(a) * r;
        const yy = y + Math.sin(a) * r * 0.25;
        a === 0 ? g.moveTo(xx, yy) : g.lineTo(xx, yy);
      }
      g.stroke();
    }
    g.restore();
  }

  // ------------------------------------------------------------ hazards

  drawTrack(g, s, cam, now, stop, layer) {
    // a rope's beam reaches three frames on, so look a little further back
    const first = Math.floor(cam) - 4;
    const last = Math.ceil(cam) + 9;
    const p = this.shotProgress(now);
    for (let i = Math.max(1, first); i <= last; i++) {
      const col = column(s, i);
      const cx = this.sx(i * CW, cam);
      const ph = phaseAt(col, s.step);
      const prevPh = phaseAt(col, s.step - 1);
      const nextPh = phaseAt(col, s.step + 1);
      const isNext = i === s.pos + 1;
      // stop-motion boil: every prop is a hair out of place each time it's set down again
      const jx = (hash(i, this.jit, 3) - 0.5) * 1.4 * this.wob;
      const jy = (hash(i, this.jit, 4) - 0.5) * 0.9 * this.wob;
      g.save();
      g.translate(jx, jy);
      if (layer === 'back') {
        if (!this.editing && !this.filming) this.drawLabel(g, s, col, cx, i);
        if (col.tile === T.PUDDLE) this.drawPuddle(g, cx, i, stop, i === s.pos);
        if (col.tile === T.WHEEL) this.drawWheel(g, cx, i, ph, nextPh, p, stop);
        if (col.tile === T.BOARD) this.drawBoard(g, s, cx, i, stop);
        if (col.tile === T.PLATE) this.drawPlate(g, cx, i, stop);
        if (col.tile === T.VENT) this.drawVentBase(g, cx, i, ph, stop);
        if (col.tile === T.PRESS) this.drawPressRig(g, cx, i, ph, nextPh, stop);
        if (col.tile === T.WIRE) this.drawWirePosts(g, cx, i);
        if (col.tile === T.TRIM) this.drawTrimRig(g, cx, i, ph, nextPh);
        if (col.tile === T.POLE) this.drawPole(g, cx, i);
        if (col.tile === T.ROPE) this.drawRopeRig(g, s, cx, i, now);
        if (col.tile === T.VAT) this.drawVat(g, cx, i, stop);
        if (col.tile === T.SPOT) this.drawSpot(g, cx, i, stop, i === s.pos);
        if (col.fall && s.gallery && !s.gallery.steady && (i > s.pos || (i === s.pos && p < 1))) this.drawFallShadow(g, cx, i - s.pos, stop);
        if (col.tile === T.SLOT) this.drawSlotPiers(g, cx, i);
        if (col.tile === T.BEETLE && !col.dead && !col.fled) this.drawMeetMark(g, s, i, cx);
        if (col.cue) this.drawCue(g, s, col, cx, i, stop);
        if (col.item) this.drawItem(g, s, col, cx, i, stop);
        if (col.keep && s.story) this.drawKeepOnBench(g, cx, i, stop);
        if (col.kind && s.kindWays) this.drawKind(g, s, col, cx, i, stop);
        if (col.hTile || column(s, i + 1).hStart) this.drawRoad(g, s, col, cx, i, stop);
        if (isNext && s.alive) this.drawNextMarker(g, cx, stop);
      } else {
        if (col.tile === T.PRESS) this.drawPress(g, cx, i, ph, prevPh, nextPh, p, stop);
        if (col.tile === T.WIRE) this.drawWire(g, cx, i, stop);
        if (col.tile === T.VENT) this.drawFlame(g, cx, i, ph, nextPh, stop);
        if (col.tile === T.TRIM) this.drawTrim(g, cx, i, ph, prevPh, nextPh, p);
        if (col.tile === T.SLOT) this.drawSlot(g, cx, i);
        if (col.hTile === T.WIRE) {
          g.save();
          g.translate(0, -HIGH);
          this.drawWire(g, cx, i, stop);
          g.restore();
        }
        if ((col.mould || (col.kind === 'blank' && s.kindWays)) && s.caster && i >= s.pos - 1 && i <= s.pos + 6) this.drawMould(g, s, col, cx, i, p, stop);
        // the pot keeps falling until it meets Slip, rather than vanishing as the shot fires
        if (col.fall && s.gallery && !s.gallery.steady && i <= s.pos + 2 && (i > s.pos || (i === s.pos && p < 1))) this.drawFallingPot(g, cx, i - s.pos, i, p);
      }
      g.restore();
    }
    // beetles walk in from further out than the bench draws, so they get their own pass
    if (layer === 'back') {
      for (let i = Math.max(1, first); i <= last; i++) {
        const col = column(s, i);
        if (col.tile === T.BEETLE) this.drawBeetle(g, s, col, i, cam, stop);
      }
    }
  }

  // Chalk notes under the first of each thing on the bench, for the first
  // couple of takes, so new hazards explain themselves.
  drawLabel(g, s, col, cx, i) {
    let kind = col.tile;
    if (kind === T.FLOOR) kind = col.item === 'glaze' || col.item === 'sponge' || col.item === 'heart' ? col.item : col.keep && s.story ? 'keep' : null;
    if (kind === T.GAP && column(s, i + 1).tile === T.GAP) kind = 'gap2';
    if (kind === T.GAP && column(s, i - 1).tile === T.GAP) return;
    if (kind === T.GAP && column(s, i - 1).tile === T.ROPE) return; // the rope's own note says it
    if (!kind || !LABELS[kind]) return;
    if (!this.labels.has(kind)) {
      if (i <= s.pos) return;
      if ((View.seen[kind] || 0) >= 2) {
        this.labels.set(kind, null);
        return;
      }
      // two rows of notes; a note with no room waits for the next one of its kind
      const near = [...this.labelRows.entries()].filter(([c]) => Math.abs(c - i) <= 3).map(([, r]) => r);
      // (in a finale the second row is left for the LAST STRETCH line)
      const rows = s.boss || s.director || s.kiln || s.caster || s.gallery ? [0] : [0, 1];
      const row = rows.find((r) => !near.includes(r));
      if (row === undefined) return;
      View.seen[kind] = (View.seen[kind] || 0) + 1;
      this.labels.set(kind, i);
      this.labelRows.set(i, row);
    }
    if (this.labels.get(kind) !== i) return;
    const y = BENCH_FRONT + 30 + this.labelRows.get(i) * 24;
    // drawn later, over the time-of-day grade, so the chalk stays readable at night
    this.pendingLabels.push({ text: LABELS[kind], cx, y });
  }

  drawLabels(g) {
    for (const { text, cx, y } of this.pendingLabels) this.drawLabelAt(g, text, cx, y);
    this.pendingLabels = [];
  }

  drawLabelAt(g, text, cx, y) {
    g.save();
    g.font = `bold 13px ${CHALK}`;
    g.textAlign = 'center';
    const w = g.measureText(text).width + 16;
    g.fillStyle = 'rgba(30,20,20,0.5)';
    g.fillRect(cx - w / 2, y, w, 20);
    g.fillStyle = 'rgba(255,248,230,0.92)';
    g.fillText(text, cx, y + 15);
    g.strokeStyle = 'rgba(255,248,230,0.6)';
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(cx, y);
    g.lineTo(cx, BENCH_FRONT + 22);
    g.stroke();
    g.restore();
  }

  drawPuddle(g, cx, i, stop, onIt) {
    // a spill of slip: liquid clay, glossy, with the window caught in it
    const y = BENCH_BACK + 14;
    const base = hex('#9c5f45');
    g.save();
    lumpPath(g, cx, y, 44, 9, i * 13, 0, 0.12);
    g.fillStyle = rgb(shade(base, -0.25));
    g.fill();
    lumpPath(g, cx - 2, y - 1, 40, 7.5, i * 13, 0, 0.1);
    let gr = g.createLinearGradient(cx - 40, y - 8, cx + 40, y + 8);
    gr.addColorStop(0, rgb(shade(base, 0.15)));
    gr.addColorStop(1, rgb(shade(base, -0.1)));
    g.fillStyle = gr;
    g.fill();
    g.clip();
    // reflection of the window light
    const L = this.L;
    g.fillStyle = rgb(hex(L.shaftCol), 0.35 + L.shaft);
    g.fillRect(cx + 6 - L.key[0] * 10, y - 6, 16, 3);
    g.fillRect(cx + 26 - L.key[0] * 10, y - 6, 5, 3);
    // ripples step outward every other frame, bigger when Slip is in it
    const k = (stop >> 1) % 3;
    g.strokeStyle = 'rgba(255,230,210,0.35)';
    g.lineWidth = 1.2;
    for (let r = 0; r < (onIt ? 3 : 1); r++) {
      const rr = 8 + ((k + r) % 3) * 12;
      g.beginPath();
      g.ellipse(cx - 6 + hash(i, 3) * 12, y, rr, rr * 0.22, 0, 0, TAU);
      g.stroke();
    }
    g.restore();
    // a few bubbles
    g.fillStyle = 'rgba(255,235,220,0.55)';
    for (let k2 = 0; k2 < 3; k2++) {
      if (hash(i, k2, stop >> 2) > 0.6) g.fillRect(cx - 30 + hash(i, k2) * 60, y - 2 + hash(k2, i) * 4, 2.2, 2.2);
    }
  }

  drawWheel(g, cx, i, ph, nextPh, p, stop) {
    // a banding wheel: cast-iron foot, a heavy turntable on top
    const spin = wheelSpinning(ph);
    const y = FY - 6;
    castShadow(g, cx, FY, 40, 20, this.L.key, 0.3);
    g.fillStyle = '#3b3d44';
    g.beginPath();
    g.ellipse(cx, FY - 1, 30, 7, 0, 0, TAU);
    g.fill();
    g.fillRect(cx - 7, y, 14, FY - y);
    g.fillStyle = '#4c4f57';
    g.fillRect(cx - 46, y, 92, 6);
    g.beginPath();
    g.ellipse(cx, y + 6, 46, 9, 0, 0, Math.PI);
    g.fill();
    g.beginPath();
    g.ellipse(cx, y, 46, 9, 0, 0, TAU);
    clayFill(g, this.tex, cx, y, 46, 9, '#6d7179', { wet: 0.6, texAlpha: 0.08, seed: i, light: this.L.key });
    // clay trimmings stuck to the plate, rotated a notch each frame when it spins
    const turn = spin ? stop * 0.9 : (i * 1.7) % TAU;
    for (let k = 0; k < 5; k++) {
      const a = turn + k * 1.26;
      const xx = cx + Math.cos(a) * 30;
      const yy = y + Math.sin(a) * 6;
      g.fillStyle = Math.sin(a) > 0 ? 'rgba(170,100,70,0.95)' : 'rgba(120,70,50,0.7)';
      g.beginPath();
      g.ellipse(xx, yy, 5, 1.8, 0, 0, TAU);
      g.fill();
    }
    if (spin) {
      // stepped speed lines, a different set each stop frame
      g.strokeStyle = 'rgba(255,250,235,0.65)';
      g.lineWidth = 2;
      for (let k = 0; k < 3; k++) {
        const a0 = stop * 0.7 + k * 2.1;
        g.beginPath();
        g.ellipse(cx, y, 54, 12, 0, a0, a0 + 0.9);
        g.stroke();
      }
      g.fillStyle = 'rgba(255,240,180,0.9)';
      g.font = `bold 14px ${CHALK}`;
      g.textAlign = 'center';
      g.fillText('spin!', cx, y - 18 - (stop % 2) * 2);
      g.textAlign = 'left';
    } else if (wheelSpinning(nextPh) && !this.dark) {
      // onion skin: the speed lines it will have next frame
      g.save();
      g.globalAlpha = 0.45;
      g.strokeStyle = '#6fe0ff';
      g.setLineDash([5, 4]);
      g.lineWidth = 2;
      g.beginPath();
      g.ellipse(cx, y, 54, 12, 0, 0, TAU);
      g.stroke();
      g.restore();
    }
    // four pose pips on the foot, like the press
    for (let k = 0; k < 4; k++) {
      g.fillStyle = k === ph ? (k >= 2 ? SIG.warn : SIG.safe) : 'rgba(255,255,255,0.18)';
      g.fillRect(cx - 15 + k * 8, FY - 4, 5, 3);
    }
  }

  boardsAgain(g, s, cam, stop) {
    for (let i = Math.max(1, Math.floor(cam) - 2); i <= Math.ceil(cam) + 9; i++) {
      const cx = this.sx(i * CW, cam);
      if (cx < W - 320 || column(s, i).tile !== T.BOARD) continue;
      this.drawBoard(g, s, cx, i, stop, true);
    }
  }

  drawBoard(g, s, cx, i, stop, again = false) {
    // a ware board laid across the bench, with the kiln's blessing chalked on it
    const y = BENCH_BACK + 4;
    if (!again) castShadow(g, cx, FY, 52, 12, this.L.key, 0.25);
    g.fillStyle = '#6b4630';
    g.fillRect(cx - 50, y + 6, 100, 14);
    let gr = g.createLinearGradient(0, y - 2, 0, y + 8);
    gr.addColorStop(0, '#c9a27a');
    gr.addColorStop(1, '#a37b57');
    g.fillStyle = gr;
    g.fillRect(cx - 52, y - 2, 104, 10);
    g.strokeStyle = 'rgba(90,55,35,0.35)';
    g.lineWidth = 1;
    for (let k = 0; k < 3; k++) {
      g.beginPath();
      g.moveTo(cx - 50, y + 1 + k * 3);
      g.bezierCurveTo(cx - 10, y + 3 + k * 3, cx + 10, y - 1 + k * 3, cx + 50, y + 1 + k * 3);
      g.stroke();
    }
    // a pot fired here stays on the board
    const potHere = this.boardPots.get(i);
    if (potHere) {
      castShadow(g, cx + 30, y + 2, 10, 30, this.L.key, 0.35);
      firedPot(g, this.tex, cx + 30, y + 2, 34, 24, potHere.color, potHere.glazed, i);
    } else if (i > s.pos) {
      // what a pot would be worth right now, in chalk on a little stand-up card
      const t = tierOf(s.heat);
      const val = potValue(t, s.glaze, reelOf(s.step));
      const pulse = (stop >> 2) % 2;
      g.fillStyle = 'rgba(40,28,26,0.85)';
      roundRect(g, cx - 54, FY - 118, 108, 58, 6);
      g.textAlign = 'center';
      g.font = `bold 12px ${CHALK}`;
      g.fillStyle = 'rgba(255,248,230,0.85)';
      g.fillText('WARE BOARD', cx, FY - 101);
      g.font = `bold 15px ${CHALK}`;
      g.fillStyle = t === 0 ? '#7fd3ff' : pulse ? '#ffe27a' : '#ffd08a';
      g.fillText(t === 0 ? 'too wet' : `fire  +${val}`, cx, FY - 84);
      g.font = `11px ${CHALK}`;
      g.fillStyle = 'rgba(255,248,230,0.7)';
      g.fillText(t === 0 ? 'heat up first' : s.kiln ? '▼ flat, into the kiln' : '▼ flat, costs 1 clay', cx, FY - 68);
      g.textAlign = 'left';
      g.strokeStyle = 'rgba(60,40,30,0.9)';
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(cx, FY - 60);
      g.lineTo(cx, y);
      g.stroke();
      // a dashed chalk pot outline where the pot will go
      g.save();
      g.strokeStyle = 'rgba(255,248,230,0.45)';
      g.setLineDash([3, 3]);
      g.lineWidth = 1.5;
      g.beginPath();
      g.moveTo(cx + 22, y + 1);
      g.bezierCurveTo(cx + 14, y - 14, cx + 20, y - 26, cx + 26, y - 32);
      g.lineTo(cx + 34, y - 32);
      g.bezierCurveTo(cx + 40, y - 26, cx + 46, y - 14, cx + 38, y + 1);
      g.stroke();
      g.restore();
    }
  }

  drawNextMarker(g, cx, stop) {
    // chalk bracket on the bench: "this is the next frame"
    g.strokeStyle = 'rgba(255,255,240,0.5)';
    g.lineWidth = 2;
    const y = BENCH_BACK + 4;
    const w = CW / 2 - 8 + (stop % 2);
    g.beginPath();
    g.moveTo(cx - w, y + 6);
    g.lineTo(cx - w, y);
    g.lineTo(cx - w + 10, y);
    g.moveTo(cx + w, y + 6);
    g.lineTo(cx + w, y);
    g.lineTo(cx + w - 10, y);
    g.stroke();
  }

  drawPlate(g, cx, i, stop) {
    const y = FY - 2;
    contact(g, cx, y + 4, 46, 0.4);
    g.fillStyle = '#6f7177';
    g.beginPath();
    g.ellipse(cx, y, 42, 11, 0, 0, TAU);
    g.fill();
    g.fillStyle = '#4a4b50';
    g.fillRect(cx - 42, y, 84, 7);
    g.beginPath();
    g.ellipse(cx, y + 7, 42, 11, 0, 0, Math.PI);
    g.fill();
    // glowing coils, pulsing on twos
    const pulse = 0.75 + hash(stop >> 1, i) * 0.25;
    for (let k = 3; k >= 1; k--) {
      g.strokeStyle = `rgba(255,${80 + k * 30},40,${(0.9 * pulse).toFixed(2)})`;
      g.lineWidth = 3;
      g.beginPath();
      g.ellipse(cx, y, k * 11, k * 2.8, 0, 0, TAU);
      g.stroke();
    }
    g.save();
    g.globalCompositeOperation = 'lighter';
    const gr = g.createRadialGradient(cx, y, 0, cx, y - 10, 70);
    gr.addColorStop(0, `rgba(255,110,40,${(0.45 * pulse).toFixed(2)})`);
    gr.addColorStop(1, 'rgba(255,80,20,0)');
    g.fillStyle = gr;
    g.fillRect(cx - 80, y - 80, 160, 100);
    g.restore();
    // heat shimmer: wavy lines that step every other frame
    g.strokeStyle = 'rgba(255,220,180,0.35)';
    g.lineWidth = 2;
    for (let k = -1; k <= 1; k++) {
      g.beginPath();
      for (let t = 0; t <= 1; t += 0.1) {
        const yy = y - 14 - t * 60;
        const xx = cx + k * 18 + Math.sin(t * 9 + (stop >> 1) + k) * 5;
        t === 0 ? g.moveTo(xx, yy) : g.lineTo(xx, yy);
      }
      g.stroke();
    }
  }

  drawWirePosts(g, cx, i) {
    for (const side of [-1, 1]) {
      const x = cx + side * 40;
      castShadow(g, x, FY, 8, 76, this.L.key, 0.28);
      contact(g, x, FY, 14, 0.35);
      g.beginPath();
      g.rect(x - 6, FY - 70, 12, 70);
      clayFill(g, this.tex, x, FY - 35, 6, 35, '#7a4b30', { wet: 0, texAlpha: 0.15, seed: i * 2 + side, light: this.L.key });
      // toggle handle on top
      lump(g, this.tex, x, FY - 76, 9, 7, '#b88a5a', i + side, 0, { wet: 0, light: this.L.key });
    }
  }

  // a dipping vat sunk into the bench, brimming with glaze
  drawVat(g, cx, i, stop) {
    const y = BENCH_BACK + 12;
    const col = ['#2f8f88', '#4b6cb7', '#c25b8a', '#e9b53c'][i % 4];
    g.fillStyle = '#5b4a40';
    g.beginPath();
    g.ellipse(cx, y, 46, 13, 0, 0, TAU);
    g.fill();
    g.fillStyle = col;
    g.beginPath();
    g.ellipse(cx, y + 1, 40, 10, 0, 0, TAU);
    g.fill();
    // the window caught in the glaze, and a slow bubble on fours
    g.fillStyle = 'rgba(255,255,255,0.35)';
    g.fillRect(cx - 18, y - 4, 16, 2);
    const k = (stop >> 2) % 4;
    g.strokeStyle = 'rgba(255,255,255,0.5)';
    g.lineWidth = 1.2;
    g.beginPath();
    g.arc(cx + 10 - k * 4, y + 2, 2 + k, 0, TAU);
    g.stroke();
    // a ladle hooked on the rim
    g.strokeStyle = '#8a6a50';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(cx + 36, y - 2);
    g.lineTo(cx + 48, y - 26);
    g.stroke();
  }

  // a gallery spotlight: a cone from above and a pool of light on the bench
  drawSpot(g, cx, i, stop, on) {
    g.save();
    g.globalCompositeOperation = 'lighter';
    const gr = g.createLinearGradient(0, STRIP, 0, FY);
    gr.addColorStop(0, 'rgba(255,236,180,0.02)');
    gr.addColorStop(1, `rgba(255,236,180,${on ? 0.28 : 0.16})`);
    g.fillStyle = gr;
    g.beginPath();
    g.moveTo(cx - 10, STRIP);
    g.lineTo(cx + 10, STRIP);
    g.lineTo(cx + 50, FY);
    g.lineTo(cx - 50, FY);
    g.closePath();
    g.fill();
    g.fillStyle = `rgba(255,240,200,${on ? 0.5 : 0.3})`;
    g.beginPath();
    g.ellipse(cx, FY - 2, 50, 9, 0, 0, TAU);
    g.fill();
    g.restore();
    // a star chalked in the pool
    g.fillStyle = 'rgba(255,248,230,0.6)';
    g.font = `bold 14px ${ROUND}`;
    g.textAlign = 'center';
    g.fillText('★', cx, FY + 4);
    g.textAlign = 'left';
  }

  // The slip-caster's plaster mould: a slab hanging over the bench with a
  // shape cut through it. It lowers the frame before it comes down.
  drawMould(g, s, col, cx, i, p, stop) {
    const ahead = i - s.pos;
    const down = ahead <= 0 ? 1 : ahead === 1 ? 0.45 : 0;
    const top = STRIP + 6;
    const plateH = 70;
    const y = top + down * 150;
    g.save();
    g.globalAlpha = ahead <= 0 ? 0.55 : 1;
    // steel cables from a trolley on the gantry
    g.strokeStyle = 'rgba(40,44,52,0.85)';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(cx - 34, STRIP + 16);
    g.lineTo(cx - 34, y + 6);
    g.moveTo(cx + 34, STRIP + 16);
    g.lineTo(cx + 34, y + 6);
    g.stroke();
    g.fillStyle = '#3a4048';
    g.fillRect(cx - 42, STRIP + 10, 84, 9);
    g.fillStyle = '#1e2228';
    for (const wx of [cx - 30, cx + 30]) {
      g.beginPath();
      g.arc(wx, STRIP + 10, 4, 0, TAU);
      g.fill();
    }
    // the plaster mould, drawn once for each shape: two halves keyed together,
    // strapped with steel, its cavity cut to the shape it asks for
    const shape = col.mould || 'blank';
    this.tile(g, `mould|${shape}`, cx - 48, y - 4, 96, plateH + 12, (cg) => {
      const ox = 48;
      const oy = 4;
      const gr = cg.createLinearGradient(0, oy, 0, oy + plateH);
      gr.addColorStop(0, '#fbf7ee');
      gr.addColorStop(0.6, '#e8e1d2');
      gr.addColorStop(1, '#c9c0ae');
      cg.fillStyle = 'rgba(0,0,0,0.25)';
      roundRect(cg, ox - 42, oy + 4, 88, plateH, 7);
      cg.fillStyle = gr;
      roundRect(cg, ox - 44, oy, 88, plateH, 7);
      // the seam between the two halves, and the keys that line them up
      cg.strokeStyle = 'rgba(120,108,92,0.7)';
      cg.lineWidth = 1.2;
      cg.beginPath();
      cg.moveTo(ox - 44, oy + plateH * 0.5);
      cg.lineTo(ox + 44, oy + plateH * 0.5);
      cg.stroke();
      for (const kx of [ox - 34, ox + 34]) {
        cg.fillStyle = 'rgba(150,138,120,0.6)';
        cg.beginPath();
        cg.arc(kx, oy + plateH * 0.5, 3, 0, TAU);
        cg.fill();
      }
      // a lit top edge
      cg.fillStyle = 'rgba(255,255,255,0.7)';
      cg.fillRect(ox - 40, oy + 1, 80, 1.5);
      // the cavity, shaded so it reads as a hollow
      const my = oy + plateH / 2;
      cg.beginPath();
      if (shape === 'ball') cg.arc(ox, my, 18, 0, TAU);
      else if (shape === 'flat') cg.ellipse(ox, my + 8, 34, 9, 0, 0, TAU);
      else if (shape === 'coil') cg.ellipse(ox, my + 12, 40, 6, 0, 0, TAU);
      else if (shape === 'blank') cg.rect(ox - 30, my + 12, 60, 3); // nothing cut in it yet: only a scored line
      else for (let k = 0; k < 3; k++) cg.ellipse(ox, my + 16 - k * 14, 14, 6, 0, 0, TAU);
      const cv = cg.createLinearGradient(0, my - 20, 0, my + 20);
      cv.addColorStop(0, '#1e1816');
      cv.addColorStop(1, '#4a3e38');
      cg.fillStyle = cv;
      cg.fill();
      // steel straps
      for (const sy of [oy + 3, oy + plateH - 9]) {
        cg.fillStyle = '#4a525a';
        cg.fillRect(ox - 46, sy, 92, 5);
        cg.fillStyle = 'rgba(230,236,240,0.45)';
        cg.fillRect(ox - 46, sy, 92, 1);
        cg.fillStyle = '#2a3036';
        cg.fillRect(ox + 30, sy - 1, 8, 7);
      }
      // its name chalked on the plaster, for anyone who can't read the shape
      cg.fillStyle = '#5a5048';
      cg.font = `bold 10px ${MONO}`;
      cg.textAlign = 'center';
      cg.fillText(shape === 'spring' ? 'LEAP' : shape.toUpperCase(), ox, oy + 14);
      if (shape === 'blank') {
        cg.fillStyle = '#8a7a68';
        cg.font = `bold 26px ${ROUND}`;
        cg.fillText('?', ox, oy + plateH / 2 + 8);
      }
    });
    // a drip of slip from the pour hole
    if (!this.calm && ahead >= 1) {
      const dl = 4 + ((this.smooth ? Math.floor(this.lastNow * 4) : stop >> 1) % 4) * 3;
      g.fillStyle = 'rgba(236,226,206,0.95)';
      g.beginPath();
      g.moveTo(cx - 3, y + plateH);
      g.quadraticCurveTo(cx - 3, y + plateH + dl, cx, y + plateH + dl + 3);
      g.quadraticCurveTo(cx + 3, y + plateH + dl, cx + 3, y + plateH);
      g.fill();
    }
    g.restore();
    // the frame before it drops: a warning on the bench
    if (ahead === 1 && !this.dark) {
      g.fillStyle = (stop >> 1) % 2 ? SIG.warn : 'rgba(255,255,255,0.4)';
      g.font = `bold 12px ${MONO}`;
      g.textAlign = 'center';
      g.fillText(col.mould ? 'MOULD' : 'BLANK MOULD', cx, BENCH_FRONT + 20);
      g.textAlign = 'left';
    }
  }

  // The slip-caster's gantry: a riveted steel beam along the top of the frame
  // that its moulds run on, scrolling with the bench.
  drawCasterRig(g, s, cam) {
    const first = Math.floor(cam) - 3;
    const last = Math.ceil(cam) + 9;
    for (let i = first; i <= last; i++) {
      const x = this.sx(i * CW - CW / 2, cam);
      this.tile(g, `caster|beam|${i & 1}`, x - 1, STRIP - 2, CW + 2, 22, (cg) => {
        const gr = cg.createLinearGradient(0, 0, 0, 20);
        gr.addColorStop(0, '#6a727a');
        gr.addColorStop(0.3, '#9aa3aa');
        gr.addColorStop(0.55, '#4a5258');
        gr.addColorStop(1, '#2a3036');
        cg.fillStyle = gr;
        cg.fillRect(0, 2, CW + 2, 18);
        cg.fillStyle = 'rgba(0,0,0,0.35)';
        cg.fillRect(0, 9, CW + 2, 3);
        for (const rx of [12, 48, 84]) {
          cg.fillStyle = '#1e2328';
          cg.beginPath();
          cg.arc(rx, 5.5, 2, 0, TAU);
          cg.arc(rx, 16, 2, 0, TAU);
          cg.fill();
          cg.fillStyle = 'rgba(230,236,240,0.7)';
          cg.fillRect(rx - 1.2, 4.2, 1, 1);
          cg.fillRect(rx - 1.2, 14.7, 1, 1);
        }
        if ((i & 1) === 0) {
          cg.fillStyle = 'rgba(255,214,90,0.85)';
          for (let k = 0; k < 4; k++) {
            cg.beginPath();
            cg.moveTo(56 + k * 9, 12);
            cg.lineTo(61 + k * 9, 12);
            cg.lineTo(58 + k * 9, 19);
            cg.lineTo(53 + k * 9, 19);
            cg.closePath();
            cg.fill();
          }
        }
      });
    }
  }

  // Opening night: the owners' shelves run along the top of the frame, full of
  // fifty years of M.'s pots. A pot that's going to fall teeters on the edge
  // for a few frames first, then the bench shows where it will land.
  drawGalleryShelf(g, s, cam, now, stop) {
    const first = Math.floor(cam) - 3;
    const last = Math.ceil(cam) + 9;
    const y = STRIP + 66;
    const steady = !!s.gallery?.steady;
    const wob = this.calm || steady ? 0 : this.smooth ? Math.sin(now * 2.2) * 0.6 : ((stop >> 3) % 2) * 0.6;
    g.save();
    g.translate(0, wob);
    for (let i = first; i <= last; i++) {
      const x = this.sx(i * CW - CW / 2, cam);
      this.tile(g, `gallery|shelf|${(i % 3 + 3) % 3}`, x - 1, y - 40, CW + 2, 62, (cg) => {
        const v = (i % 3 + 3) % 3;
        // a bisque pot or two standing quietly at the back of the shelf
        const r = makeRng(400 + v);
        for (let k = 0; k < 1 + (v === 1 ? 1 : 0); k++) {
          const px = 22 + k * 46 + r() * 8;
          firedPot(cg, this.tex, px, 40, 22 + r() * 10, 16 + r() * 6, '#d8c2a2', false, 400 + v * 7 + k);
        }
        // the plank, cheap pine, put up in an afternoon
        const gr = cg.createLinearGradient(0, 40, 0, 52);
        gr.addColorStop(0, '#e2c08a');
        gr.addColorStop(1, '#a8804e');
        cg.fillStyle = gr;
        cg.fillRect(0, 40, CW + 2, 10);
        cg.fillStyle = 'rgba(60,30,10,0.35)';
        cg.fillRect(0, 50, CW + 2, 3);
        cg.fillStyle = 'rgba(255,240,210,0.4)';
        cg.fillRect(0, 40, CW + 2, 1.2);
        // a thin bracket every third frame
        if (v === 0) {
          cg.strokeStyle = '#3a3a40';
          cg.lineWidth = 2.5;
          cg.beginPath();
          cg.moveTo(30, 50);
          cg.lineTo(30, 61);
          cg.moveTo(30, 50);
          cg.lineTo(44, 60);
          cg.stroke();
        }
      });
      const col = column(s, Math.max(0, i));
      const ahead = i - s.pos;
      if (col.fall && ahead >= 3 && ahead <= 7) {
        // the pot that will fall, teetering on the front edge
        // (once the shelves are shimmed, it stays put)
        const tilt = steady ? 0 : (ahead <= 4 ? 0.26 : 0.1) * (this.calm ? 0.4 : 1) * (this.smooth ? Math.sin(now * 7 + i) : (stop >> 1) % 2 ? 1 : -1);
        g.save();
        g.translate(x + CW / 2, y);
        g.rotate(tilt);
        firedPot(g, this.tex, 0, 0, 30, 22, ['#2f8f88', '#e9b53c', '#4b6cb7', '#c25b8a'][((i % 4) + 4) % 4], true, i);
        g.restore();
      }
    }
    g.restore();
  }

  // the gallery: a shadow grows on the bench where a pot is about to land
  drawFallShadow(g, cx, ahead, stop) {
    if (ahead > 4) return;
    const size = [1, 0.8, 0.55, 0.35, 0.2][ahead];
    g.fillStyle = `rgba(20,10,10,${(0.2 + size * 0.35).toFixed(2)})`;
    g.beginPath();
    g.ellipse(cx, FY - 1, 34 * size + 6, 7 * size + 2, 0, 0, TAU);
    g.fill();
    if (ahead === 1 && !this.dark) {
      g.fillStyle = (stop >> 1) % 2 ? SIG.warn : 'rgba(255,255,255,0.4)';
      g.font = `bold 12px ${MONO}`;
      g.textAlign = 'center';
      g.fillText('CATCH', cx, BENCH_FRONT + 20);
      g.textAlign = 'left';
    }
  }

  // and the pot itself, tumbling down on twos
  drawFallingPot(g, cx, ahead, i, p) {
    const y = ahead === 2 ? STRIP + 40 : ahead === 1 ? STRIP + 150 + (p < 1 ? p : 1) * 40 : STRIP + 190 + Math.min(1, p * 1.4) * (FY - 90 - STRIP - 190);
    g.save();
    g.translate(cx, y);
    g.rotate((ahead === 2 ? 0.4 : 1.1) * (i % 2 ? 1 : -1));
    firedPot(g, this.tex, 0, 16, 30, 22, ['#2f8f88', '#e9b53c', '#4b6cb7', '#c25b8a'][i % 4], true, i);
    g.restore();
  }

  // a drying-rack post: a tall dowel with a shelf of bisque cups on top
  drawPole(g, cx, i) {
    castShadow(g, cx, FY, 9, 210, this.L.key, 0.3);
    contact(g, cx, FY, 16, 0.4);
    const v = i % 3;
    this.sprite(g, 'pole' + v, cx, -40, FY - 230, 80, 236, (cg, lk) => {
      const top = FY - 210;
      cg.beginPath();
      cg.rect(-7, top, 14, FY - top);
      clayFill(cg, this.tex, 0, (top + FY) / 2, 7, (FY - top) / 2, '#8a5a36', { wet: 0, texAlpha: 0.18, seed: v * 5 + 1, light: lk });
      // the grain of the dowel
      cg.strokeStyle = 'rgba(60,35,20,0.35)';
      cg.lineWidth = 1;
      cg.beginPath();
      cg.moveTo(-2, top + 10);
      cg.lineTo(-3, FY - 4);
      cg.stroke();
      // a little shelf and three cups drying on it
      cg.fillStyle = '#6b4630';
      cg.fillRect(-34, top - 6, 68, 8);
      for (const dx of [-22, 0, 22]) lump(cg, this.tex, dx, top - 15, 8, 9, '#d9c8ae', v * 7 + dx + 40, 0, { wet: 0, light: lk });
      // a foot to stand it on the bench
      lump(cg, this.tex, 0, FY - 4, 18, 6, '#6b4630', v * 3 + 2, 0, { wet: 0, light: lk });
    });
  }

  // A rope hung from a wooden beam at the lip of a wide gap. Leap to grab it and
  // Slip climbs across, hand over hand; the rope follows Slip while it's held.
  drawRopeRig(g, s, cx, i, now) {
    const top = FY - 262;
    const ax = cx + CW * 0.92;
    castShadow(g, cx - 24, FY, 9, 230, this.L.key, 0.28);
    contact(g, cx - 24, FY, 16, 0.4);
    const v = i % 2;
    this.sprite(g, 'ropebeam' + v, cx, -50, top - 14, CW * 1.25 + 70, FY - top + 18, (cg, lk) => {
      // the post, a brace and the beam, in old oak
      cg.beginPath();
      cg.rect(-31, top, 14, FY - top);
      clayFill(cg, this.tex, -24, (top + FY) / 2, 7, (FY - top) / 2, '#7a4e2e', { wet: 0, texAlpha: 0.2, seed: v + 3, light: lk });
      cg.beginPath();
      cg.rect(-34, top - 10, CW * 1.05 + 40, 13);
      clayFill(cg, this.tex, CW * 0.45, top - 3, CW * 0.6, 7, '#835532', { wet: 0, texAlpha: 0.2, seed: v + 7, light: lk });
      cg.strokeStyle = '#6a4228';
      cg.lineWidth = 8;
      cg.lineCap = 'round';
      cg.beginPath();
      cg.moveTo(-22, top + 70);
      cg.lineTo(22, top + 2);
      cg.stroke();
      cg.strokeStyle = 'rgba(50,28,16,0.35)';
      cg.lineWidth = 1;
      cg.beginPath();
      cg.moveTo(-27, top + 14);
      cg.lineTo(-26, FY - 8);
      cg.moveTo(-20, top - 5);
      cg.lineTo(CW, top - 6);
      cg.stroke();
      lump(cg, this.tex, -24, FY - 4, 18, 6, '#6b4630', v + 2, 0, { wet: 0, light: lk });
      // ivy creeping up the post
      for (let k = 0; k < 7; k++) {
        const ly = FY - 30 - k * 26;
        const lx = -24 + (k % 2 ? 7 : -7);
        cg.fillStyle = k % 3 ? '#4f7a3a' : '#5f8c44';
        cg.beginPath();
        cg.ellipse(lx, ly, 6, 3.6, k % 2 ? 0.6 : -0.6, 0, TAU);
        cg.fill();
      }
    });
    // the rope: hanging free, or taut to Slip's hands while held
    const held = s.rope === i && s.alive;
    let ex = ax + (this.smooth ? Math.sin(now * 1.6 + i) * 3 : 0);
    let ey = FY - 118;
    if (held) {
      [ex, ey] = this.ropeHand || [PX + 4, FY - 230];
    }
    g.save();
    g.lineCap = 'round';
    g.strokeStyle = '#8a6a42';
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(ax, top - 4);
    g.quadraticCurveTo((ax + ex) / 2 + (held ? 0 : 4), (top + ey) / 2 + 8, ex, ey);
    g.stroke();
    // twist marks along the rope
    g.strokeStyle = 'rgba(70,48,26,0.6)';
    g.lineWidth = 1.2;
    for (let k = 1; k < 9; k++) {
      const t = k / 9;
      const px = lerp(ax, ex, t) + 2 * t * (1 - t) * ((held ? 0 : 4));
      const py = lerp(top - 4, ey, t) + 16 * t * (1 - t);
      g.beginPath();
      g.moveTo(px - 2.5, py - 2);
      g.lineTo(px + 2.5, py + 2);
      g.stroke();
    }
    if (!held) lump(g, this.tex, ex, ey + 6, 7, 8, '#8a6a42', i + 11, 0, { wet: 0, light: this.L.key });
    g.restore();
  }

  // a brick slot: two piers behind, a lintel of bricks in front with a low,
  // narrow gap underneath that only a rope of clay fits through
  drawSlotPiers(g, cx, i) {
    castShadow(g, cx, FY, 46, 80, this.L.key, 0.25);
    const v = i % 3;
    this.sprite(g, 'piers' + v, cx, -58, FY - 42, 116, 44, (cg, lk) => {
      for (const side of [-1, 1]) this.brick(cg, side * 40, FY - 13, 14, 26, v * 2 + side + 9, lk);
    });
  }

  drawSlot(g, cx, i) {
    const v = i % 3;
    this.sprite(g, 'slot' + v, cx, -58, FY - 84, 116, 60, (cg, lk) => {
      const y0 = FY - 28;
      for (let row = 0; row < 3; row++) {
        for (let k = 0; k < 3; k++) {
          const bx = -36 + k * 36 + (row % 2 ? 9 : -9);
          this.brick(cg, bx, y0 - 9 - row * 18, 17, 8.5, v * 11 + row * 3 + k, lk);
        }
      }
    });
    // chalk line under the gap
    g.fillStyle = 'rgba(255,248,230,0.35)';
    g.fillRect(cx - 30, FY - 2, 60, 2);
  }

  brick(g, x, y, hw, hh, seed, lk) {
    g.beginPath();
    g.rect(x - hw, y - hh, hw * 2, hh * 2);
    clayFill(g, this.tex, x, y, hw, hh, hash(seed, 3) > 0.5 ? '#a4502e' : '#8f4428', { wet: 0, texAlpha: 0.22, seed, light: lk });
    g.strokeStyle = 'rgba(214,196,170,0.55)';
    g.lineWidth = 1.5;
    g.strokeRect(x - hw, y - hh, hw * 2, hh * 2);
  }

  drawWire(g, cx, i, stop) {
    const y = FY - 48;
    g.strokeStyle = 'rgba(60,60,70,0.9)';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(cx - 40, y - 22);
    g.quadraticCurveTo(cx, y + 2, cx + 40, y - 22);
    g.stroke();
    // glint that slides along the wire a step at a time
    const t = ((stop >> 1) % 6) / 6;
    g.fillStyle = 'rgba(255,255,255,0.9)';
    const gx = cx - 40 + t * 80;
    const gy = y - 22 + 4 * 24 * t * (1 - t);
    g.fillRect(gx - 2, gy - 1, 4, 2);
  }

  pressY(ph) {
    // bottom of the stamp for each pose: up, lowering, DOWN, rising
    return [FY - 168, FY - 92, FY - 30, FY - 110][ph];
  }

  drawPressRig(g, cx, i, ph, nextPh) {
    // gantry posts behind the stamp, with four pose pips
    g.fillStyle = '#6b4a35';
    g.fillRect(cx - 44, STRIP + 40, 8, FY - STRIP - 40);
    g.fillRect(cx + 36, STRIP + 40, 8, FY - STRIP - 40);
    g.fillStyle = '#80583f';
    g.fillRect(cx - 50, STRIP + 30, 100, 14);
    for (let k = 0; k < 4; k++) {
      const on = k === ph;
      g.fillStyle = on ? (k === 2 ? SIG.danger : SIG.warn) : 'rgba(30,20,20,0.45)';
      g.beginPath();
      g.arc(cx - 40, STRIP + 70 + k * 14, on ? 5 : 3.5, 0, TAU);
      g.fill();
      if (on && k === 2 && SIG.ring) {
        g.strokeStyle = '#ffffff';
        g.lineWidth = 2;
        g.beginPath();
        g.arc(cx - 40, STRIP + 70 + k * 14, 8.5, 0, TAU);
        g.stroke();
      }
    }
    // warning chalk on the bench when it will be DOWN next frame
    if (nextPh === 2 && !this.dark) {
      g.strokeStyle = 'rgba(255,120,90,0.7)';
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(cx - 20, BENCH_BACK + 6);
      g.lineTo(cx + 20, BENCH_FRONT - 4);
      g.moveTo(cx + 20, BENCH_BACK + 6);
      g.lineTo(cx - 20, BENCH_FRONT - 4);
      g.stroke();
    }
  }

  drawPress(g, cx, i, ph, prevPh, nextPh, p, stop) {
    const e = p < 1 ? (p < 0.5 ? 0.35 : 0.8) : 1; // stepped in-between poses
    const y = lerp(this.pressY(prevPh), this.pressY(ph), e);
    // onion skin: a translucent ghost of the next pose, like an animator's light table
    const ny = this.pressY(nextPh);
    g.save();
    g.globalAlpha = this.dark ? 0 : 0.35;
    g.strokeStyle = '#6fe0ff';
    g.lineWidth = 2;
    g.setLineDash([5, 4]);
    g.strokeRect(cx - 34, ny - 54, 68, 54);
    g.restore();
    // shaft
    g.fillStyle = '#8a8f96';
    g.fillRect(cx - 5, STRIP + 44, 10, y - 54 - STRIP - 44);
    // stamp block in teal clay with a carved spiral face
    g.beginPath();
    g.rect(cx - 36, y - 56, 72, 50);
    clayFill(g, this.tex, cx, y - 31, 36, 25, '#2f8f88', { wet: 0.2, seed: i * 7, light: this.L.key });
    g.beginPath();
    g.rect(cx - 38, y - 10, 76, 10);
    clayFill(g, this.tex, cx, y - 5, 38, 5, '#1f6762', { wet: 0, seed: i * 3, light: this.L.key });
    g.strokeStyle = 'rgba(255,240,200,0.6)';
    g.lineWidth = 1.5;
    g.beginPath();
    for (let a = 0; a < TAU * 2.2; a += 0.2) {
      const r = 2 + a * 2;
      const xx = cx + Math.cos(a) * r;
      const yy = y - 31 + Math.sin(a) * r * 0.6;
      a === 0 ? g.moveTo(xx, yy) : g.lineTo(xx, yy);
    }
    g.stroke();
    // shadow it casts on the bench grows as it comes down
    const near = clamp(1 - (FY - y) / 170, 0, 1);
    castShadow(g, cx, FY, 36, 60 + (1 - near) * 60, this.L.key, 0.1 + near * 0.2);
    contact(g, cx, FY, 40 + near * 10, 0.15 + near * 0.35);
    if (ph === 2 && p < 1) {
      g.fillStyle = 'rgba(255,255,255,0.5)';
      for (let k = 0; k < 6; k++) g.fillRect(cx - 50 + k * 20, y - 2 - hash(stop, k) * 8, 8, 2);
    }
  }

  drawVentBase(g, cx, i, ph, stop) {
    const y = BENCH_BACK + 2;
    const h = BENCH_FRONT - y;
    // a cast-iron grate let into the boards: drawn once, then the fire under it
    this.tile(g, 'vent|grate', cx - 44, y - 3, 88, h + 6, (cg) => {
      cg.fillStyle = 'rgba(20,10,6,0.55)';
      cg.fillRect(1, 2, 86, h + 4);
      const gr = cg.createLinearGradient(0, 3, 0, h + 3);
      gr.addColorStop(0, '#5c5458');
      gr.addColorStop(1, '#2a2326');
      cg.fillStyle = gr;
      cg.fillRect(4, 3, 80, h);
      cg.fillStyle = 'rgba(255,240,220,0.25)';
      cg.fillRect(4, 3, 80, 1.2);
      for (const bx of [9, 79]) {
        cg.fillStyle = '#1a1416';
        cg.beginPath();
        cg.arc(bx, 3 + h / 2, 2.2, 0, TAU);
        cg.fill();
        cg.fillStyle = 'rgba(220,210,200,0.5)';
        cg.beginPath();
        cg.arc(bx - 0.6, 3 + h / 2 - 0.6, 0.8, 0, TAU);
        cg.fill();
      }
    });
    const glow = ph === 2 ? '#ffc35a' : ph === 1 ? '#d2602c' : '#140e10';
    for (let k = 0; k < 6; k++) {
      g.fillStyle = glow;
      g.fillRect(cx - 28 + k * 10, y + 4, 5, h - 8);
      g.fillStyle = 'rgba(0,0,0,0.35)';
      g.fillRect(cx - 28 + k * 10, y + 4, 5, 2);
    }
    if (ph >= 1 && !this.calm) {
      // the heat underneath lights the grate and the boards round it
      g.save();
      g.globalCompositeOperation = 'lighter';
      const lg = g.createRadialGradient(cx, y + h / 2, 4, cx, y + h / 2, 70);
      lg.addColorStop(0, ph === 2 ? 'rgba(255,170,70,0.5)' : 'rgba(255,100,40,0.25)');
      lg.addColorStop(1, 'rgba(255,90,30,0)');
      g.fillStyle = lg;
      g.fillRect(cx - 70, y - 50, 140, 100);
      g.restore();
    }
    if (ph === 1) {
      // rumble: smoke puffs boil up
      for (let k = 0; k < 3; k++) {
        const yy = FY - 20 - k * 22 - (stop % 2) * 3;
        g.fillStyle = `rgba(90,80,85,${0.4 - k * 0.1})`;
        lumpPath(g, cx + (k - 1) * 10, yy, 16 - k * 2, 11, i + k, stop >> 1, 0.15);
        g.fill();
      }
    }
  }

  drawFlame(g, cx, i, ph, nextPh, stop) {
    if (nextPh === 2 && ph !== 2 && !this.dark) {
      // onion skin of the coming flare
      g.save();
      g.globalAlpha = 0.3;
      g.strokeStyle = '#6fe0ff';
      g.setLineDash([5, 4]);
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(cx - 30, FY);
      g.quadraticCurveTo(cx, FY - 220, cx + 30, FY);
      g.stroke();
      g.restore();
    }
    if (ph !== 2) return;
    // flare: stacked clay flame tongues, re-sculpted every frame
    g.save();
    g.globalCompositeOperation = 'lighter';
    const gr = g.createRadialGradient(cx, FY - 60, 10, cx, FY - 60, 160);
    gr.addColorStop(0, 'rgba(255,140,40,0.5)');
    gr.addColorStop(1, 'rgba(255,80,20,0)');
    g.fillStyle = gr;
    g.fillRect(cx - 160, FY - 220, 320, 260);
    g.restore();
    const cols = ['#e8452c', '#ff8a2a', '#ffd04a', '#fff3b0'];
    cols.forEach((c, k) => {
      const h = 190 - k * 40 + hash(stop, i, k) * 20;
      const w = 34 - k * 7;
      g.beginPath();
      g.moveTo(cx - w, FY - 2);
      g.bezierCurveTo(cx - w * 1.2, FY - h * 0.5, cx - w * 0.2 + (hash(stop, k) - 0.5) * 14, FY - h * 0.8, cx + (hash(stop, k, 2) - 0.5) * 12, FY - h);
      g.bezierCurveTo(cx + w * 0.3, FY - h * 0.75, cx + w * 1.2, FY - h * 0.45, cx + w, FY - 2);
      g.closePath();
      g.fillStyle = c;
      g.fill();
      g.save();
      g.clip();
      g.globalAlpha = 0.18;
      g.fillStyle = patternOf(g, this.tex);
      g.fillRect(cx - 60, FY - 220, 120, 220);
      g.restore();
    });
  }

  // a keepsake of the potter's, wrapped in paper and string, with a glint
  drawKeepOnBench(g, cx, i, stop) {
    const bob = this.smooth ? Math.sin(this.lastNow * 2.5 + i) * 2 : ((stop >> 2) % 2) * 2;
    castShadow(g, cx + 20, FY, 14, 14, this.L.key, 0.2);
    drawKeepsake(g, cx + 20, FY - 16 - bob, 14, true);
    if ((stop >> 2) % 3 === 0) {
      g.fillStyle = 'rgba(255,250,220,0.95)';
      g.fillRect(cx + 26, FY - 34 - bob, 8, 1.5);
      g.fillRect(cx + 29.25, FY - 37.5 - bob, 1.5, 8);
    }
  }

  // The kinder ways past the bosses, on the bench: an oil can for Mungo, Ivo's
  // last cue card, M.'s pot, and chalk marks where a coil will shim the shelves.
  // (A blank mould is drawn with the other moulds.)
  drawKind(g, s, col, cx, i, stop) {
    const bob = this.smooth ? Math.sin(this.lastNow * 2.6 + i) * 2 : ((stop >> 2) % 2) * 2;
    if (col.kind === 'oil' && s.boss && !col.took) {
      this.tile(g, 'kind|oil', cx - 22, FY - 54, 44, 54, (cg) => {
        // a dented tin oil can with a long spout
        const x = 22;
        const y = 54;
        cg.fillStyle = 'rgba(0,0,0,0.25)';
        cg.beginPath();
        cg.ellipse(x, y - 2, 15, 3.5, 0, 0, TAU);
        cg.fill();
        const gr = cg.createLinearGradient(x - 13, 0, x + 13, 0);
        gr.addColorStop(0, '#5f7a2c');
        gr.addColorStop(0.45, '#9fbf4c');
        gr.addColorStop(1, '#3f5420');
        cg.fillStyle = gr;
        cg.beginPath();
        cg.moveTo(x - 13, y - 3);
        cg.lineTo(x - 13, y - 26);
        cg.quadraticCurveTo(x, y - 36, x + 13, y - 26);
        cg.lineTo(x + 13, y - 3);
        cg.closePath();
        cg.fill();
        cg.strokeStyle = 'rgba(30,40,12,0.7)';
        cg.lineWidth = 1;
        cg.stroke();
        // the spout and a bead of oil
        cg.strokeStyle = '#7a8a8e';
        cg.lineWidth = 3;
        cg.beginPath();
        cg.moveTo(x + 2, y - 32);
        cg.lineTo(x + 16, y - 48);
        cg.stroke();
        cg.fillStyle = '#e8c84a';
        cg.beginPath();
        cg.arc(x + 17, y - 46, 2.2, 0, TAU);
        cg.fill();
        // a paper label
        cg.fillStyle = '#efe2c0';
        cg.fillRect(x - 10, y - 22, 20, 11);
        cg.fillStyle = '#4a3a20';
        cg.font = `bold 8px ${MONO}`;
        cg.textAlign = 'center';
        cg.fillText('OIL', x, y - 13.5);
        cg.fillStyle = 'rgba(255,255,255,0.5)';
        cg.fillRect(x - 8, y - 30, 3, 24);
      });
      this.chalkNote(g, cx, 'BALL', i, stop);
    } else if (col.kind === 'maud' && s.kiln && !col.took) {
      // M.'s pot: small and bisque-pale, her initials on it, with a warm glow round it
      const y = FY - 4 - bob;
      const glow = g.createRadialGradient(cx, y - 24, 4, cx, y - 24, 46);
      glow.addColorStop(0, 'rgba(255,214,120,0.45)');
      glow.addColorStop(1, 'rgba(255,214,120,0)');
      g.fillStyle = glow;
      g.fillRect(cx - 40, y - 58, 80, 80);
      castShadow(g, cx, FY, 14, 30, this.L.key, 0.25);
      this.drawMaudPot(g, cx, y);
      this.chalkNote(g, cx, 'FLAT', i, stop);
    } else if (col.kind === 'bow' && s.director && !col.took) {
      this.drawBowCard(g, s, cx, i, stop);
    } else if (col.kind === 'shim' && s.gallery) {
      // chalk marks on the bench: an arrow up to the shelf, and a coil
      g.save();
      g.globalAlpha = col.took ? 0.35 : 0.9;
      g.strokeStyle = '#f3ead8';
      g.lineWidth = 2.5;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(cx, FY - 6);
      g.lineTo(cx, FY - 150);
      g.stroke();
      // dashes on up the wall to the shelf's foot
      g.setLineDash([6, 8]);
      g.globalAlpha *= 0.6;
      g.beginPath();
      g.moveTo(cx, FY - 150);
      g.lineTo(cx, STRIP + 84);
      g.stroke();
      g.setLineDash([]);
      g.beginPath();
      g.moveTo(cx - 9, STRIP + 96);
      g.lineTo(cx, STRIP + 84);
      g.lineTo(cx + 9, STRIP + 96);
      g.stroke();
      g.setLineDash([5, 5]);
      g.beginPath();
      g.ellipse(cx, FY - 4, 26, 5, 0, 0, TAU);
      g.stroke();
      g.setLineDash([]);
      g.restore();
      if (!col.took) this.chalkNote(g, cx, 'COIL: SHIM', i, stop, FY - 40);
      else {
        // the shim, pressed in under the shelf's foot
        g.fillStyle = this.clayColor({ heat: 20 });
        g.beginPath();
        g.ellipse(cx, STRIP + 74, 18, 4, 0, 0, TAU);
        g.fill();
      }
    }
  }

  // The high road: a narrow pine shelf on posts, above the bench, with breaks in it,
  // a low line to duck here and there, and kiln coins. A sign hangs where it starts.
  drawRoad(g, s, col, cx, i, stop) {
    const y = FY - HIGH;
    if (!col.hTile) {
      // the frame before the fork: the sign, chalked big enough to read from far off
      const fade = i <= s.pos ? 0.35 : 1;
      g.save();
      g.globalAlpha = fade;
      this.tile(g, 'road|sign', cx - 46, y - 74, 92, 58, (cg) => {
        cg.fillStyle = '#5a3a24';
        cg.fillRect(44, 40, 4, 18);
        cg.beginPath();
        roundRectPath(cg, 2, 2, 88, 40, 6);
        cg.fillStyle = '#2c3230';
        cg.fill();
        cg.strokeStyle = '#c89a5a';
        cg.lineWidth = 3;
        cg.stroke();
        cg.textAlign = 'center';
        cg.fillStyle = '#ffd36a';
        cg.font = `bold 12px ${MONO}`;
        cg.fillText('HIGH ROAD', 46, 19);
        cg.fillStyle = '#efe6d6';
        cg.font = `bold 10px ${MONO}`;
        cg.fillText('SPRING UP  x2', 46, 34);
      });
      g.restore();
      // a chalk arrow up from the bench to the shelf
      g.strokeStyle = 'rgba(243,234,216,0.7)';
      g.lineWidth = 2.5;
      g.setLineDash([5, 6]);
      g.beginPath();
      g.moveTo(cx + 10, FY - 10);
      g.quadraticCurveTo(cx + 30, y - 10, cx + 56, y - 6);
      g.stroke();
      g.setLineDash([]);
      return;
    }
    const up = s.lane === 'high' && Math.abs(i - s.pos) < 8;
    if (col.hTile !== T.GAP) {
      this.tile(g, `road|plank|${i & 1}`, cx - CW / 2 - 1, y - 4, CW + 2, 46, (cg) => {
        // its shadow on the wall behind
        const sh = cg.createLinearGradient(0, 20, 0, 46);
        sh.addColorStop(0, 'rgba(30,14,6,0.35)');
        sh.addColorStop(1, 'rgba(30,14,6,0)');
        cg.fillStyle = sh;
        cg.fillRect(0, 20, CW + 2, 26);
        // the top, lit, and a thick front edge
        cg.fillStyle = '#f2d6a2';
        cg.fillRect(0, 2, CW + 2, 5);
        const gr = cg.createLinearGradient(0, 7, 0, 20);
        gr.addColorStop(0, '#c8955a');
        gr.addColorStop(1, '#8a5e32');
        cg.fillStyle = gr;
        cg.fillRect(0, 7, CW + 2, 13);
        cg.fillStyle = 'rgba(255,248,224,0.8)';
        cg.fillRect(0, 2, CW + 2, 1.5);
        cg.fillStyle = 'rgba(50,26,10,0.6)';
        cg.fillRect(0, 20, CW + 2, 2);
        // a chalk line along the front: this way
        cg.fillStyle = 'rgba(255,244,214,0.75)';
        for (let k = 4; k < CW; k += 16) cg.fillRect(k, 13, 9, 2);
        // grain and a nail at each end
        cg.fillStyle = '#4a3a30';
        cg.fillRect(4, 9, 2, 2);
        cg.fillRect(CW - 4, 9, 2, 2);
      });
      // a post down to the bench every other frame, and at either end
      const prevGap = !column(s, i - 1).hTile || column(s, i - 1).hTile === T.GAP;
      const nextGap = !column(s, i + 1).hTile || column(s, i + 1).hTile === T.GAP;
      if (col.hStart || prevGap || nextGap || i % 2 === 0) {
        const px = prevGap ? cx - CW / 2 + 8 : nextGap ? cx + CW / 2 - 10 : cx;
        g.fillStyle = '#6a4626';
        g.fillRect(px - 3, y + 18, 6, HIGH - 26);
        g.fillStyle = 'rgba(255,230,190,0.3)';
        g.fillRect(px - 3, y + 18, 1.5, HIGH - 26);
      }
    } else {
      // a break in the shelf: two splintered ends and a drop
      g.fillStyle = '#a87e4a';
      for (const sx of [-1, 1]) {
        g.beginPath();
        g.moveTo(cx + sx * CW / 2, y);
        g.lineTo(cx + sx * (CW / 2 - 10), y + 4);
        g.lineTo(cx + sx * (CW / 2 - 4), y + 9);
        g.lineTo(cx + sx * CW / 2, y + 12);
        g.fill();
      }
      g.fillStyle = (stop >> 2) % 2 ? SIG.warn : 'rgba(255,255,255,0.5)';
      g.font = `bold 10px ${MONO}`;
      g.textAlign = 'center';
      if (up && i > s.pos) g.fillText('BREAK', cx, y + 24);
      g.textAlign = 'left';
    }
    if (col.hItem === 'coin') this.drawCoin(g, cx, y - 18 - ((this.smooth ? Math.sin(this.lastNow * 3 + i) : (stop >> 2) % 2) * 3), i);
  }

  // a kiln coin: stamped clay, gilded, with a hole through the middle
  drawCoin(g, x, y, i) {
    this.tile(g, 'road|coin', x - 13, y - 13, 26, 26, (cg) => {
      const gr = cg.createRadialGradient(9, 9, 2, 13, 13, 13);
      gr.addColorStop(0, '#fff2b0');
      gr.addColorStop(0.5, '#f0c04a');
      gr.addColorStop(1, '#a8741c');
      cg.fillStyle = gr;
      cg.beginPath();
      cg.arc(13, 13, 11, 0, TAU);
      cg.fill();
      cg.strokeStyle = 'rgba(110,70,10,0.8)';
      cg.lineWidth = 1.2;
      cg.stroke();
      cg.fillStyle = 'rgba(80,50,10,0.75)';
      cg.beginPath();
      cg.arc(13, 13, 3, 0, TAU);
      cg.fill();
      cg.strokeStyle = 'rgba(255,250,220,0.7)';
      cg.beginPath();
      cg.arc(13, 13, 7, Math.PI * 1.1, Math.PI * 1.6);
      cg.stroke();
    });
    if (i % 3 === 0) {
      g.fillStyle = 'rgba(255,255,240,0.9)';
      g.fillRect(x + 5, y - 9, 6, 1.5);
      g.fillRect(x + 7.25, y - 11.25, 1.5, 6);
    }
  }

  // a chalked word on the bench's front edge, saying which shape does it
  chalkNote(g, cx, text, i, stop, y = FY - 74) {
    g.font = `bold 11px ${MONO}`;
    g.textAlign = 'center';
    const w = g.measureText(text).width + 12;
    g.fillStyle = 'rgba(30,22,18,0.55)';
    g.beginPath();
    roundRectPath(g, cx - w / 2, y - 12, w, 17, 5);
    g.fill();
    g.fillStyle = (stop >> 2) % 2 ? '#ffe9a8' : '#f3ead8';
    g.fillText(text, cx, y);
    g.textAlign = 'left';
  }

  drawMaudPot(g, x, y) {
    this.tile(g, 'kind|maud', x - 22, y - 50, 44, 52, (cg) => {
      // her own glaze, tenmoku-dark with a honey rim, and her initials scratched in
      firedPot(cg, this.tex, 22, 50, 42, 32, '#6a3a22', true, 21);
      cg.fillStyle = '#f0c070';
      cg.font = `bold 9px ${MONO}`;
      cg.textAlign = 'center';
      cg.fillText('M.A.', 22, 36);
    });
  }

  // Ivo's last cue card: BOW
  drawBowCard(g, s, cx, i, stop) {
    const past = i <= s.pos;
    const y = FY - 196 + ((stop >> 2) % 2) * 2;
    g.save();
    g.globalAlpha = past ? 0.35 : 1;
    g.strokeStyle = '#6b4a35';
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(cx, y + 28);
    g.lineTo(cx, BENCH_BACK + 4);
    g.stroke();
    g.beginPath();
    roundRectPath(g, cx - 30, y - 26, 60, 56, 6);
    clayFill(g, this.tex, cx, y + 2, 30, 28, '#4a3a2a', { wet: 0, texAlpha: 0.12, seed: i, light: [0.5, -0.8] });
    g.strokeStyle = '#ffd36a';
    g.lineWidth = 2.5;
    g.beginPath();
    roundRectPath(g, cx - 30, y - 26, 60, 56, 6);
    g.stroke();
    // a little bowing figure in chalk
    g.strokeStyle = '#efe6d6';
    g.fillStyle = '#efe6d6';
    g.lineWidth = 3;
    g.beginPath();
    g.ellipse(cx, y + 14, 18, 5, 0, 0, TAU);
    g.fill();
    g.beginPath();
    g.arc(cx - 10, y + 2, 5, 0, TAU);
    g.fill();
    g.font = `bold 10px ${MONO}`;
    g.textAlign = 'center';
    g.fillStyle = '#ffd36a';
    g.fillText('BOW', cx, y - 12);
    g.textAlign = 'left';
    g.restore();
    this.chalkNote(g, cx, 'FLAT', i, stop, FY - 30);
  }

  drawItem(g, s, col, cx, i, stop) {
    const bob = (stop >> 1) % 2;
    if (col.item === 'drop') {
      const y = FY - 16 - bob * 2 + (col.tile === T.PLATE ? -8 : 0);
      castShadow(g, cx, FY, 12, 34, this.L.key, 0.18);
      contact(g, cx, FY - 1, 16, 0.3);
      g.beginPath();
      g.moveTo(cx, y - 26);
      g.bezierCurveTo(cx + 4, y - 16, cx + 14, y - 8, cx + 13, y + 1);
      g.arc(cx, y + 1, 13, 0, Math.PI);
      g.bezierCurveTo(cx - 14, y - 8, cx - 4, y - 16, cx, y - 26);
      g.closePath();
      const gr = g.createLinearGradient(cx - 13, y - 26, cx + 13, y + 14);
      gr.addColorStop(0, '#d6f4ff');
      gr.addColorStop(0.5, '#5cc4f0');
      gr.addColorStop(1, '#2a7fbf');
      g.fillStyle = gr;
      g.fill();
      g.strokeStyle = 'rgba(20,70,120,0.6)';
      g.lineWidth = 1.2;
      g.stroke();
      g.fillStyle = 'rgba(255,255,255,0.9)';
      g.beginPath();
      g.ellipse(cx + 4, y - 4, 3, 5, -0.4, 0, TAU);
      g.fill();
      g.fillRect(cx - 7, y + 6, 2, 2);
      if (col.tile === T.PLATE) {
        g.fillStyle = 'rgba(255,255,255,0.4)';
        for (let k = 0; k < 3; k++) {
          lumpPath(g, cx - 10 + k * 10, y - 34 - k * 8 - bob * 4, 7, 5, i + k, stop >> 1, 0.2);
          g.fill();
        }
      }
    } else if (col.item === 'glaze') {
      // a little jar of glaze, glossy, with a run down the side
      const y = FY - 2;
      castShadow(g, cx, FY, 14, 30, this.L.key, 0.3);
      contact(g, cx, FY - 1, 16, 0.35);
      firedPot(g, this.tex, cx, y, 30 + bob, 24, '#2f8f88', true, 7);
      g.fillStyle = '#7fe8dc';
      g.beginPath();
      g.ellipse(cx, y - 30 - bob, 8, 2.5, 0, 0, TAU);
      g.fill();
      // a twinkle that hops around on fours
      const tw = (stop >> 2) % 3;
      g.fillStyle = 'rgba(255,255,255,0.95)';
      const tx = cx - 6 + tw * 6;
      const ty = y - 22 + tw * 4;
      g.fillRect(tx - 4, ty - 0.75, 8, 1.5);
      g.fillRect(tx - 0.75, ty - 4, 1.5, 8);
    } else if (col.item === 'sponge') {
      this.drawSponge(g, cx, i, stop);
    } else if (col.item === 'heart') {
      // a heart of fresh clay, glistening, bobbing gently
      const hb = this.smooth ? Math.sin(this.lastNow * 3 + i) * 3 : bob * 3;
      const hy = FY - 34 - hb;
      castShadow(g, cx, FY, 16, 24, this.L.key, 0.22);
      contact(g, cx, FY - 1, 16, 0.25);
      heartPath(g, cx, hy, 17);
      clayFill(g, this.tex, cx, hy, 17, 16, '#d0563f', { wet: 0.8, seed: i, light: this.L.key, texAlpha: 0.14, sss: 0.6 });
    } else if (col.item === 'scrap') {
      const y = FY - 10 - bob;
      contact(g, cx, FY - 1, 18, 0.3);
      const c = this.clayColor({ heat: 10 });
      for (let k = 0; k < 3; k++) {
        lump(g, this.tex, cx - 8 + k * 8, y - k * 4, 9, 7, c, i * 5 + k, stop >> 2, { wet: 0.5, light: this.L.key, amt: 0.12 });
      }
    }
  }

  // ------------------------------------------------------------ third-take hazards

  // An ember beetle: walks up the bench two squares per shot (one of its own,
  // one of Slip's) so it reaches its column on the very frame Slip does.
  drawBeetle(g, s, col, i, cam, stop) {
    // a beetle that stung Slip (or skittered from a pancake) scuttles off once the shot lands
    if (col.fled && cam >= i - 0.5) {
      const t = (cam - (i - 0.5)) * 2; // 0 to 1 over the second half of the shot
      if (cam >= i - 0.01) return;
      const cx = this.sx(i * CW, cam) + 40 + t * 140;
      g.save();
      g.globalAlpha = clamp(1 - t, 0, 1);
      lumpPath(g, cx, FY - 14, 18, 11, i * 3, 0, 0.12);
      clayFill(g, this.tex, cx, FY - 14, 18, 11, '#7a3426', { wet: 0.1, seed: i, light: this.L.key, texAlpha: 0.2 });
      g.restore();
      return;
    }
    if (col.dead) {
      if (cam < i - 0.5) return; // still mid-shot: let the walk finish first
      const cx = this.sx(i * CW, cam);
      // squished flat into the canvas, embers going out
      g.save();
      lumpPath(g, cx, FY - 4, 34, 6, i * 3, 0, 0.18);
      clayFill(g, this.tex, cx, FY - 4, 34, 6, '#5a2a22', { wet: 0.1, seed: i, light: this.L.key, texAlpha: 0.2 });
      g.fillStyle = 'rgba(255,140,60,0.35)';
      for (let k = 0; k < 4; k++) g.fillRect(cx - 24 + k * 14 + hash(i, k) * 6, FY - 6, 6, 1.5);
      g.restore();
      return;
    }
    const wx = (2 * i - cam) * CW;
    const cx = this.sx(wx, cam);
    if (cx < -80 || cx > W + 80) return;
    const walk = (stop >> 1) % 2;
    const y = FY - 15 - walk;
    castShadow(g, cx, FY, 30, 22, this.L.key, 0.25);
    contact(g, cx, FY - 1, 34, 0.35);
    // legs, three a side, stepping on twos
    g.strokeStyle = '#2a1410';
    g.lineWidth = 3;
    g.lineCap = 'round';
    for (let k = 0; k < 3; k++) {
      const lx = cx - 16 + k * 16;
      const kick = (k + walk) % 2 ? 5 : -5;
      g.beginPath();
      g.moveTo(lx, y + 6);
      g.quadraticCurveTo(lx + kick, y + 12, lx + kick * 1.4, FY - 1);
      g.stroke();
    }
    // body: a dark clay shell with glowing cracks
    lumpPath(g, cx + 4, y, 28, 16, i * 7, stop >> 1, 0.08);
    clayFill(g, this.tex, cx + 4, y, 28, 16, '#6a2c22', { wet: 0.25, seed: i * 7, light: this.L.key, texAlpha: 0.25, rim: [hex(this.L.rim), 0.3, [-0.9, -0.2]] });
    const glow = 0.55 + ((stop >> 1) % 3) * 0.15;
    g.strokeStyle = `rgba(255,${150 + ((stop >> 1) % 3) * 30},60,${glow.toFixed(2)})`;
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(cx + 4, y - 15);
    g.lineTo(cx + 2, y - 4);
    g.lineTo(cx + 10, y + 4);
    g.moveTo(cx + 2, y - 4);
    g.lineTo(cx - 10, y + 2);
    g.moveTo(cx + 14, y - 8);
    g.lineTo(cx + 20, y + 2);
    g.stroke();
    // head, facing Slip
    lump(g, this.tex, cx - 24, y + 2, 11, 9, '#4a1e18', i + 2, stop >> 1, { wet: 0.2, light: this.L.key });
    g.fillStyle = '#fff4e0';
    g.beginPath();
    g.arc(cx - 29, y - 1, 3, 0, TAU);
    g.arc(cx - 22, y - 2, 3, 0, TAU);
    g.fill();
    g.fillStyle = '#1a0a08';
    g.fillRect(cx - 31, y - 1, 2, 2);
    g.fillRect(cx - 24, y - 2, 2, 2);
    g.strokeStyle = '#2a1410';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(cx - 28, y - 6);
    g.quadraticCurveTo(cx - 36, y - 18 - walk * 2, cx - 42, y - 16);
    g.moveTo(cx - 22, y - 7);
    g.quadraticCurveTo(cx - 26, y - 20 + walk * 2, cx - 32, y - 22);
    g.stroke();
    // embers drift off its back
    if ((stop >> 1) % 4 === 0) {
      g.fillStyle = 'rgba(255,170,70,0.85)';
      g.fillRect(cx + 4 + hash(stop, i) * 10, y - 22 - hash(i, stop) * 10, 2, 2);
    }
  }

  // where a beetle and Slip will meet: a chalk ring on the bench
  drawMeetMark(g, s, i, cx) {
    if (i <= s.pos) return;
    const near = i - s.pos;
    g.save();
    g.setLineDash([5, 5]);
    g.strokeStyle = `rgba(255,150,90,${near <= 2 ? 0.8 : 0.45})`;
    g.lineWidth = 2.5;
    g.beginPath();
    g.ellipse(cx, BENCH_BACK + 15, 30, 7, 0, 0, TAU);
    g.stroke();
    g.setLineDash([]);
    g.restore();
  }

  // A trimming arm: a wire loop tool on a wooden post that sweeps LOW across
  // the bench and HIGH at lump height on alternate frames.
  drawTrimRig(g, cx, i, ph, nextPh) {
    const px = cx + 40;
    castShadow(g, px, FY, 10, 150, this.L.key, 0.26);
    contact(g, px, FY, 16, 0.35);
    g.beginPath();
    g.rect(px - 7, FY - 160, 14, 160);
    clayFill(g, this.tex, px, FY - 80, 7, 80, '#7a4b30', { wet: 0, texAlpha: 0.15, seed: i * 3, light: this.L.key });
    lump(g, this.tex, px, FY - 164, 12, 9, '#9a6a42', i, 0, { wet: 0, light: this.L.key });
    // pose pips: LOW / HIGH
    g.font = `bold 11px ${MONO}`;
    g.textAlign = 'center';
    ['H', 'L'].forEach((t, k) => {
      const on = (k === 0) !== trimLow(ph);
      const y = FY - 138 + k * 22;
      g.fillStyle = on ? '#ffe27a' : 'rgba(30,20,20,0.5)';
      g.beginPath();
      g.arc(px, y, on ? 8 : 6, 0, TAU);
      g.fill();
      g.fillStyle = on ? '#2a1a14' : 'rgba(255,240,220,0.5)';
      g.fillText(t, px, y + 4);
    });
    g.textAlign = 'left';
    // chalk on the bench: what the next pose wants (lost in a power cut)
    if (this.dark) return;
    g.strokeStyle = 'rgba(255,248,230,0.55)';
    g.lineWidth = 2.5;
    g.beginPath();
    if (trimLow(nextPh)) {
      g.moveTo(cx - 26, BENCH_FRONT - 4);
      g.quadraticCurveTo(cx, BENCH_BACK - 10, cx + 26, BENCH_FRONT - 4);
    } else {
      g.moveTo(cx - 24, BENCH_BACK + 14);
      g.lineTo(cx + 24, BENCH_BACK + 14);
    }
    g.stroke();
  }

  trimPose(g, cx, low, ghost) {
    const px = cx + 40;
    g.save();
    if (ghost) {
      g.globalAlpha = 0.4;
      g.setLineDash([6, 5]);
      g.strokeStyle = '#7fd3ff';
      g.lineWidth = 2;
    }
    const loopX = cx - 6;
    const loopY = low ? FY - 16 : FY - 96;
    const rx = low ? 44 : 26;
    const ry = low ? 14 : 58;
    if (!ghost) {
      // the wooden handle from the post to the loop
      g.strokeStyle = '#8a5a36';
      g.lineWidth = 7;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(px, FY - (low ? 40 : 150));
      g.lineTo(loopX + rx * 0.7, loopY - ry * 0.7);
      g.stroke();
      g.strokeStyle = 'rgba(255,220,180,0.35)';
      g.lineWidth = 2;
      g.stroke();
      g.strokeStyle = 'rgba(70,72,84,0.95)';
      g.lineWidth = 3;
    }
    g.beginPath();
    g.ellipse(loopX, loopY, rx, ry, low ? 0 : 0.12, 0, TAU);
    g.stroke();
    if (!ghost) {
      g.strokeStyle = 'rgba(255,255,255,0.7)';
      g.lineWidth = 1.2;
      g.beginPath();
      g.ellipse(loopX, loopY, rx, ry, low ? 0 : 0.12, -2.4, -1.6);
      g.stroke();
    }
    g.restore();
  }

  drawTrim(g, cx, i, ph, prevPh, nextPh, p) {
    // stop-motion snap: the first stepped in-between still shows the old pose, smeared
    const shown = p < 0.34 ? prevPh : ph;
    if (p < 0.34 && prevPh !== ph) {
      g.save();
      g.globalAlpha = 0.35;
      this.trimPose(g, cx, trimLow(ph), false);
      g.restore();
    }
    this.trimPose(g, cx, trimLow(shown), false);
    if (!this.dark) this.trimPose(g, cx, trimLow(nextPh), true);
  }

  // The pugmill: a clay-crusted mixing barrel with an auger mouth, grinding
  // down the bench after Slip in a finale.
  drawPugmill(g, s, cam, now, stop) {
    let gap;
    if (s.boss) {
      // creep toward the rules' distance on twos, like everything else
      const target = s.boss.gap;
      if (this.pugGap === undefined || this.pugGap === null) this.pugGap = PUG_MAX + 2;
      if ((stop & 1) === 0 && this.pugStop !== stop) {
        this.pugGap += (target - this.pugGap) * 0.35;
        this.pugStop = stop;
      }
      gap = this.pugGap;
      this.pugLeftT = null;
    } else if (this.pugGap !== null && this.pugGap !== undefined) {
      // escaped: it falls back out of the picture
      if (this.pugLeftT === null || this.pugLeftT === undefined) this.pugLeftT = now;
      const k = Math.floor((now - this.pugLeftT) * 12);
      gap = this.pugGap + k * 0.6;
      if (k > 24) {
        this.pugGap = null;
        return;
      }
    } else return;
    const bite = now - this.pugT < 0.4;
    const mx = PX - 44 - gap * 20 + (bite ? 36 : 0);
    const cy = FY - 74;
    const shake = gap < 2 ? (hash(stop, 77) - 0.5) * 4 : 0;
    g.save();
    g.translate(shake, shake * 0.5);
    castShadow(g, mx - 120, FY, 140, 60, this.L.key, 0.3);
    // barrel
    const bw = 260;
    g.beginPath();
    roundRectPath(g, mx - bw, cy - 62, bw, 124, 30);
    clayFill(g, this.tex, mx - bw / 2, cy, bw / 2, 62, '#5f6a72', { wet: 0.3, seed: 41, light: this.L.key, texAlpha: 0.12, gloss: 0.4, rim: [hex(this.L.rim), 0.25, [0.9, -0.2]] });
    // the steel barrel's sheen: a bright streak along the top, a dark one under it
    g.save();
    g.beginPath();
    roundRectPath(g, mx - bw, cy - 62, bw, 124, 30);
    g.clip();
    let sg = g.createLinearGradient(0, cy - 62, 0, cy + 62);
    sg.addColorStop(0, 'rgba(255,255,255,0)');
    sg.addColorStop(0.18, 'rgba(235,245,255,0.42)');
    sg.addColorStop(0.3, 'rgba(255,255,255,0)');
    sg.addColorStop(0.62, 'rgba(10,14,20,0)');
    sg.addColorStop(0.8, 'rgba(10,14,20,0.32)');
    sg.addColorStop(1, 'rgba(10,14,20,0.1)');
    g.fillStyle = sg;
    g.fillRect(mx - bw, cy - 62, bw, 124);
    g.restore();
    // bands, each with its own glint, and domed rivets
    for (let k = 0; k < 3; k++) {
      const bx = mx - 60 - k * 70;
      sg = g.createLinearGradient(bx, 0, bx + 12, 0);
      sg.addColorStop(0, '#2a3036');
      sg.addColorStop(0.4, '#6a747c');
      sg.addColorStop(1, '#1c2126');
      g.fillStyle = sg;
      g.fillRect(bx, cy - 64, 12, 128);
      for (let r = 0; r < 4; r++) {
        const ry = cy - 48 + r * 30;
        g.fillStyle = '#20262c';
        g.beginPath();
        g.arc(bx + 6, ry + 1, 3.2, 0, TAU);
        g.fill();
        g.fillStyle = '#c8d2d8';
        g.beginPath();
        g.arc(bx + 5.2, ry - 0.2, 1.3, 0, TAU);
        g.fill();
      }
    }
    // a brass maker's plate
    g.fillStyle = '#6a4a1c';
    g.beginPath();
    roundRectPath(g, mx - 226, cy - 14, 84, 30, 4);
    g.fill();
    sg = g.createLinearGradient(0, cy - 12, 0, cy + 14);
    sg.addColorStop(0, '#f0cf74');
    sg.addColorStop(1, '#a87c2c');
    g.fillStyle = sg;
    g.beginPath();
    roundRectPath(g, mx - 224, cy - 12, 80, 26, 3);
    g.fill();
    g.fillStyle = '#4a3010';
    g.font = `bold 11px ${MONO}`;
    g.textAlign = 'center';
    g.fillText('PUGMILL', mx - 184, cy + 2);
    g.font = `bold 8px ${MONO}`;
    g.fillText('No. 3', mx - 184, cy + 11);
    g.textAlign = 'left';
    // clay crusted all over it
    for (let k = 0; k < 6; k++) {
      lump(g, this.tex, mx - 30 - hash(k, 2) * 200, cy - 50 + hash(k, 3) * 100, 10 + hash(k, 4) * 12, 6 + hash(k, 5) * 6, '#a8603e', k + 50, stop >> 2, { wet: 0.4, light: this.L.key, amt: 0.15 });
    }
    // hopper on top, heaped with clay
    g.beginPath();
    g.moveTo(mx - 150, cy - 60);
    g.lineTo(mx - 170, cy - 130);
    g.lineTo(mx - 70, cy - 130);
    g.lineTo(mx - 90, cy - 60);
    g.closePath();
    clayFill(g, this.tex, mx - 120, cy - 95, 50, 35, '#56616a', { wet: 0.2, seed: 43, light: this.L.key, texAlpha: 0.1 });
    lump(g, this.tex, mx - 120, cy - 132, 48, 16, '#b8673f', 44, stop >> 1, { wet: 0.7, light: this.L.key, amt: 0.12 });
    // the mouth: a square nozzle with the auger turning inside
    g.beginPath();
    roundRectPath(g, mx - 8, cy - 46, 40, 92, 8);
    clayFill(g, this.tex, mx + 12, cy, 20, 46, '#48525a', { wet: 0.2, seed: 45, light: this.L.key, texAlpha: 0.1 });
    g.fillStyle = '#120c0e';
    g.beginPath();
    roundRectPath(g, mx + 6, cy - 36, 22, 72, 6);
    g.fill();
    const turn = (stop >> 1) % 4;
    g.strokeStyle = 'rgba(180,190,198,0.9)';
    g.lineWidth = 3;
    for (let k = 0; k < 4; k++) {
      const yy = cy - 30 + ((k * 18 + turn * 4.5) % 72);
      g.beginPath();
      g.moveTo(mx + 8, yy);
      g.lineTo(mx + 26, yy + 8);
      g.stroke();
    }
    // a pilot light that blinks faster as it closes in
    const rate = gap < 2 ? 1 : gap < 4 ? 2 : 4;
    const on = (stop >> rate) % 2 === 0;
    g.fillStyle = on ? '#ff4a3a' : '#5a1a14';
    g.beginPath();
    g.arc(mx - 30, cy - 40, 7, 0, TAU);
    g.fill();
    if (on) {
      g.fillStyle = 'rgba(255,90,60,0.25)';
      g.beginPath();
      g.arc(mx - 30, cy - 40, 18, 0, TAU);
      g.fill();
    }
    // the extruded log of clay it pushes out
    const ext = 16 + ((stop >> 1) % 3) * 4 + (bite ? 30 : 0);
    lump(g, this.tex, mx + 30 + ext / 2, cy + 20, ext / 2 + 6, 13, '#b8673f', 46, stop >> 1, { wet: 0.8, light: this.L.key, amt: 0.08 });
    // steam from the seams
    if ((stop >> 1) % 3 === 0) {
      g.fillStyle = 'rgba(255,255,255,0.35)';
      lumpPath(g, mx - 100 + hash(stop, 9) * 60, cy - 70 - hash(stop, 8) * 20, 12, 8, stop, 0, 0.2);
      g.fill();
    }
    g.restore();
  }

  drawSponge(g, cx, i, stop) {
    const bob = (stop >> 1) % 2;
    const y = FY - 14 - bob;
    castShadow(g, cx, FY, 18, 26, this.L.key, 0.22);
    contact(g, cx, FY - 1, 22, 0.3);
    g.beginPath();
    roundRectPath(g, cx - 20, y - 12, 40, 24, 8);
    clayFill(g, this.tex, cx, y, 20, 12, '#e8c860', { wet: 0.6, seed: i, light: this.L.key, texAlpha: 0.1 });
    g.fillStyle = 'rgba(150,110,30,0.55)';
    for (let k = 0; k < 9; k++) {
      g.beginPath();
      g.arc(cx - 15 + hash(i, k) * 30, y - 8 + hash(k, i) * 16, 1.5 + hash(k, k + i) * 2, 0, TAU);
      g.fill();
    }
    g.fillStyle = 'rgba(140,210,255,0.8)';
    g.fillRect(cx + 10, y + 12 + bob * 3, 3, 4);
  }

  // ------------------------------------------------------------ Slip

  drawPlayer(g, s, cam, now, stop, L) {
    const p = this.shotProgress(now);
    const sm = this.smooth;
    // a hop rises and settles in one glide on smooth film; in three held poses on stop-motion film
    const e = sm ? 1 - Math.pow(1 - p, 3) : p < 1 ? (p < 0.34 ? 0.3 : p < 0.67 ? 0.7 : 0.95) : 1;
    let h = lerp(this.prevH, this.airH, e);
    if (this.airH > 0 && this.prevH === 0) h = sm ? this.airH * Math.sin((Math.min(1, p * 1.15) * Math.PI) / 2) : this.airH * [0.45, 0.85, 1][Math.min(2, Math.floor(p * 3))];
    const mass = Math.max(s.mass, 0.6);
    const R = 20 + mass * 3.6;
    this.airNow = h;
    this.slipR = R;
    const wet = clamp(1 - s.heat / 70, 0, 1);
    const dead = !s.alive;
    let form = s.form;
    let [bx, by] = BASE[form];

    // squash-and-stretch keyframes, 12 per second
    if (this.morph) {
      const kf = (this.tq(now) - this.morph.t0) * 12;
      const k = Math.floor(kf);
      const seq = MORPHS[this.morph.key];
      if (k >= 0 && seq && k < seq.length) {
        let [mx, my] = seq[k];
        // smooth film blends one keyframe into the next instead of snapping
        if (sm && k + 1 < seq.length) {
          const u = kf - k;
          mx = lerp(mx, seq[k + 1][0], u);
          my = lerp(my, seq[k + 1][1], u);
        }
        if (this.morph.key === 'hurt' || this.morph.key === 'land') {
          bx *= mx;
          by *= my;
        } else {
          bx = mx;
          by = my;
        }
      } else if (k >= (seq ? seq.length : 0)) {
        this.morph = null;
      }
    }
    // idle breathing on fours while waiting for the shutter
    if (p >= 1 && form !== 'spring') {
      const b = sm ? (0.5 + 0.5 * Math.sin(now * 3.2)) * 0.03 : ((stop >> 2) % 2) * 0.03;
      bx *= 1 + b;
      by *= 1 - b;
    }
    // smear frame: the first in-between of a move stretches Slip along the bench
    const moving = p < 0.34 && form !== 'spring' && s.alive;
    if (moving) {
      const u = sm ? 1 - p / 0.34 : 1;
      bx *= 1 + 0.14 * u;
      by *= 1 - 0.1 * u;
    }
    if (this.heldP && form !== 'spring') {
      bx *= 1 + 0.08 * this.heldP;
      by *= 1 - 0.1 * this.heldP;
    }
    // soggy clay sags
    if (s.soggy > 0 && form !== 'spring') {
      bx *= 1.07;
      by *= 0.9;
    }
    // a pancake or a coil stays inside its own frame of bench, so it never looks
    // as if it's lying over the next drop, jar or hazard without touching it
    // (over a gap the rope still stretches the whole way: there's nothing on a gap to hide)
    const MAXW = CW / 2 - 6;
    if (R * bx > MAXW && column(s, s.pos).tile !== T.GAP) {
      const k = MAXW / (R * bx);
      bx *= k;
      by *= Math.min(1.35, 1 / Math.sqrt(k));
    }

    const hurt = now - this.hurtT < 0.25 && (stop % 2 === 0);
    const x = PX;
    const groundY = FY - 2;
    const rx = R * bx;
    const ry = R * by;
    let color = this.clayColor(s);
    if (s.soggy > 0) color = mix(color, '#7a4632', 0.35);

    // a fall drops Slip into the slot for a beat, then the animator's hand puts it back
    let sink = 0;
    if (s.last && s.last.some((ev) => ev.k === 'fall' && !ev.saved)) {
      const kf = clamp((this.tq(now) - this.shotT0) * 12, 0, 4);
      const SINK = [30, 60, 40, 10, 0];
      const k = Math.floor(kf);
      sink = sm && k < 4 ? lerp(SINK[k], SINK[k + 1], kf - k) : SINK[k] || 0;
    }

    const lift = 1 - Math.min(h, 160) / 300;
    castShadow(g, x, groundY + 2, Math.max(rx, 22) * lift, (ry * 2 + 10) * lift, L.key, 0.26 * lift);
    contact(g, x, groundY + 2, Math.max(rx * 1.15, 26) * lift, 0.45 * (1 - h / 260));

    const rim = [hex(L.rim), 0.34 + s.heat / 300, [-0.9, -0.2]];
    const seed = 17;
    // the clay's surface creeps as the animator's fingers rework it; slowly on smooth film
    const boil = this.calm ? 0 : sm ? Math.floor(now * 2) : stop >> 1;
    const look = {
      bounce: hex('#d9c3a0'),
      dry: clamp((s.heat - 62) / 30, 0, 0.85),
      gloss: s.glaze ? 1 : 0,
      // matte, speckled terracotta like hand-worked clay: a soft sheen, not a gloss
      sss: wet * 0.6,
    };
    this.mood = now - this.face.t0 < 0.7 ? this.face.mood : s.heat >= 75 ? 'worried' : s.soggy > 0 ? 'heavy' : 'idle';
    this.gaze = this.gazeAt(s);

    if (dead && this.firedT !== null) {
      // fired solid: a glossy, glazed little statue
      this.drawFired(g, s, x, groundY, R, now);
      return;
    }
    if (dead) {
      // crumbled: a heap of crumbs
      for (let k = 0; k < 7; k++) {
        lump(g, this.tex, x - 30 + k * 10, groundY - 6 - (k % 3) * 5, 8, 6, color, k + 3, 0, { wet: 0, light: L.key, bounce: look.bounce });
      }
      return;
    }

    if (s.rope !== null && s.rope !== undefined && s.inAir) {
      this.slipTop = groundY - h - R * 1.2;
      this.drawHanging(g, s, x, groundY - h, R, color, wet, rim, boil, L, hurt, look, now, stop);
    } else if (form === 'spring' || (this.morph && this.morph.key === 'takeoff')) {
      this.slipTop = groundY - h + sink - R * 2 * by;
      this.drawCoil(g, x, groundY - h + sink, R, by, color, wet, rim, boil, L, hurt, look);
    } else {
      // a ball stands up on two stubby legs, so it sits a little off the bench
      const legs = form === 'ball' && !(this.morph && this.morph.key === 'hurt');
      const cy = groundY - ry + sink - (legs ? R * 0.34 : 0);
      this.slipTop = cy - ry * 0.9;
      // the run cycle: one stride per half frame of travel, as big as the walk is quick
      let phase = 0;
      let amp = 0;
      if (legs) {
        phase = cam * TAU * 2;
        amp = sm ? clamp(Math.abs(this.camV || 0) / 1.2, 0, 1) : p < 1 ? 1 : 0;
        if (this.calm) amp *= 0.5;
      }
      const limbCol = hurt ? mix(color, '#ff6a5a', 0.5) : s.glaze ? mix(color, '#2f8f88', 0.7) : color;
      if (legs) this.drawLegs(g, x, cy, rx, ry, R, groundY + sink, phase, amp, limbCol);
      if (legs) this.drawArm(g, x, cy, rx, ry, R, -1, phase, amp, limbCol);
      if (moving) {
        // claymation smear: two thinning ghosts of clay dragged out behind
        for (let k = 2; k >= 1; k--) {
          g.save();
          g.globalAlpha = 0.22 * (3 - k);
          lumpPath(g, x - rx * 0.55 * k, cy + ry * 0.12 * k, rx * (1 - 0.18 * k), ry * (1 - 0.2 * k), seed + k, boil, 0.12);
          g.fillStyle = rgb(shade(color, -0.1));
          g.fill();
          g.restore();
        }
      }
      lumpPath(g, x, cy, rx, ry, seed, boil, 0.045);
      clayFill(g, this.tex, x, cy, rx, ry, hurt ? mix(color, '#ff6a5a', 0.5) : color, {
        wet: wet * 0.38,
        rim,
        seed,
        light: L.key,
        texAlpha: 0.42,
        ...look,
      });
      // the near arm swings in front of the body
      if (legs) this.drawArm(g, x, cy, rx, ry, R, 1, phase, amp, limbCol);
      this.drawMarks(g, s, x, cy, rx, ry, form);
      this.drawFinish(g, x, cy, rx, ry, this.finish);
      if (s.soggy > 0) this.drawDrips(g, x, cy + ry, rx, color, stop);
      if (now - this.shatterT < 0.5) this.drawShell(g, x, cy, rx, ry, now - this.shatterT);
      if (form === 'coil') {
        // a coil wrapped round a drying post climbs it in two loops
        const here = column(s, s.pos);
        if (here.tile === T.POLE && s.alive && this.shotProgress(now) > 0.3) this.drawWrap(g, x, groundY, ry, color, L, boil);
        this.drawFace(g, s, x + rx * 0.78, cy - ry * 0.25, R * 0.8, 'flat', stop);
      } else this.drawFace(g, s, x + rx * 0.42, cy - ry * (form === 'flat' ? 0.05 : 0.18), R, form, stop);
    }
  }

  // Two stubby clay legs under a ball, stepping in a run cycle as Slip walks.
  // `phase` turns once a stride; `amp` is how big the steps are (0 standing).
  drawLegs(g, x, cy, rx, ry, R, groundY, phase, amp, color) {
    const c = colorArr(color);
    for (const k of [-1, 1]) {
      const sw = Math.sin(phase + (k === 1 ? 0 : Math.PI));
      const up = Math.max(0, Math.cos(phase + (k === 1 ? 0 : Math.PI)));
      const hx = x + k * rx * 0.34;
      const hy = cy + ry * 0.55;
      const fx = hx + sw * R * 0.4 * amp + R * 0.05;
      const fy = groundY - R * 0.1 - up * R * 0.2 * amp;
      g.lineCap = 'round';
      g.strokeStyle = rgb(shade(c, k === 1 ? -0.12 : -0.3));
      g.lineWidth = R * 0.3;
      g.beginPath();
      g.moveTo(hx, hy);
      g.quadraticCurveTo(hx + (fx - hx) * 0.3, (hy + fy) / 2, fx, fy - R * 0.04);
      g.stroke();
      softBlob(g, fx + R * 0.07, fy, R * 0.25, R * 0.14, shade(c, k === 1 ? 0.02 : -0.15));
    }
  }

  // One stubby arm: the far one (side -1) behind the body, the near one (1) in
  // front, swinging against the legs.
  drawArm(g, x, cy, rx, ry, R, side, phase, amp, color) {
    const c = colorArr(color);
    const sw = Math.sin(phase + (side === 1 ? Math.PI : 0)) * amp;
    const sx = x + side * rx * 0.82 - rx * 0.06;
    const sy = cy + ry * 0.1;
    const a = Math.PI / 2 - side * 0.6 + sw * 0.8;
    const len = R * 0.58;
    const hx = sx + Math.cos(a) * len * (side === 1 ? 1 : 0.9);
    const hy = sy + Math.sin(a) * len;
    g.lineCap = 'round';
    g.strokeStyle = rgb(shade(c, side === 1 ? -0.05 : -0.32));
    g.lineWidth = R * 0.25;
    g.beginPath();
    g.moveTo(sx, sy);
    g.quadraticCurveTo(sx + (hx - sx) * 0.6 + side * R * 0.06, sy + (hy - sy) * 0.4, hx, hy);
    g.stroke();
    if (side === 1) {
      g.strokeStyle = rgb(shade(c, 0.12), 0.5);
      g.lineWidth = R * 0.07;
      g.beginPath();
      g.moveTo(sx - R * 0.03, sy - R * 0.04);
      g.quadraticCurveTo(sx + (hx - sx) * 0.6, sy + (hy - sy) * 0.4 - R * 0.05, hx - R * 0.03, hy - R * 0.05);
      g.stroke();
    }
    softBlob(g, hx, hy + R * 0.02, R * 0.17, R * 0.15, shade(c, side === 1 ? 0 : -0.22));
  }

  // Slip hanging from a rope: a ball of clay with both little arms up, holding on
  drawHanging(g, s, x, footY, R, color, wet, rim, boil, L, hurt, look, now, stop) {
    const sway = this.smooth ? Math.sin(now * 3.4) * 0.08 : 0;
    const cy = footY - R * 1.02;
    const hy = cy - R * 1.55;
    g.save();
    g.translate(x, hy);
    g.rotate(sway);
    g.translate(-x, -hy);
    // arms, stretched up to the rope
    for (const k of [-1, 1]) {
      g.lineCap = 'round';
      g.strokeStyle = rgb(shade(colorArr(color), -0.25));
      g.lineWidth = R * 0.34;
      g.beginPath();
      g.moveTo(x + k * R * 0.45, cy - R * 0.55);
      g.quadraticCurveTo(x + k * R * 0.42, hy + R * 0.4, x + k * R * 0.08, hy + R * 0.12);
      g.stroke();
      g.strokeStyle = rgb(color);
      g.lineWidth = R * 0.24;
      g.stroke();
      lump(g, this.tex, x + k * R * 0.1, hy + R * 0.12, R * 0.17, R * 0.15, color, 60 + k, boil, { wet: wet * 0.4, light: L.key });
    }
    lumpPath(g, x, cy, R * 0.98, R * 1.02, 17, boil, 0.045);
    clayFill(g, this.tex, x, cy, R * 0.98, R * 1.02, hurt ? mix(color, '#ff6a5a', 0.5) : color, { wet, rim, seed: 17, light: L.key, texAlpha: 0.24, ...look });
    this.drawFace(g, s, x + R * 0.3, cy - R * 0.12, R, 'ball', stop);
    // dangling feet
    for (const k of [-1, 1]) {
      lumpPath(g, x + k * R * 0.32, cy + R * 0.98, R * 0.17, R * 0.12, 40 + k, boil, 0.08);
      clayFill(g, this.tex, x + k * R * 0.32, cy + R * 0.98, R * 0.17, R * 0.12, shade(colorArr(color), -0.08), { wet: 0.2, light: L.key, seed: 44 + k, texAlpha: 0.2 });
    }
    g.restore();
    // the rope draws to the hands
    this.airNow = footY < FY ? FY - 2 - footY : 0;
    this.slipR = 0;
    this.ropeHand = [x + 4, hy];
  }

  // two rope loops round the post Slip is wrapped about
  drawWrap(g, x, groundY, ry, color, L, boil) {
    const rope = Math.max(7, ry * 0.9);
    for (let k = 0; k < 2; k++) {
      const yy = groundY - 34 - k * 30;
      g.lineCap = 'round';
      g.strokeStyle = rgb(shade(color, -0.3));
      g.lineWidth = rope * 1.3;
      g.beginPath();
      g.ellipse(x, yy, 18, 7, -0.15, Math.PI, TAU);
      g.stroke();
      lumpPath(g, x, yy + 3, 22, rope * 0.7, 70 + k, boil, 0.08);
      clayFill(g, this.tex, x, yy + 3, 22, rope * 0.7, color, { wet: 0.4, light: L.key, seed: 70 + k, texAlpha: 0.2 });
    }
  }

  // The ghost being raced: a pale, see-through Slip, ahead of you or behind
  // you by how far its score leads.
  drawGhost(g, s, now, stop) {
    const gh = this.ghostNow;
    if (!gh || !gh.form || !s.alive) return;
    const R = 20 + 4 * 3.6;
    // level pegging sits it just behind you; a lead moves it up to a column away
    const off = -22 + clamp(gh.lead / 250, -1.5, 1.5) * CW * 0.7;
    const x = PX + off;
    const [bx, by] = BASE[gh.form];
    const air = gh.form === 'spring' ? 96 : 0;
    const rx = R * (gh.form === 'spring' ? 0.8 : bx);
    const ry = R * (gh.form === 'spring' ? 1.1 : by);
    const cy = FY - 2 - ry - air + (this.calm ? 0 : this.smooth ? Math.sin(now * 3.2) : ((stop >> 2) % 2) * 2);
    g.save();
    g.globalAlpha = 0.32;
    lumpPath(g, x, cy, rx, ry, 23, this.calm ? 0 : this.smooth ? Math.floor(now * 2) : stop >> 1, 0.05);
    g.fillStyle = '#d8e8ff';
    g.fill();
    g.globalAlpha = 0.8;
    g.strokeStyle = 'rgba(235,245,255,0.9)';
    g.setLineDash([5, 4]);
    g.lineWidth = 2;
    g.stroke();
    g.setLineDash([]);
    // two hollow eyes
    g.fillStyle = 'rgba(40,50,80,0.7)';
    for (const k of [-1, 1]) {
      g.beginPath();
      g.ellipse(x + rx * 0.4 + k * 5, cy - ry * 0.15, 2.5, 4, 0, 0, TAU);
      g.fill();
    }
    g.restore();
  }

  // Where Slip's eyes go: at whatever is coming up next.
  gazeAt(s) {
    if (s.inAir) return [0.4, 0.6];
    const c = column(s, s.pos + 1);
    if (c.tile === T.WIRE || c.tile === T.PRESS || c.tile === T.TRIM) return [0.7, -0.6];
    if (s.boss && s.boss.gap < 2.5) return [-0.8, 0.1]; // glancing back at the pugmill
    if (c.tile === T.GAP || c.tile === T.PUDDLE || c.item) return [0.7, 0.5];
    if (c.tile !== T.FLOOR) return [0.8, 0];
    return [0.35, 0];
  }

  drawDrips(g, x, by, rx, color, stop) {
    // slip dripping off the underside, re-sculpted on twos
    const k = (stop >> 1) % 3;
    g.fillStyle = rgb(shade(color, -0.15));
    for (const [dx, len] of [[-0.45, 6 + k * 3], [0.2, 4 + ((k + 1) % 3) * 3]]) {
      const xx = x + rx * dx;
      g.beginPath();
      g.moveTo(xx - 3, by - 3);
      g.quadraticCurveTo(xx - 3, by + len, xx, by + len + 3);
      g.quadraticCurveTo(xx + 3, by + len, xx + 3, by - 3);
      g.fill();
    }
  }

  drawShell(g, x, cy, rx, ry, t) {
    // the glaze coat breaking away in plates
    const k = Math.floor(t * 12);
    g.save();
    g.strokeStyle = `rgba(150,240,230,${(1 - t * 2).toFixed(2)})`;
    g.lineWidth = 2;
    const r = makeRng(5);
    for (let i = 0; i < 6; i++) {
      const a = r() * TAU;
      const d = 1 + k * 0.08;
      g.beginPath();
      g.ellipse(x + Math.cos(a) * rx * 0.2 * k, cy + Math.sin(a) * ry * 0.2 * k, rx * d, ry * d, 0, a, a + 0.7);
      g.stroke();
    }
    g.restore();
  }

  drawCoil(g, x, baseY, R, stretch, color, wet, rim, boil, L, hurt, look = {}) {
    // spring shape = a coil pot: ropes of clay stacked into a tall spiral
    const rings = 4;
    const gap = R * 0.42 * stretch;
    const rr = R * 0.78;
    const rope = R * 0.3;
    const c = hurt ? mix(color, '#ff6a5a', 0.5) : color;
    for (let k = 0; k < rings; k++) {
      const yy = baseY - rope - k * gap;
      const w = rr * (1 - k * 0.06);
      // back half of the ring (darker), then front half
      g.lineCap = 'round';
      g.strokeStyle = rgb(shade(look.gloss ? mix(c, '#2f8f88', 0.7) : c, -0.35));
      g.lineWidth = rope * 1.6;
      g.beginPath();
      g.ellipse(x, yy, w, rope * 0.9, 0, Math.PI, TAU);
      g.stroke();
      lumpPath(g, x, yy + rope * 0.25, w + rope * 0.4, rope * 0.95, 30 + k, boil, 0.06);
      clayFill(g, this.tex, x, yy + rope * 0.25, w + rope * 0.4, rope * 0.95, c, {
        wet,
        rim,
        seed: 30 + k,
        light: L.key,
        dry: look.dry,
        gloss: look.gloss,
        sss: look.sss,
        bounce: k === 0 ? look.bounce : null,
      });
      // a fingertip pressed in where each coil was joined to the last
      const jx = x + w * 0.35 * (k % 2 ? -1 : 1);
      g.fillStyle = rgb(shade(c, -0.35), 0.45);
      g.beginPath();
      g.ellipse(jx, yy + rope * 0.45, rope * 0.35, rope * 0.2, 0, 0, TAU);
      g.fill();
      g.fillStyle = rgb(shade(c, 0.4), 0.35);
      g.beginPath();
      g.ellipse(jx, yy + rope * 0.25, rope * 0.3, rope * 0.12, 0, 0, TAU);
      g.fill();
    }
    const top = baseY - rope - rings * gap - R * 0.25;
    lumpPath(g, x, top, R * 0.62, R * 0.55, 61, boil, 0.05);
    clayFill(g, this.tex, x, top, R * 0.62, R * 0.55, c, { wet, rim, seed: 61, light: L.key, dry: look.dry, gloss: look.gloss, sss: look.sss });
    this.drawFace(g, { heat: 0 }, x + R * 0.28, top - 2, R * 0.75, 'spring', 0);
  }

  // A finish on Slip's clay, found by ticking off notebook goals. Just for show.
  drawFinish(g, x, cy, rx, ry, kind) {
    if (!kind || kind === 'none') return;
    g.save();
    lumpPath(g, x, cy, rx, ry, 17, 0, 0.04);
    g.clip();
    if (kind === 'speckle') {
      g.fillStyle = 'rgba(50,30,24,0.55)';
      for (let k = 0; k < 16; k++) {
        const a = hash(k, 71) * TAU;
        const d = Math.sqrt(hash(k, 72)) * 0.9;
        g.beginPath();
        g.arc(x + Math.cos(a) * rx * d, cy + Math.sin(a) * ry * d, 1.2 + hash(k, 73) * 1.6, 0, TAU);
        g.fill();
      }
    } else if (kind === 'crackle') {
      g.strokeStyle = 'rgba(40,24,20,0.45)';
      g.lineWidth = 1;
      for (let k = 0; k < 7; k++) {
        let px = x + (hash(k, 81) - 0.5) * rx * 1.8;
        let py = cy + (hash(k, 82) - 0.5) * ry * 1.8;
        g.beginPath();
        g.moveTo(px, py);
        for (let j = 0; j < 4; j++) {
          px += (hash(k, j, 83) - 0.5) * rx * 0.6;
          py += (hash(k, j, 84) - 0.5) * ry * 0.6;
          g.lineTo(px, py);
        }
        g.stroke();
      }
    } else if (kind === 'gloss') {
      g.fillStyle = 'rgba(255,255,255,0.32)';
      g.beginPath();
      g.ellipse(x - rx * 0.35, cy - ry * 0.45, rx * 0.35, ry * 0.18, -0.4, 0, TAU);
      g.fill();
      g.fillStyle = 'rgba(255,255,255,0.7)';
      g.beginPath();
      g.arc(x - rx * 0.5, cy - ry * 0.5, Math.max(1.5, rx * 0.06), 0, TAU);
      g.fill();
    } else if (kind === 'stripe') {
      g.fillStyle = 'rgba(255,244,220,0.28)';
      for (let k = -1; k <= 1; k++) g.fillRect(x - rx, cy + k * ry * 0.5 - ry * 0.08, rx * 2, ry * 0.16);
    } else if (kind === 'lustre') {
      const gr = g.createLinearGradient(x - rx, cy - ry, x + rx, cy + ry);
      gr.addColorStop(0, 'rgba(255,220,120,0.45)');
      gr.addColorStop(0.5, 'rgba(200,150,40,0.15)');
      gr.addColorStop(1, 'rgba(255,230,150,0.4)');
      g.fillStyle = gr;
      g.fillRect(x - rx, cy - ry, rx * 2, ry * 2);
      g.fillStyle = 'rgba(255,250,220,0.85)';
      g.beginPath();
      g.arc(x - rx * 0.3, cy - ry * 0.4, Math.max(1.5, rx * 0.05), 0, TAU);
      g.fill();
    }
    g.restore();
  }

  drawMarks(g, s, x, cy, rx, ry, form) {
    // stamps you've taken leave a spiral imprint; heat leaves cracks
    g.save();
    lumpPath(g, x, cy, rx, ry, 17, 0, 0.04);
    g.clip();
    const base = this.clayColor(s);
    // thumb dents and a seam that turn as Slip rolls, a quarter turn a frame
    if (form === 'ball') {
      const p = this.shotProgress(this.lastNow);
      const a0 = (this.roll + (p < 1 ? (p < 0.5 ? -0.6 : -0.25) : 0)) * (Math.PI / 2);
      for (const [off, sz] of [[0, 1], [Math.PI * 0.9, 0.7]]) {
        const a = a0 + off;
        if (Math.sin(a) < -0.2) continue;
        const dx = x + Math.cos(a) * rx * 0.55;
        const dy = cy + Math.sin(a) * ry * 0.45 - ry * 0.1;
        const w = rx * 0.17 * sz * (0.5 + 0.5 * Math.abs(Math.sin(a)));
        g.fillStyle = rgb(shade(base, -0.4), 0.4);
        g.beginPath();
        g.ellipse(dx, dy + 1.5, w, ry * 0.1 * sz, 0, 0, TAU);
        g.fill();
        g.fillStyle = rgb(shade(base, 0.45), 0.35);
        g.beginPath();
        g.ellipse(dx + 1, dy - 1.2, w * 0.8, ry * 0.05 * sz, 0, 0, TAU);
        g.fill();
      }
      // the seam where the lump was folded over
      const sa = a0 + Math.PI * 0.4;
      g.strokeStyle = rgb(shade(base, -0.35), 0.35);
      g.lineWidth = 1.4;
      g.beginPath();
      g.ellipse(x, cy, rx * 0.85 * Math.abs(Math.cos(sa)) + 2, ry * 0.92, 0, -1.2, 1.2);
      g.stroke();
    } else if (form === 'coil') {
      // a rope rolled out under the palms: a twist of grooves along it
      g.strokeStyle = rgb(shade(base, -0.4), 0.35);
      g.lineWidth = 1.3;
      for (let k = -5; k <= 5; k++) {
        const tx = x + k * rx * 0.16;
        g.beginPath();
        g.moveTo(tx - ry * 0.5, cy - ry * 0.9);
        g.quadraticCurveTo(tx + ry * 0.1, cy, tx + ry * 0.5, cy + ry * 0.9);
        g.stroke();
      }
      g.strokeStyle = rgb(shade(base, 0.4), 0.25);
      g.beginPath();
      g.moveTo(x - rx * 0.85, cy - ry * 0.45);
      g.quadraticCurveTo(x, cy - ry * 0.75, x + rx * 0.85, cy - ry * 0.45);
      g.stroke();
    } else if (form === 'flat') {
      // a pancake shows the rolling-pin ridges
      g.strokeStyle = rgb(shade(base, 0.35), 0.3);
      g.lineWidth = 1.2;
      for (let k = -2; k <= 2; k++) {
        g.beginPath();
        g.moveTo(x - rx * 0.8, cy + k * ry * 0.22 - ry * 0.1);
        g.quadraticCurveTo(x, cy + k * ry * 0.22 - ry * 0.25, x + rx * 0.8, cy + k * ry * 0.22 - ry * 0.1);
        g.stroke();
      }
    }
    // fingerprints: a shallow dent with a whorl of ridges, lit from the key light
    for (const pr of this.prints) {
      const long = form === 'flat' || form === 'coil';
      const px = x + pr.u * rx * (long ? 0.9 : 0.75);
      const py = cy + pr.v * ry * 0.8;
      const pw = rx * (form === 'coil' ? 0.08 : 0.16) * pr.size;
      const ph = ry * (long ? 0.34 : 0.13) * pr.size;
      g.fillStyle = rgb(shade(base, -0.3), 0.22);
      g.beginPath();
      g.ellipse(px, py + 1, pw, ph, pr.a * 0.2, 0, TAU);
      g.fill();
      g.strokeStyle = rgb(shade(base, -0.45), 0.3);
      g.lineWidth = 0.8;
      for (let k = 1; k <= 3; k++) {
        g.beginPath();
        g.ellipse(px, py, pw * k * 0.3, ph * k * 0.3, pr.a, 0.3, TAU - 0.6);
        g.stroke();
      }
      g.strokeStyle = rgb(shade(base, 0.5), 0.3);
      g.beginPath();
      g.ellipse(px - 0.8, py - 0.8, pw, ph, pr.a * 0.2, Math.PI * 1.1, Math.PI * 1.7);
      g.stroke();
    }
    // what the clay remembers: a stamped spiral for each press, a scorch for each burn
    const mk = s.marks || { stamp: s.stamps > 0 ? 1 : 0, burn: 0, crack: Math.min(3, s.cracks || 0) };
    const STAMP_AT = [[-0.35, 0.1], [0.3, -0.32], [0.02, 0.42]];
    for (let k = 0; k < Math.min(3, mk.stamp); k++) {
      const [u, v] = STAMP_AT[k];
      const ox = x + u * rx;
      const oy = cy + v * ry;
      const sc = Math.min(rx, ry * 1.6) / 42;
      g.strokeStyle = rgb(shade(base, -0.5), 0.6);
      g.lineWidth = 1.6;
      g.beginPath();
      for (let a = 0; a < TAU * 2; a += 0.25) {
        const r = (1 + a * 1.8) * sc;
        const xx = ox + Math.cos(a) * r;
        const yy = oy + Math.sin(a) * r * 0.6;
        a === 0 ? g.moveTo(xx, yy) : g.lineTo(xx, yy);
      }
      g.stroke();
      // the lip the stamp pushed up, catching the light
      g.strokeStyle = rgb(shade(base, 0.45), 0.35);
      g.lineWidth = 1;
      g.beginPath();
      g.ellipse(ox - 1, oy - 1, 13 * sc, 8 * sc, 0, Math.PI * 1.05, Math.PI * 1.75);
      g.stroke();
    }
    const BURN_AT = [[0.42, 0.18], [-0.55, -0.3], [-0.08, -0.55]];
    for (let k = 0; k < Math.min(3, mk.burn); k++) {
      const [u, v] = BURN_AT[k];
      const ox = x + u * rx;
      const oy = cy + v * ry;
      const r = Math.min(rx, ry * 1.4) * 0.26;
      const sg = g.createRadialGradient(ox, oy, 0, ox, oy, r);
      sg.addColorStop(0, 'rgba(30,14,8,0.85)');
      sg.addColorStop(0.6, 'rgba(70,32,16,0.55)');
      sg.addColorStop(0.85, 'rgba(255,140,60,0.22)');
      sg.addColorStop(1, 'rgba(255,140,60,0)');
      g.fillStyle = sg;
      g.beginPath();
      g.ellipse(ox, oy, r, r * 0.75, 0.3, 0, TAU);
      g.fill();
    }
    const cracks = Math.max(0, Math.floor((s.heat - 60) / 10)) + 2 * mk.crack;
    if (cracks > 0) {
      const r = makeRng(99);
      for (let k = 0; k < Math.min(cracks, 9); k++) {
        let px = x + (r() - 0.5) * rx * 1.4;
        let py = cy - ry * 0.9 + r() * ry * 0.5;
        const pts = [[px, py]];
        for (let j = 0; j < 4; j++) {
          px += (r() - 0.5) * 12;
          py += 5 + r() * 8;
          pts.push([px, py]);
        }
        // a pale lip, then the dark fissure
        for (const [col, w, off] of [['rgba(255,245,230,0.45)', 2.4, 1], ['rgba(60,38,30,0.8)', 1.3, 0]]) {
          g.strokeStyle = col;
          g.lineWidth = w;
          g.beginPath();
          pts.forEach(([qx, qy], j) => (j ? g.lineTo(qx + off, qy + off) : g.moveTo(qx + off, qy + off)));
          g.stroke();
        }
      }
    }
    g.restore();
  }

  // Slip's face: two tall, glossy black eyes pressed into the clay, like
  // polished beads, and no mouth unless a feeling needs one. A hit leaves it
  // dizzy, with crossed-out eyes and stars going round.
  drawFace(g, s, x, y, R, form, stop) {
    const mood = this.mood || 'idle';
    const [gx, gy] = this.gaze || [0.35, 0];
    const dizzy = mood === 'ouch';
    const blink = !dizzy && hash(stop >> 2, 77) > 0.93;
    const worried = s.heat >= 75 || mood === 'worried';
    const sz = R * 0.155;
    const gap = R * 0.42;
    const flat = form === 'flat';
    const tall = flat ? 1.3 : mood === 'whee' || mood === 'grin' ? 1.95 : 1.75;
    const wide = flat ? 1.05 : 0.95;
    for (const k of [-1, 1]) {
      const ex = x + k * gap * 0.55 + gx * sz * 0.35;
      const ey = y + (k === 1 ? -1 : 0) + gy * sz * 0.3;
      g.lineCap = 'round';
      if (dizzy) {
        g.strokeStyle = '#1c100d';
        g.lineWidth = Math.max(2, sz * 0.5);
        g.beginPath();
        g.moveTo(ex - sz * 0.8, ey - sz * 0.8);
        g.lineTo(ex + sz * 0.8, ey + sz * 0.8);
        g.moveTo(ex + sz * 0.8, ey - sz * 0.8);
        g.lineTo(ex - sz * 0.8, ey + sz * 0.8);
        g.stroke();
      } else if (blink || mood === 'heavy') {
        // a sleepy, heavy-lidded line (or a blink)
        g.strokeStyle = '#1c100d';
        g.lineWidth = Math.max(2, sz * 0.45);
        g.beginPath();
        g.moveTo(ex - sz * 0.8, ey + (mood === 'heavy' ? sz * 0.3 : 0));
        g.quadraticCurveTo(ex, ey + sz * (mood === 'heavy' ? 0.9 : 0.4), ex + sz * 0.8, ey + (mood === 'heavy' ? sz * 0.3 : 0));
        g.stroke();
      } else if (mood === 'grin') {
        // happy: eyes squeezed into upturned crescents
        g.strokeStyle = '#1c100d';
        g.lineWidth = Math.max(2.2, sz * 0.55);
        g.beginPath();
        g.moveTo(ex - sz * 0.85, ey + sz * 0.35);
        g.quadraticCurveTo(ex, ey - sz * 0.95, ex + sz * 0.85, ey + sz * 0.35);
        g.stroke();
      } else {
        // the socket the bead sits in, then the bead, then its shine
        g.fillStyle = 'rgba(70,30,18,0.35)';
        g.beginPath();
        g.ellipse(ex, ey + sz * 0.12, sz * wide * 1.18, sz * tall * 1.08, 0, 0, TAU);
        g.fill();
        const eg = g.createRadialGradient(ex - sz * 0.3, ey - sz * 0.6, sz * 0.1, ex, ey, sz * tall);
        eg.addColorStop(0, '#3a2a28');
        eg.addColorStop(0.55, '#120a09');
        eg.addColorStop(1, '#050303');
        g.fillStyle = eg;
        g.beginPath();
        g.ellipse(ex, ey, sz * wide, sz * tall, 0, 0, TAU);
        g.fill();
        g.fillStyle = 'rgba(255,255,255,0.8)';
        g.beginPath();
        g.ellipse(ex - sz * 0.3, ey - sz * tall * 0.5, sz * 0.2, sz * 0.32, -0.35, 0, TAU);
        g.fill();
        g.fillStyle = 'rgba(255,240,220,0.35)';
        g.beginPath();
        g.arc(ex + sz * 0.35, ey + sz * tall * 0.55, sz * 0.14, 0, TAU);
        g.fill();
        // squinting against the heat: the lid comes down
        if (mood === 'hot') {
          g.fillStyle = rgb(shade(this.clayColor(s), -0.12));
          g.beginPath();
          g.ellipse(ex, ey - sz * tall * 0.55, sz * wide * 1.3, sz * tall * 0.62, 0, Math.PI, TAU);
          g.fill();
        }
      }
      if (worried && !dizzy) {
        g.strokeStyle = '#3a2018';
        g.lineWidth = Math.max(1.8, sz * 0.35);
        g.beginPath();
        g.moveTo(ex - sz * 1.0, ey - sz * tall * 1.2 + (k === 1 ? 2 : -2));
        g.lineTo(ex + sz * 1.0, ey - sz * tall * 1.2 + (k === 1 ? -2 : 2));
        g.stroke();
      }
    }
    // a mouth only when it has something to say
    const mx = x + gx * sz * 0.3;
    const my = y + sz * (flat ? 1.8 : 2.6);
    g.strokeStyle = '#2a1410';
    g.fillStyle = '#3a1712';
    g.lineWidth = Math.max(1.6, sz * 0.32);
    g.beginPath();
    if (mood === 'whee' || mood === 'gulp') {
      g.ellipse(mx, my, sz * 0.42, sz * (mood === 'whee' ? 0.6 : 0.4), 0, 0, TAU);
      g.fill();
    } else if (mood === 'hot' || worried) {
      for (let i = 0; i <= 4; i++) {
        const xx = mx - sz * 0.8 + (i * sz * 0.8) / 2;
        const yy = my + (i % 2 ? sz * 0.3 : 0);
        i ? g.lineTo(xx, yy) : g.moveTo(xx, yy);
      }
      g.stroke();
    } else if (dizzy) {
      g.moveTo(mx - sz * 0.6, my + sz * 0.2);
      g.quadraticCurveTo(mx - sz * 0.2, my - sz * 0.3, mx, my + sz * 0.15);
      g.quadraticCurveTo(mx + sz * 0.3, my + sz * 0.5, mx + sz * 0.6, my);
      g.stroke();
    }
    // dizzy stars going round
    if (dizzy) {
      const t = this.lastNow || 0;
      for (let k = 0; k < 3; k++) {
        const a = t * 5 + (k * TAU) / 3;
        const sx2 = x + Math.cos(a) * R * 0.75;
        const sy2 = y - R * 0.95 + Math.sin(a) * R * 0.18;
        starPath(g, sx2, sy2, 5.5, 2.4);
        g.fillStyle = '#ffd84a';
        g.fill();
        g.strokeStyle = 'rgba(120,70,10,0.6)';
        g.lineWidth = 1;
        g.stroke();
      }
    }
    // a bead of sweat when it's hot work
    if (mood === 'hot' || (worried && (stop >> 2) % 3 === 0)) {
      const dx = x - gap * 1.1;
      const dy = y - sz * 1.2 + ((stop >> 1) % 3) * 2;
      g.fillStyle = 'rgba(160,220,255,0.9)';
      g.beginPath();
      g.moveTo(dx, dy - 5);
      g.quadraticCurveTo(dx + 4, dy + 1, dx, dy + 3);
      g.quadraticCurveTo(dx - 4, dy + 1, dx, dy - 5);
      g.fill();
    }
  }

  drawFired(g, s, x, groundY, R, now) {
    // glaze pours over Slip a stop at a time
    const k = clamp(Math.floor((now - this.firedT) * 8), 0, 6);
    const f = s.form === 'flat' || s.form === 'coil' ? s.form : 'ball';
    const cy = groundY - R * BASE[f][1];
    const rx = R * BASE[f][0];
    const ry = R * BASE[f][1];
    lumpPath(g, x, cy, rx, ry, 17, 0, 0.045);
    clayFill(g, this.tex, x, cy, rx, ry, mix('#eee3d2', '#2f8f88', k / 6), { wet: k / 6, light: this.L.key, texAlpha: 0.12 });
    this.drawFace(g, { heat: 100 }, x + rx * 0.42, cy - ry * 0.18, R, s.form, 0);
  }

  // ------------------------------------------------------------ fx

  drawParticles(g, cam, now) {
    const tq = this.tq(now);
    this.parts = this.parts.filter((pt) => tq - pt.t0 < pt.life);
    for (const pt of this.parts) {
      const t = this.smooth ? tq - pt.t0 : Math.floor((tq - pt.t0) * 12) / 12; // stepped, like stop motion
      if (t < 0) continue;
      const x = this.sx(pt.wx + pt.vx * t, cam);
      let y = pt.y + pt.vy * t + 0.5 * pt.g * t * t;
      const life = 1 - t / pt.life;
      if (y > H) continue;
      if (pt.kind === 'steam') {
        const gr = g.createRadialGradient(x, y, 0, x, y, pt.size * (2 + t * 4));
        gr.addColorStop(0, `rgba(255,255,255,${(0.4 * life).toFixed(2)})`);
        gr.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = gr;
        lumpPath(g, x, y, pt.size * (1.8 + t * 3.5), pt.size * (1.4 + t * 2.4), pt.seed, 0, 0.18);
        g.fill();
      } else if (pt.kind === 'ember' || pt.kind === 'spark') {
        g.save();
        g.globalCompositeOperation = 'lighter';
        const c = pt.kind === 'ember' ? `rgba(255,${(160 + life * 80) | 0},60,` : 'rgba(255,220,120,';
        g.fillStyle = c + (life * 0.14).toFixed(2) + ')';
        g.beginPath();
        g.arc(x, y, pt.size * 1.2, 0, TAU);
        g.fill();
        g.fillStyle = c + life.toFixed(2) + ')';
        if (pt.kind === 'spark') {
          const k = pt.size * (0.6 + life);
          g.fillRect(x - k, y - 0.8, k * 2, 1.6);
          g.fillRect(x - 0.8, y - k, 1.6, k * 2);
        } else g.fillRect(x, y, pt.size * 0.6, pt.size * 0.6);
        g.restore();
      } else if (pt.kind === 'splash' || pt.kind === 'drip') {
        const landed = y >= FY - 2 && pt.vy * 1 + pt.g * t > 0;
        if (landed) {
          // a little ripple ring where it hits the bench
          g.strokeStyle = pt.kind === 'drip' ? `rgba(120,70,50,${(life * 0.6).toFixed(2)})` : `rgba(200,235,255,${(life * 0.6).toFixed(2)})`;
          g.lineWidth = 1.2;
          g.beginPath();
          g.ellipse(x, FY - 2, pt.size * (1 + (1 - life) * 3), pt.size * 0.35, 0, 0, TAU);
          g.stroke();
          continue;
        }
        const col = pt.color;
        g.fillStyle = rgb(col, life);
        g.beginPath();
        g.moveTo(x, y - pt.size * 1.3);
        g.quadraticCurveTo(x + pt.size * 0.8, y, x, y + pt.size * 0.6);
        g.quadraticCurveTo(x - pt.size * 0.8, y, x, y - pt.size * 1.3);
        g.fill();
        g.fillStyle = `rgba(255,255,255,${(0.8 * life).toFixed(2)})`;
        g.fillRect(x - pt.size * 0.25, y - pt.size * 0.35, 1.6, 1.6);
      } else if (pt.kind === 'shard') {
        // flakes of glaze, flashing as they turn
        const a = pt.spin * t;
        g.save();
        g.translate(x, Math.min(y, FY));
        g.rotate(a);
        g.fillStyle = Math.cos(a * 2) > 0.3 ? `rgba(220,255,250,${life.toFixed(2)})` : `rgba(60,190,180,${life.toFixed(2)})`;
        g.beginPath();
        g.moveTo(-pt.size, -pt.size * 0.4);
        g.lineTo(pt.size, -pt.size * 0.7);
        g.lineTo(pt.size * 0.2, pt.size * 0.8);
        g.closePath();
        g.fill();
        g.restore();
      } else if (pt.kind === 'dust') {
        g.fillStyle = `rgba(230,214,190,${(0.7 * life).toFixed(2)})`;
        lumpPath(g, x, Math.min(y, FY), pt.size * (1 + t * 2), pt.size * 0.7 * (1 + t), pt.seed, 0, 0.3);
        g.fill();
      } else {
        // crumbs and chips: tiny lit lumps that settle on the bench
        y = Math.min(y, FY - pt.size * 0.4);
        const col = pt.color;
        lumpPath(g, x, y, pt.size, pt.size * 0.8, pt.seed, 0, 0.2);
        g.fillStyle = rgb(shade(col, -0.25));
        g.fill();
        lumpPath(g, x - pt.size * 0.15, y - pt.size * 0.15, pt.size * 0.75, pt.size * 0.55, pt.seed, 0, 0.2);
        g.fillStyle = rgb(col);
        g.fill();
        g.fillStyle = rgb(shade(col, 0.5), 0.7);
        g.fillRect(x + this.L.key[0] * pt.size * 0.3, y - pt.size * 0.5, 1.6, 1.6);
      }
    }
  }

  drawPops(g, cam, now) {
    this.pops = this.pops.filter((p) => now - p.t0 < 1.2);
    g.textAlign = 'center';
    const placed = [];
    for (const p of this.pops) {
      const t = this.smooth ? now - p.t0 : Math.floor((now - p.t0) * 12) / 12;
      let x = this.sx(p.wx, cam);
      const y = Math.max(STRIP + 70, p.y - t * 40);
      const a = clamp(1.4 - t * 1.4, 0, 1);
      // up where the score and the job card sit, the words move right to stay readable
      g.font = `900 18px ${ROUND}`;
      const half = g.measureText(p.text).width / 2 + 6;
      if (y < 250 && x - half < 300) x = 300 + half;
      x = clamp(x, half + 8, W - half - 8);
      // and clear of the shutter plaque, the condition tag and the "watching"
      // line in the middle, and of the heat cones on the right
      let yy = y;
      if (Math.abs(x - W / 2) < half + 72) yy = Math.max(yy, 256);
      if (x + half > W - 172 && yy < 150) x = W - 172 - half;
      // below any note card it would sit behind, and stacked above any word already
      // here, so two words never print over each other
      // (stacking goes up, unless a note pushed the word down: then it goes on down)
      let dir = -1;
      for (let tries = 0; tries < 16; tries++) {
        const under = (this.toastRects || []).find(([rx, ry, rw, rh]) => x + half > rx && x - half < rx + rw && yy > ry - 4 && yy - 20 < ry + rh);
        if (under) {
          yy = under[1] + under[3] + 24;
          dir = 1;
          continue;
        }
        const hit = placed.find((q) => Math.abs(q.x - x) < q.half + half && Math.abs(q.y - yy) < 22);
        if (!hit) break;
        yy = hit.y + dir * 24;
        if (yy < STRIP + 30) {
          dir = 1;
          yy = hit.y + 24;
        }
      }
      placed.push({ x, y: yy, half });
      clayText(g, p.text, x, yy, 18, p.color, a);
    }
    g.textAlign = 'left';
  }

  drawFore(g, cam, L) {
    const fx = -((cam * CW * 1.55) % FORE_W);
    g.save();
    g.globalAlpha = 0.92;
    g.imageSmoothingQuality = 'high';
    const y = H - 150 + 40;
    g.drawImage(this.fore, fx, y, FORE_W, 150);
    g.drawImage(this.fore, fx + FORE_W, y, FORE_W, 150);
    g.globalCompositeOperation = 'multiply';
    g.fillStyle = rgb(mix(L.tint, '#5a4148', 0.55));
    g.fillRect(0, y, W, 150);
    g.restore();
  }

  drawPost(g, now, stop, L, heat) {
    // vignette
    let gr = g.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 0.95);
    gr.addColorStop(0, 'rgba(0,0,0,0)');
    gr.addColorStop(1, `rgba(20,8,16,${(0.45 + L.night * 0.2).toFixed(2)})`);
    g.fillStyle = gr;
    g.fillRect(-10, -10, W + 20, H + 20);
    // heat haze: warm edge creeps in as Slip hardens
    if (heat > 40) {
      gr = g.createLinearGradient(0, 0, 0, H);
      const a = ((heat - 40) / 60) * 0.22;
      gr.addColorStop(0, `rgba(255,120,40,${a.toFixed(3)})`);
      gr.addColorStop(0.4, 'rgba(255,120,40,0)');
      g.fillStyle = gr;
      g.fillRect(0, 0, W, H);
    }
    // exposure flicker: stop-motion lights never quite match from frame to frame
    const f = (hash(this.smooth ? this.jit : stop, 31) - 0.5) * this.wob;
    g.fillStyle = f > 0 ? `rgba(255,250,235,${(f * 0.05).toFixed(3)})` : `rgba(0,0,0,${(-f * 0.06).toFixed(3)})`;
    g.fillRect(0, 0, W, H);
    // a light leak burns across the frame when a new reel is loaded
    const lt = now - this.leakT;
    if (lt >= 0 && lt < 1.3 && !this.calm) {
      const k = Math.floor(lt * 12) / 12;
      const lx = W * (1.2 - k * 1.1);
      g.save();
      g.globalCompositeOperation = 'lighter';
      gr = g.createRadialGradient(lx, H * 0.3, 20, lx, H * 0.4, W * 0.55);
      const a = Math.sin((k / 1.3) * Math.PI) * 0.55;
      gr.addColorStop(0, `rgba(255,200,120,${a.toFixed(3)})`);
      gr.addColorStop(0.4, `rgba(255,90,40,${(a * 0.6).toFixed(3)})`);
      gr.addColorStop(1, 'rgba(200,20,40,0)');
      g.fillStyle = gr;
      g.fillRect(0, 0, W, H);
      g.restore();
    }
    // now and then a hair gets caught in the gate for a few frames
    if (hash(stop >> 4, 909) > 0.86 && !this.calm) {
      const hx = hash(stop >> 4, 1) > 0.5 ? 60 + hash(stop >> 4, 2) * 80 : W - 140 + hash(stop >> 4, 3) * 80;
      const hy = 60 + hash(stop >> 4, 4) * (H - 160);
      g.strokeStyle = 'rgba(25,15,15,0.55)';
      g.lineWidth = 1.1;
      g.beginPath();
      g.moveTo(hx, hy);
      g.bezierCurveTo(hx + 20, hy - 30, hx - 14, hy - 50, hx + 8, hy - 80);
      g.stroke();
    }
    // grain
    g.save();
    g.globalAlpha = this.smooth ? 0.4 : 0.6;
    g.fillStyle = patternOf(g, this.grain[(this.smooth ? Math.floor(now * 8) : stop) % this.grain.length]);
    g.fillRect(0, 0, W, H);
    g.restore();
    // shutter: one dark frame, then a soft flash
    const dt = now - this.flashT;
    if (this.calm) {
      // no flash
    } else if (this.smooth) {
      // smooth film: no black frame (on a phone it read as the picture blinking
      // every shot), just the faintest warm lift as the shutter fires
      if (dt >= 0 && dt < 0.15) {
        g.fillStyle = `rgba(255,252,240,${(0.05 * (1 - dt / 0.15)).toFixed(3)})`;
        g.fillRect(0, 0, W, H);
      }
    } else if (dt >= 0 && dt < 0.045) {
      g.fillStyle = 'rgba(10,5,10,0.35)';
      g.fillRect(0, 0, W, H);
    } else if (dt >= 0.045 && dt < 0.2) {
      g.fillStyle = `rgba(255,252,240,${(0.16 * (1 - (dt - 0.045) / 0.155)).toFixed(3)})`;
      g.fillRect(0, 0, W, H);
    }
    if (now - this.hurtT < 0.12 && !this.calm) {
      g.fillStyle = 'rgba(255,60,40,0.12)';
      g.fillRect(0, 0, W, H);
    }
  }

  drawStrips(g, s, now) {
    g.fillStyle = '#141012';
    g.fillRect(0, 0, W, STRIP);
    g.fillRect(0, H - STRIP, W, STRIP);
    // sprocket holes advance one pitch per shot
    const pitch = 32;
    const p = this.shotProgress(now);
    const off = ((this.sprocket - 1 + (p < 1 ? (p < 0.5 ? 0.4 : 0.85) : 1)) * pitch) % pitch;
    g.fillStyle = '#e9e1d2';
    for (let x = -pitch; x < W + pitch; x += pitch) {
      const xx = x - off;
      roundRect(g, xx + 8, 6, 14, 11, 3);
      roundRect(g, xx + 8, H - 17, 14, 11, 3);
    }
    g.fillStyle = 'rgba(20,16,18,0.9)';
    g.fillRect(250, 4, 460, 16);
    g.fillRect(250, H - 20, 460, 16);
    g.font = `bold 12px ${MONO}`;
    g.fillStyle = '#f0b44a';
    g.textAlign = 'center';
    const reel = reelOf(s.step);
    g.fillText(`KILNFRAME  ·  REEL ${reel}  ·  FRAME ${String(s.step).padStart(4, '0')}`, W / 2, 16);
    g.fillText(`${(s.step / 12).toFixed(1)}s OF FOOTAGE AT 12 FPS`, W / 2, H - 8);
    g.textAlign = 'left';
  }

  // ------------------------------------------------------------ hud

  drawHud(g, s, now, stop, ui) {
    plaque(g, 16, 32, Math.max(190, 60 + s.maxMass * 22 + (s.glaze ? 24 : 0) + (s.cans || 0) * 22), s.clean > 0 ? 100 : 74, 10, 0.45);
    // score in chunky clay numerals
    clayText(g, String(s.score).padStart(6, '0'), 30, 66, 34, '#fff1d6', 1, 'left');
    // the ghost being raced: its lead over you, or yours over it
    if (ui.ghost) {
      const gh = ui.ghost;
      const gx = 16 + Math.max(190, 60 + s.maxMass * 22 + (s.glaze ? 24 : 0) + (s.cans || 0) * 22) + 8;
      plaque(g, gx, 32, 150, 46, 10, 0.45);
      g.font = `bold 11px ${MONO}`;
      g.fillStyle = 'rgba(216,232,255,0.8)';
      g.fillText(gh.done ? 'GHOST FINISHED' : `GHOST · ${gh.who.toUpperCase()}`.slice(0, 22), gx + 10, 49);
      const lead = -gh.lead;
      g.font = `bold 17px ${ROUND}`;
      g.fillStyle = lead >= 0 ? '#9fe8d8' : '#d8e8ff';
      g.fillText(lead >= 0 ? `you +${lead}` : `ghost +${-lead}`, gx + 10, 70);
    }
    // what the clay remembers, as three little badges beside the score
    if (s.marks) this.drawMarkBadges(g, s, now, stop);
    // hearts: one clay heart for every pellet of clay Slip has left
    const beat = now - (this.heartT ?? -9) < 0.5;
    for (let k = 0; k < s.maxMass; k++) {
      const x = 42 + k * 22;
      const filled = k < s.mass;
      const r = 8 * (beat && filled && k >= s.mass - (this.heartN || 0) ? 1 + 0.25 * Math.sin((now - this.heartT) * 18) : 1);
      const col = k < 2 && s.mass <= 2 ? '#d8483a' : '#c8563f';
      const heart = (cg, hx, hy) => {
        heartPath(cg, hx, hy, r);
        if (filled) clayFill(cg, this.tex, hx, hy, r, r, col, { wet: 0.5, seed: 200 + k, light: [0.5, -0.8], texAlpha: 0.12 });
        else {
          cg.strokeStyle = 'rgba(255,240,220,0.42)';
          cg.lineWidth = 1.5;
          cg.stroke();
        }
      };
      // a heart at rest is the same picture every frame
      if (r === 8) this.tile(g, filled ? `heart|${col}|${k}` : 'heart|empty', x - 14, 73, 28, 28, (cg) => heart(cg, 14, 14));
      else heart(g, x, 87);
    }
    // glaze coat: a little glossy shield after the pellets
    if (s.glaze) {
      const gx = 42 + s.maxMass * 22 + 4;
      g.beginPath();
      g.ellipse(gx, 88, 9, 10, 0, 0, TAU);
      clayFill(g, null, gx, 88, 9, 10, '#2f8f88', { wet: 1, gloss: 1, light: [0.5, -0.8] });
    }
    // film cans for a reshoot: little reels after the pellets
    for (let k = 0; k < (s.cans || 0); k++) {
      const cx = 42 + s.maxMass * 22 + (s.glaze ? 24 : 0) + 8 + k * 22;
      this.drawCan(g, cx, 88, 9, now - (this.canT || -9) < 1 && k === s.cans - 1 && stop % 2 === 0);
    }
    if (s.soggy > 0) {
      g.font = `bold 13px ${CHALK}`;
      g.fillStyle = '#d7b8ff';
      g.fillText('soggy', 150, 120 + (stop % 2));
    }
    const cm = streakOf(s);
    if (cm > 1) {
      const pulse = (stop >> 1) % 2 ? 1 : 0.85;
      clayText(g, `STREAK x${cm}`, 30, 120, 17, '#9fe8d8', pulse, 'left');
    } else if (s.clean > 0) {
      g.fillStyle = 'rgba(255,240,220,0.55)';
      g.font = `bold 12px ${ROUND}`;
      const st = streakStep(s);
      g.fillText(`clean frames ${s.clean % st}/${st}`, 32, 118);
    }

    this.drawCones(g, s, stop);
    if (s.noticed && s.alive && (ui.mode === 'play' || ui.mode === 'paused')) this.drawNoticed(g, s, now);
    if (ui.studio && (ui.mode === 'play' || ui.mode === 'paused')) this.drawStudio(g, s, now, ui);
    this.drawShutter(g, ui.shutter, ui.waiting, !!(s.caster || s.gallery));
    if (s.alive && !ui.waiting && ui.mode === 'play' && ui.clocked !== false && !ui.held) this.drawShutterNear(g, ui.shutter);
    if (ui.held && ui.mode === 'play') this.drawHoldRing(g, ui.held);
    this.drawJob(g, s, now, stop);
    this.drawShelf(g, s.pots, W - 166, 160, 146, 8);

    this.drawReelTag(g, s, stop);
    this.drawCondition(g, s);
    if (s.mode === 'rehearsal') this.drawTip(g, s, now, stop, ui);
    if (s.mode === 'puzzle' && ui.puzzle) this.drawPuzzleBar(g, s, now, stop, ui.puzzle);
    this.drawToolRow(g, s, now, stop);
    // the boss bars stack up from the bottom: two of them in an encore finale
    // the boss bars sit along the bottom: side by side when two bosses team up
    const bars = [s.boss && 'pug', s.director && 'applause', s.kiln && 'firing', s.caster && 'caster', s.gallery && 'gallery'].filter(Boolean);
    bars.forEach((b, k) => {
      const x = bars.length > 1 ? W / 2 - 310 + k * 320 : W / 2 - 150;
      if (b === 'pug') this.drawPugBar(g, s, stop, H - 58, x);
      if (b === 'applause') this.drawApplause(g, s, stop, H - 58, x);
      if (b === 'firing') this.drawFiringBar(g, s, H - 58, x);
      if (b === 'caster' || b === 'gallery') this.drawBossBar(g, s, b, H - 58, x);
      // on a campaign take, how the kinder way past this boss is going
      if (s.kindWays && bars.length === 1) this.drawKindTag(g, s, b, H - 58, x - 192, stop);
    });
    if (bars.length && lateIn(s.pos) && ui.mode !== 'leader') {
      g.textAlign = 'center';
      g.font = `bold 12px ${MONO}`;
      g.fillStyle = (stop >> 2) % 2 ? '#ff7a5a' : '#ffd0a0';
      g.fillText('LAST STRETCH', W / 2, H - 66);
      g.textAlign = 'left';
    }

    if (ui.hints && ui.mode === 'play') {
      g.textAlign = 'center';
      g.font = `bold 14px ${ROUND}`;
      g.fillStyle = 'rgba(255,245,225,0.85)';
      g.fillText(ui.hints, W / 2, H - 36);
      g.textAlign = 'left';
    }
  }

  // This reel's commission, chalked on a scrap of slate under the score.
  drawJob(g, s, now, stop) {
    const job = s.commission;
    if (!job) return;
    const y = s.clean > 0 ? 142 : 116;
    g.font = `bold 13px ${CHALK}`;
    const label = job.done ? 'done!' : `${Math.min(job.prog, job.need)}/${job.need}`;
    const dare = s.dare && s.dare.reel === reelOf(s.step) ? s.dare : null;
    const dareLine = dare ? this.dareLine(s, dare) : '';
    g.font = `bold 13px ${CHALK}`;
    const w = Math.max(190, g.measureText(job.text).width + 28, dare ? g.measureText(dareLine).width + 28 : 0);
    g.save();
    g.translate(16, y);
    g.rotate(-0.01);
    g.fillStyle = 'rgba(38,44,42,0.82)';
    roundRect(g, 0, 0, w, dare ? 62 : 44, 6);
    if (dare) {
      const flash = now - (this.dareT || -9) < 0.8 && stop % 2 === 0;
      g.font = `bold 13px ${CHALK}`;
      g.fillStyle = dare.broken ? (flash ? '#ffffff' : 'rgba(255,154,122,0.85)') : '#ffd36a';
      g.fillText(dareLine, 10, 54);
      if (dare.broken) {
        g.strokeStyle = 'rgba(255,154,122,0.8)';
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(8, 50);
        g.lineTo(14 + g.measureText(dareLine).width, 49);
        g.stroke();
      }
    }
    g.fillStyle = job.done ? '#9fe8d8' : 'rgba(240,180,74,0.95)';
    g.font = `bold 11px ${MONO}`;
    g.fillText(`REEL ${job.reel} JOB  ·  +${200 + 100 * job.reel}`, 10, 15);
    g.font = `bold 13px ${CHALK}`;
    g.fillStyle = job.done ? 'rgba(239,230,214,0.6)' : '#efe6d6';
    g.fillText(job.text, 10, 34);
    if (job.done) {
      g.strokeStyle = 'rgba(159,232,216,0.8)';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(8, 30);
      g.lineTo(14 + g.measureText(job.text).width, 29);
      g.stroke();
    }
    g.textAlign = 'right';
    const pop = now - this.jobT < 0.6 && stop % 2 === 0;
    g.fillStyle = job.done ? (pop ? '#ffffff' : '#9fe8d8') : '#f0b44a';
    g.font = `bold 12px ${MONO}`;
    g.fillText(label, w - 10, 15);
    g.restore();
    g.textAlign = 'left';
  }

  // A film can: a little reel of film, for a reshoot.
  drawCan(g, x, y, r, lit = false) {
    g.fillStyle = lit ? '#ffe27a' : '#b8c0c8';
    g.beginPath();
    g.arc(x, y, r, 0, TAU);
    g.fill();
    g.fillStyle = 'rgba(30,24,28,0.85)';
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * TAU - Math.PI / 2;
      g.beginPath();
      g.arc(x + Math.cos(a) * r * 0.5, y + Math.sin(a) * r * 0.5, r * 0.24, 0, TAU);
      g.fill();
    }
    g.beginPath();
    g.arc(x, y, r * 0.16, 0, TAU);
    g.fill();
  }

  // The frame that would end the take: reshoot it with a film can, or cut.
  drawBrink(g, s, now, stop, ui) {
    const t = now - (ui.brinkAt || now);
    this.dim(g, Math.min(0.6, t * 2));
    g.save();
    g.textAlign = 'center';
    clayText(g, s.cause === 'fired' ? 'FIRED SOLID... OR WAS IT?' : 'CRUMBLED... OR WAS IT?', W / 2, 170, 34, '#fff1d6', 1, 'center');
    g.font = `17px ${CHALK}`;
    g.fillStyle = '#efe6d6';
    const left = s.cans - 1;
    g.fillText(`Spend a film can to reshoot that frame. ${left ? `You'd keep ${left} more.` : 'It is your last one.'}`, W / 2, 206);
    // the two choices
    const bw = 230;
    const bh = 56;
    const y = 250;
    [['reshoot', '● RESHOOT', '#2f8f88'], ['cut', '✕ LET IT STAND', 'rgba(239,230,214,0.16)']].forEach(([id, label, col], k) => {
      const x = W / 2 - bw - 12 + k * (bw + 24);
      g.fillStyle = col;
      roundRect(g, x, y, bw, bh, 12);
      if (k === 0 && (stop >> 2) % 2) {
        g.strokeStyle = '#ffe27a';
        g.lineWidth = 3;
        g.beginPath();
        roundRectPath(g, x, y, bw, bh, 12);
        g.stroke();
      }
      g.font = `bold 20px ${ROUND}`;
      g.fillStyle = '#fff1d6';
      g.fillText(label, x + bw / 2, y + 36);
      this.hits.push({ id, x, y, w: bw, h: bh });
    });
    for (let k = 0; k < s.cans; k++) this.drawCan(g, W / 2 - (s.cans - 1) * 14 + k * 28, 340, 11, k === s.cans - 1 && stop % 2 === 0);
    // a sweep hand counting down to letting it stand
    const frac = clamp(t / (ui.brinkSecs || 10), 0, 1);
    g.strokeStyle = 'rgba(255,255,255,0.5)';
    g.lineWidth = 3;
    g.beginPath();
    g.arc(W / 2, 390, 14, -Math.PI / 2, -Math.PI / 2 + frac * TAU);
    g.stroke();
    g.restore();
    g.textAlign = 'left';
  }

  // The take goes back a frame: a scratchy rewind and the word.
  onReshoot(s, now) {
    this.camFrom = this.cam(now);
    this.camTo = s.pos;
    this.airH = s.form === 'spring' ? (s.air === 1 ? 128 : 92) : 0;
    this.prevH = this.airH;
    this.overT = this.firedT = -10;
    this.reshootT = now;
    this.shotT0 = now;
  }

  // BACK: the camera slides back to the frame wound back to, under a rewind flash
  onBack(s, now, left) {
    if (left === 'none' || left === 'start') {
      this.backNoteT = now;
      this.backNote = left === 'none' ? 'NO BACKS LEFT THIS REEL' : 'NOTHING TO WIND BACK';
      return;
    }
    this.camFrom = this.cam(now);
    this.camTo = s.pos;
    this.airH = s.form === 'spring' ? (s.air === 1 ? 128 : 92) * (s.lane === 'high' ? 0.35 : 1) : 0;
    this.prevH = this.airH;
    this.overT = this.firedT = -10;
    this.backT = now;
    this.backLeft = left;
    this.shotT0 = now;
  }

  drawBack(g, now, stop) {
    const t = now - (this.backT ?? -10);
    if (t < 0.6) {
      g.save();
      g.globalAlpha = 1 - t / 0.6;
      g.fillStyle = `rgba(255,236,200,${stop % 2 ? 0.08 : 0.03})`;
      g.fillRect(0, STRIP, W, H - STRIP * 2);
      const sub = this.backLeft === 'free' ? 'free here' : `${this.backLeft} left this reel  ·  -25`;
      clayText(g, 'BACK', W / 2 + 18, H / 2 - 60, 30, '#ffe9b8', 1, 'center');
      // a rewind mark, drawn (not every phone has the arrow letters)
      g.fillStyle = '#ffe9b8';
      g.strokeStyle = 'rgba(60,30,20,0.7)';
      g.lineWidth = 2;
      for (const dx of [-74, -56]) {
        g.beginPath();
        g.moveTo(W / 2 + dx + 18, H / 2 - 82);
        g.lineTo(W / 2 + dx, H / 2 - 70);
        g.lineTo(W / 2 + dx + 18, H / 2 - 58);
        g.closePath();
        g.stroke();
        g.fill();
      }
      clayText(g, sub, W / 2, H / 2 - 30, 14, '#f3e7d3', 1, 'center');
      g.restore();
      g.textAlign = 'left';
    }
    const n = now - (this.backNoteT ?? -10);
    if (n < 1.2) {
      g.save();
      g.globalAlpha = Math.min(1, (1.2 - n) * 3);
      clayText(g, this.backNote, W / 2, H / 2 - 50, 18, '#ffd6a0', 1, 'center');
      g.restore();
      g.textAlign = 'left';
    }
  }

  drawReshoot(g, now, stop) {
    if (now - (this.reshootT ?? -10) > 0.8) return;
    g.save();
    g.fillStyle = `rgba(255,255,255,${stop % 2 ? 0.1 : 0.03})`;
    g.fillRect(0, STRIP, W, H - STRIP * 2);
    g.strokeStyle = 'rgba(255,255,255,0.35)';
    for (let k = 0; k < 6; k++) {
      const x = hash(stop, k + 9) * W;
      g.beginPath();
      g.moveTo(x, STRIP);
      g.lineTo(x + 4, H - STRIP);
      g.stroke();
    }
    clayText(g, 'RESHOOT!', W / 2, H / 2 - 40, 38, '#ffe27a', 1, 'center');
    g.restore();
    g.textAlign = 'left';
  }

  // The dare's line on the job card: what it asks, and how it stands.
  dareLine(s, d) {
    const info = dareInfo(d.id);
    if (d.broken) return `DARE: ${info.name.toLowerCase()} (broken)`;
    const state = d.id === 'hot' ? (tierOf(s.heat) >= 1 ? ' (hot enough now)' : ' (too soft now)') : d.id === 'potter' ? ` (${Math.min(1, d.pots)}/1)` : '';
    return `DARE: ${info.name.toLowerCase()}${state}  ·  +${darePay(d.reel, d.id)}`;
  }

  // A plank with the pots you've fired this take standing on it.
  drawShelf(g, pots, x, y, w, max) {
    if (!pots.length) return;
    plaque(g, x - 4, y - 6, w + 8, 44, 8, 0.45);
    g.fillStyle = '#8b5e3f';
    g.fillRect(x, y + 28, w, 6);
    g.fillStyle = 'rgba(255,230,200,0.35)';
    g.fillRect(x, y + 28, w, 1.5);
    const show = pots.slice(-max);
    const step = Math.min(18, (w - 16) / Math.max(1, show.length));
    show.forEach((p, k) => {
      const px = x + 12 + k * step;
      const col = p.glazed ? '#2f8f88' : p.tier === 2 ? '#e8cfb0' : '#c98d66';
      firedPot(g, this.tex, px, y + 28, p.tier === 2 ? 24 : 18, 14, col, p.glazed, k + 11);
    });
    if (pots.length > max) {
      g.font = `bold 11px ${MONO}`;
      g.fillStyle = '#f0b44a';
      g.textAlign = 'right';
      g.fillText(`${pots.length}`, x + w - 2, y + 8);
      g.textAlign = 'left';
    }
  }

  drawCones(g, s, stop) {
    // pyrometric witness cones, the way potters read a kiln: each one slumps
    // over when the heat passes its mark (leather-hard, bone-dry, fired)
    const x0 = W - 150;
    const y0 = 100;
    plaque(g, x0 - 16, 32, 146, 96, 10, 0.45);
    this.tile(g, 'cones|plate', x0 - 12, y0 - 8, 124, 24, (cg) => {
      cg.beginPath();
      cg.ellipse(62, 12, 58, 9, 0, 0, TAU);
      clayFill(cg, this.tex, 62, 12, 58, 9, '#b49274', { wet: 0, texAlpha: 0.2, seed: 3 });
    });
    const marks = [40, 75, 100];
    marks.forEach((m, k) => {
      // each cone slumps in 24 held steps, each one drawn once and kept
      const bend = Math.round(clamp((s.heat - (m - 22)) / 22, 0, 1) * 24) / 24;
      const cx = x0 + 14 + k * 36;
      const col = ['#e9d38c', '#f0a860', '#e2604a'][k];
      this.tile(g, `cone|${k}|${bend}`, cx - 30, y0 - 50, 80, 60, (cg) => {
        cg.translate(30, 50);
        cg.rotate(bend * 1.25);
        cg.beginPath();
        cg.moveTo(-8, 0);
        cg.quadraticCurveTo(-4 + bend * 6, -24, 2 + bend * 8, -42 + bend * 6);
        cg.lineTo(8, 0);
        cg.closePath();
        clayFill(cg, this.tex, 0, -20, 8, 20, col, { wet: 0.1, seed: k + 1, light: [0.5, -0.8], texAlpha: 0.15 });
      });
    });
    // the bar and tier read-out
    const tier = tierOf(s.heat);
    const T_ = HEAT_TIERS[tier];
    g.fillStyle = 'rgba(255,255,255,0.15)';
    g.fillRect(x0 - 6, y0 + 18, 120, 6);
    const hot = s.heat > 85 && stop % 2 === 0;
    g.fillStyle = hot ? '#ffffff' : rgb(ramp([[0, '#5cc4f0'], [40, '#f0a860'], [75, '#ff6a4a'], [100, '#ff2a2a']], s.heat));
    g.fillRect(x0 - 6, y0 + 18, 1.2 * s.heat, 6);
    g.font = `bold 12px ${ROUND}`;
    g.fillStyle = '#fff1d6';
    g.fillText(`${T_.name.toUpperCase()}  x${T_.mult}`, x0 - 6, 50);
  }

  // a little dial on the bench under Slip, where your eyes already are, that
  // empties as the shutter runs out (the ticking is off while sound is off)
  drawShutterNear(g, frac) {
    const left = clamp(1 - frac, 0, 1);
    const cx = PX;
    const cy = FY + 30;
    const r = 9;
    g.save();
    g.lineCap = 'round';
    g.lineWidth = 4;
    g.strokeStyle = 'rgba(20,12,16,0.45)';
    g.beginPath();
    g.arc(cx, cy, r, 0, TAU);
    g.stroke();
    g.strokeStyle = left < 0.3 ? SIG.warn : 'rgba(246,231,200,0.9)';
    g.beginPath();
    g.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + TAU * left);
    g.stroke();
    g.restore();
  }

  // Tap or hold: a press that is still down fills a ring under Slip in its shape's
  // colour; when it closes, the big move goes
  drawHoldRing(g, held) {
    const cx = PX;
    const cy = FY + 30;
    g.save();
    g.lineCap = 'round';
    g.lineWidth = 5;
    g.strokeStyle = 'rgba(20,12,16,0.5)';
    g.beginPath();
    g.arc(cx, cy, 11, 0, TAU);
    g.stroke();
    g.strokeStyle = FORM_TINT[held.form] || '#ffe27a';
    g.beginPath();
    g.arc(cx, cy, 11, -Math.PI / 2, -Math.PI / 2 + TAU * held.p);
    g.stroke();
    g.font = `bold 10px ${MONO}`;
    g.textAlign = 'center';
    g.fillStyle = '#efe6d6';
    g.fillText(held.p >= 0.5 ? 'HOLD' : '', cx, cy + 26);
    g.textAlign = 'left';
    g.restore();
  }

  drawShutter(g, frac, waiting, see = false) {
    const cx = W / 2;
    const cy = 64;
    const R = 24;
    // a plaque behind the dial and its labels, so they read over the busy wall
    // (see-through when moulds or pots hang up here, so they stay in view)
    if (see) {
      g.save();
      g.globalAlpha = 0.45;
    }
    plaque(g, cx - 62, 34, 124, 92, 14, 0.5);
    if (see) g.restore();
    g.fillStyle = 'rgba(20,12,16,0.55)';
    g.beginPath();
    g.arc(cx, cy, R + 6, 0, TAU);
    g.fill();
    // iris blades close as the shutter runs out
    const open = waiting ? 1 : clamp(1 - frac, 0, 1);
    const ri = R * (0.12 + 0.88 * open);
    g.save();
    g.beginPath();
    g.arc(cx, cy, R, 0, TAU);
    g.clip();
    g.fillStyle = frac > 0.7 && !waiting ? '#7a2a24' : '#3b3438';
    g.fillRect(cx - R, cy - R, R * 2, R * 2);
    g.fillStyle = waiting ? '#2f8f88' : '#f6e7c8';
    g.beginPath();
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * TAU + open * 0.9;
      const x = cx + Math.cos(a) * ri;
      const y = cy + Math.sin(a) * ri;
      k === 0 ? g.moveTo(x, y) : g.lineTo(x, y);
    }
    g.closePath();
    g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.35)';
    g.lineWidth = 1;
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * TAU + open * 0.9;
      g.beginPath();
      g.moveTo(cx + Math.cos(a) * ri, cy + Math.sin(a) * ri);
      g.lineTo(cx + Math.cos(a + 1.2) * R, cy + Math.sin(a + 1.2) * R);
      g.stroke();
    }
    g.restore();
    g.font = `bold 10px ${MONO}`;
    g.fillStyle = '#f0b44a';
    g.textAlign = 'center';
    g.fillText(waiting ? 'READY' : 'SHUTTER', cx, cy + R + 16);
    g.textAlign = 'left';
  }

  drawBanner(g, now) {
    const t = now - this.banner.t0;
    if (t > 2.4) {
      this.banner = null;
      return;
    }
    if (t < 0) return;
    const k = this.smooth ? t * 12 : Math.floor(t * 12);
    const y = 190 + (k < 3 ? (3 - k) * -20 : 0);
    g.save();
    g.translate(W / 2, y);
    g.rotate(-0.03);
    g.font = `16px ${CHALK}`;
    const bw = Math.max(340, g.measureText(this.banner.sub).width + 40);
    g.fillStyle = 'rgba(20,14,16,0.85)';
    roundRect(g, -bw / 2, -38, bw, 76, 8);
    g.textAlign = 'center';
    clayText(g, this.banner.text, 0, 4, 32, '#f0b44a', 1, 'center');
    g.font = `16px ${CHALK}`;
    g.fillStyle = '#efe6d6';
    g.fillText(this.banner.sub, 0, 28);
    g.restore();
    g.textAlign = 'left';
  }

  // ------------------------------------------------------------ fourth-take extras

  // The director's cue card: a little chalk slate on a stick over the frame,
  // showing the pose to hold as the shutter fires there.
  drawCue(g, s, col, cx, i, stop) {
    if (!s.director) return;
    const past = i <= s.pos;
    const near = i - s.pos;
    const y = FY - 196 + ((stop >> 2) % 2) * 2;
    g.save();
    g.globalAlpha = past ? 0.35 : 1;
    g.strokeStyle = '#6b4a35';
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(cx, y + 28);
    g.lineTo(cx, BENCH_BACK + 4);
    g.stroke();
    g.beginPath();
    roundRectPath(g, cx - 26, y - 24, 52, 52, 6);
    clayFill(g, this.tex, cx, y + 2, 26, 26, near === 1 ? '#3a4a44' : '#2c3230', { wet: 0, texAlpha: 0.12, seed: i, light: [0.5, -0.8] });
    g.strokeStyle = near === 1 && !past ? '#ffe27a' : 'rgba(239,230,214,0.6)';
    g.lineWidth = 2;
    g.beginPath();
    roundRectPath(g, cx - 26, y - 24, 52, 52, 6);
    g.stroke();
    // the pose, in chalk
    g.fillStyle = '#efe6d6';
    g.strokeStyle = '#efe6d6';
    g.lineWidth = 3;
    if (col.cue === 'ball') {
      g.beginPath();
      g.arc(cx, y + 4, 12, 0, TAU);
      g.fill();
    } else if (col.cue === 'flat') {
      g.beginPath();
      g.ellipse(cx, y + 10, 18, 6, 0, 0, TAU);
      g.fill();
    } else {
      // a leap: a coil with an arc over it
      g.beginPath();
      g.ellipse(cx, y + 12, 8, 4, 0, 0, TAU);
      g.ellipse(cx, y + 4, 7, 4, 0, 0, TAU);
      g.stroke();
      g.beginPath();
      g.arc(cx, y + 6, 18, Math.PI * 1.15, Math.PI * 1.85);
      g.stroke();
    }
    g.font = `bold 9px ${MONO}`;
    g.textAlign = 'center';
    g.fillStyle = '#f0b44a';
    g.fillText(col.cue === 'spring' ? 'LEAP' : col.cue.toUpperCase(), cx, y - 12);
    g.textAlign = 'left';
    g.restore();
  }

  // The director: a clay figure in a beret with a megaphone, perched on a
  // tall chair at the right of the picture. Mood follows the applause.
  drawDirector(g, s, now, stop) {
    const d = s.director;
    if (!d) return;
    // Ivo in his director's chair, megaphone in hand. With the great kiln behind
    // him he pulls his chair out in front of it.
    const x = s.kiln ? W - 400 : W - 130;
    const y = FY - 70;
    const happy = d.applause >= 4;
    const cross = d.applause <= 1;
    const shout = now - this.cueT < 0.5;
    const bob = this.smooth ? Math.sin(now * 2.6) * 1.2 : (stop >> 2) % 2;
    const lk = this.L.key;
    g.save();
    // his own lamp: a warm pool of light so he reads against the night class
    g.save();
    g.globalCompositeOperation = 'lighter';
    const pool = g.createRadialGradient(x, y - 20, 10, x, y - 10, 150);
    pool.addColorStop(0, 'rgba(255,214,150,0.28)');
    pool.addColorStop(1, 'rgba(255,190,120,0)');
    g.fillStyle = pool;
    g.fillRect(x - 160, y - 170, 320, 260);
    g.restore();
    castShadow(g, x, FY + 4, 40, 90, lk, 0.3);
    // drawn a size up, anchored where the chair legs meet the bench
    g.translate(x, FY + 6);
    g.scale(1.4, 1.4);
    g.translate(-x, -FY - 6);
    // the chair, drawn once: a folding director's chair, red canvas on a wood frame
    this.tile(g, 'director|chair', x - 40, y - 34, 80, FY + 10 - (y - 34), (cg) => {
      const ox = 40 - x;
      const oy = 34 - y;
      cg.translate(ox, oy);
      const wood = (x0, y0, x1, y1, wdt) => {
        cg.lineCap = 'round';
        cg.strokeStyle = '#3a2214';
        cg.lineWidth = wdt + 1.6;
        cg.beginPath();
        cg.moveTo(x0, y0);
        cg.lineTo(x1, y1);
        cg.stroke();
        cg.strokeStyle = '#8a5a34';
        cg.lineWidth = wdt;
        cg.stroke();
        cg.strokeStyle = 'rgba(255,220,170,0.35)';
        cg.lineWidth = 1;
        cg.beginPath();
        cg.moveTo(x0 - 1, y0);
        cg.lineTo(x1 - 1, y1);
        cg.stroke();
      };
      // crossed legs, front and back
      wood(x - 26, FY + 6, x + 20, y + 30, 4.5);
      wood(x + 26, FY + 6, x - 20, y + 30, 4.5);
      wood(x - 24, y + 30, x + 24, y + 30, 4);
      // back posts
      wood(x + 24, y + 30, x + 26, y - 30, 4);
      // canvas seat and back, with the word on it
      const canvas = (cx0, cy0, w, h) => {
        const gr = cg.createLinearGradient(0, cy0, 0, cy0 + h);
        gr.addColorStop(0, '#c23a2e');
        gr.addColorStop(1, '#7a1e18');
        cg.fillStyle = gr;
        cg.fillRect(cx0, cy0, w, h);
        cg.fillStyle = 'rgba(255,220,200,0.18)';
        cg.fillRect(cx0, cy0, w, 1.5);
      };
      canvas(x - 28, y + 22, 56, 9);
      canvas(x + 14, y - 28, 14, 30);
      cg.save();
      cg.translate(x + 21, y - 13);
      cg.rotate(Math.PI / 2);
      cg.fillStyle = '#ffe9c8';
      cg.font = `bold 6px ${MONO}`;
      cg.textAlign = 'center';
      cg.fillText('DIRECTOR', 0, 2);
      cg.restore();
    });
    // body: a navy turtleneck, a mustard scarf, a hand on his knee
    lump(g, this.tex, x, y + 2 - bob, 21, 26, '#33384a', 81, 0, { wet: 0.15, light: lk, rim: [hex(this.L.rim), 0.35, [0.9, -0.2]] });
    g.lineCap = 'round';
    g.strokeStyle = '#c89a2e';
    g.lineWidth = 7;
    g.beginPath();
    g.moveTo(x - 14, y - 18 - bob);
    g.quadraticCurveTo(x - 2, y - 10 - bob, x + 12, y - 18 - bob);
    g.stroke();
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(x - 6, y - 14 - bob);
    g.quadraticCurveTo(x - 12, y + 2 - bob, x - 9, y + 12 - bob);
    g.stroke();
    g.strokeStyle = 'rgba(255,240,190,0.35)';
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(x - 12, y - 20 - bob);
    g.quadraticCurveTo(x - 2, y - 13 - bob, x + 10, y - 20 - bob);
    g.stroke();
    // legs crossed at the knee, in grey trousers
    g.strokeStyle = '#4a4e5a';
    g.lineWidth = 10;
    g.beginPath();
    g.moveTo(x - 2, y + 24);
    g.lineTo(x - 22, y + 26);
    g.lineTo(x - 24, FY - 2);
    g.stroke();
    softBlobAt(g, x - 27, FY - 1, 8, 4, [40, 30, 28]);
    // the free hand: on his knee, or clapping when the take is going well
    const clap = happy && (stop >> 2) % 2 === 0;
    softBlobAt(g, clap ? x - 20 : x - 16, clap ? y - 4 - bob : y + 18, 5.5, 5, [217, 154, 120]);
    // head
    const hx = x - 4;
    const hy = y - 34 - bob;
    lump(g, this.tex, hx, hy, 17, 17, '#d99a78', 82, 0, { wet: 0.25, light: lk, rim: [hex(this.L.rim), 0.3, [0.9, -0.2]] });
    softBlobAt(g, hx - 16, hy + 2, 4, 5, [200, 136, 104]); // nose, turned to the action
    softBlobAt(g, hx + 13, hy + 1, 3.5, 5, [204, 140, 110]); // ear
    // beret, with its little stalk
    lump(g, this.tex, hx + 2, hy - 15, 19, 7, '#a82626', 83, 0, { wet: 0.2, light: lk });
    g.strokeStyle = '#7a1a1a';
    g.lineWidth = 2.5;
    g.beginPath();
    g.moveTo(hx + 2, hy - 21);
    g.lineTo(hx + 1, hy - 26);
    g.stroke();
    // eyes: two beads, like Slip's, looking at the action
    for (const ex of [hx - 11, hx - 3]) {
      if (cross) {
        g.fillStyle = '#1a1010';
        g.fillRect(ex - 2, hy - 2, 4.5, 2.2);
      } else {
        g.fillStyle = '#140c0c';
        g.beginPath();
        g.ellipse(ex, hy - 1, 2.2, 3, 0, 0, TAU);
        g.fill();
        g.fillStyle = 'rgba(255,255,255,0.8)';
        g.beginPath();
        g.arc(ex - 0.7, hy - 2.2, 0.8, 0, TAU);
        g.fill();
      }
    }
    // brows: knotted when the take is going badly
    g.strokeStyle = '#3a2418';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(hx - 14, hy - 7 + (cross ? 0 : 1));
    g.lineTo(hx - 8, hy - 6 + (cross ? 1.5 : 0));
    g.moveTo(hx - 6, hy - 6 + (cross ? 1.5 : 0));
    g.lineTo(hx, hy - 7 + (cross ? 0 : 1));
    g.stroke();
    // mouth
    g.strokeStyle = '#3a1410';
    g.lineWidth = 2;
    g.beginPath();
    if (shout) {
      g.fillStyle = '#3a1410';
      g.ellipse(hx - 8, hy + 8, 3.5, 3, 0, 0, TAU);
      g.fill();
    } else if (happy) g.arc(hx - 8, hy + 5, 4, 0.2, Math.PI - 0.2);
    else if (cross) g.arc(hx - 8, hy + 11, 4, Math.PI + 0.3, -0.3);
    else {
      g.moveTo(hx - 11, hy + 8);
      g.lineTo(hx - 5, hy + 8);
    }
    g.stroke();
    // the megaphone, raised to call a cue
    g.save();
    g.translate(x - 18, y - 20 - bob);
    g.rotate(shout ? -0.55 : 0.35);
    softBlobAt(g, 2, 2, 5.5, 5, [217, 154, 120]);
    g.beginPath();
    g.moveTo(0, -4.5);
    g.lineTo(-32, -15);
    g.lineTo(-32, 15);
    g.lineTo(0, 4.5);
    g.closePath();
    clayFill(g, this.tex, -16, 0, 16, 13, '#ece2c8', { wet: 0.1, light: lk });
    g.fillStyle = '#b02a2a';
    g.beginPath();
    g.moveTo(-20, -10.5);
    g.lineTo(-25, -12.4);
    g.lineTo(-25, 12.4);
    g.lineTo(-20, 10.5);
    g.closePath();
    g.fill();
    g.fillStyle = '#2a2020';
    g.beginPath();
    g.ellipse(-32, 0, 3.5, 15, 0, 0, TAU);
    g.fill();
    g.restore();
    if (shout) {
      g.strokeStyle = 'rgba(255,248,230,0.85)';
      g.lineWidth = 2.2;
      for (let k = 0; k < 3; k++) {
        g.beginPath();
        g.arc(x - 60, y - 48, 8 + k * 8, Math.PI * 0.85, Math.PI * 1.35);
        g.stroke();
      }
    }
    g.restore();
  }

  drawApplause(g, s, stop, y = H - 58, x = W / 2 - 150) {
    const d = s.director;
    plaque(g, x, y, 300, 30, 8, 0.6);
    g.font = `bold 12px ${MONO}`;
    g.fillStyle = d.applause <= 1 && stop % 2 ? '#ffffff' : '#ffe27a';
    g.fillText('APPLAUSE', x + 10, y + 19);
    for (let k = 0; k < APPLAUSE_MAX; k++) {
      const on = k < d.applause;
      const cx = x + 100 + k * 20;
      const cy = y + 15;
      g.fillStyle = on ? (d.applause <= 1 ? '#ff7a5a' : '#ffe27a') : 'rgba(255,255,255,0.14)';
      g.beginPath();
      for (let p = 0; p < 10; p++) {
        const r = p % 2 ? 3.2 : 7.5;
        const a = -Math.PI / 2 + (p * Math.PI) / 5;
        p ? g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r) : g.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      }
      g.closePath();
      g.fill();
    }
    g.textAlign = 'right';
    g.fillStyle = '#efe6d6';
    g.fillText(`${d.hits} hit`, x + 290, y + 19);
    g.textAlign = 'left';
  }

  // a small chalk tag for this reel's studio condition, under the reel number
  drawCondition(g, s) {
    const c = conditionInfo(s.cond);
    if (!c) return;
    g.font = `bold 13px ${CHALK}`;
    const w = g.measureText(c.name).width + 22;
    plaque(g, W / 2 - w / 2, 128, w, 22, 6, 0.55);
    g.fillStyle = { humid: '#9fd8ff', draught: '#cfe6ff', rush: '#ffb25a', heatwave: '#ff8a5a', powercut: '#d7c8ff', critic: '#ffe27a', ropework: '#ffd9a0' }[c.id] || '#ffe9c8';
    g.textAlign = 'center';
    g.fillText(c.name, W / 2, 144);
    g.textAlign = 'left';
  }

  // rain on the windows on a humid day (the wall hides it everywhere else)
  drawRain(g, stop) {
    g.save();
    g.strokeStyle = 'rgba(210,230,255,0.45)';
    g.lineWidth = 1.2;
    const k = stop >> 1;
    for (let i = 0; i < 90; i++) {
      const x = (hash(i, 61) * (W + 100) + k * 7) % (W + 100) - 50;
      const y = STRIP + ((hash(i, 62) * 300 + k * 37) % 300);
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x - 5, y + 16);
      g.stroke();
    }
    g.fillStyle = 'rgba(40,50,70,0.18)';
    g.fillRect(0, STRIP, W, 300);
    g.restore();
  }

  // The studio cat, asleep on top of the warm kiln. It wakes when Slip gets
  // hot or the pugmill comes close, and jumps at a bite or a booing.
  drawCat(g, kx, ky, s, now, stop) {
    const alarm = now - this.pugT < 1.2 || now - this.booT < 1.2;
    const awake = alarm || s.heat >= 75 || (s.boss && s.boss.gap < 2.5) || (s.director && now - this.cueT < 0.6);
    const hop = alarm ? [0, -14, -20, -12, -4, 0][clamp(Math.floor((now - Math.max(this.pugT, this.booT)) * 12), 0, 5)] : 0;
    const x = kx + 30;
    const y = ky - 2 + hop;
    const fur = '#5a4a44';
    g.save();
    // tail, flicking on twos
    g.strokeStyle = fur;
    g.lineWidth = 5;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(x + 18, y - 6);
    const flick = (stop >> 1) % 4 === 0 ? -10 : (stop >> 1) % 4 === 2 ? 6 : 0;
    g.quadraticCurveTo(x + 34, y - 4, x + 36 + flick * 0.3, y - 16 + flick);
    g.stroke();
    const hy = awake ? y - 24 : y - 14;
    const hx = x - 18;
    // body, head and ears: a handful of held poses, each sculpted once per light
    const boil = (stop >> 3) % 3;
    this.tile(g, `cat|${awake}|${boil}|${this.lightGen}`, x - 34, y - 46, 64, 52, (cg) => {
      const ox = 34 - x;
      const oy = 46 - y;
      cg.translate(ox, oy);
      lump(cg, this.tex, x, y - 10, 22, 11, fur, 91, boil, { wet: 0.1, light: this.lightTo.key, amt: 0.06 });
      lump(cg, this.tex, hx, hy, 11, 9, fur, 92, boil, { wet: 0.1, light: this.lightTo.key });
      cg.fillStyle = fur;
      cg.beginPath();
      cg.moveTo(hx - 9, hy - 4);
      cg.lineTo(hx - 6, hy - 15);
      cg.lineTo(hx - 1, hy - 7);
      cg.moveTo(hx + 2, hy - 7);
      cg.lineTo(hx + 7, hy - 15);
      cg.lineTo(hx + 9, hy - 3);
      cg.fill();
    });
    if (awake) {
      g.fillStyle = alarm ? '#ffffff' : '#d8e86a';
      g.beginPath();
      g.arc(hx - 4, hy - 1, alarm ? 3 : 2.2, 0, TAU);
      g.arc(hx + 4, hy - 1, alarm ? 3 : 2.2, 0, TAU);
      g.fill();
      g.fillStyle = '#111';
      g.fillRect(hx - 4.5, hy - 2.5, 1, 3);
      g.fillRect(hx + 3.5, hy - 2.5, 1, 3);
    } else {
      g.strokeStyle = '#2a201c';
      g.lineWidth = 1.2;
      g.beginPath();
      g.arc(hx - 4, hy - 1, 2.5, 0.2, Math.PI - 0.2);
      g.moveTo(hx + 6.5, hy - 1);
      g.arc(hx + 4, hy - 1, 2.5, 0.2, Math.PI - 0.2);
      g.stroke();
      // a z drifting up every so often
      if ((stop >> 3) % 3 === 0) {
        g.fillStyle = 'rgba(255,248,230,0.7)';
        g.font = `bold 11px ${ROUND}`;
        g.fillText('z', hx + 8, hy - 16 - ((stop >> 1) % 4) * 2);
      }
    }
    g.restore();
  }

  // a power cut: the room goes dark around a pool of torchlight on Slip
  drawPowerCut(g, stop) {
    const flick = 0.92 + hash(stop >> 1, 71) * 0.08;
    const gr = g.createRadialGradient(PX + 60, FY - 60, 40, PX + 60, FY - 60, 420 * flick);
    gr.addColorStop(0, 'rgba(10,6,14,0)');
    gr.addColorStop(0.55, 'rgba(10,6,14,0.45)');
    gr.addColorStop(1, 'rgba(10,6,14,0.82)');
    g.fillStyle = gr;
    g.fillRect(0, 0, W, H);
  }

  drawNotebook(g, now, stop, ui) {
    this.dim(g, 0.45);
    const x = 70;
    const y = 64;
    const w = 820;
    const h = 440;
    this.slate(g, now, stop, x, y, w, h, -10);
    g.save();
    g.translate(x, y);
    if (ui.page === 1) {
      clayText(g, 'LETTERS FROM M.', 36, 50, 32, '#f0a860', 1, 'left');
      this.footer(g, `${ui.letters.length} OF 6 FOUND`, w - 36, 46, 'right');
      if (!ui.letters.length) {
        g.font = `17px ${CHALK}`;
        g.fillStyle = '#efe6d6';
        g.fillText('The potter leaves notes on the bench between acts. None found yet.', 36, 110);
      }
      ui.letters.forEach((lt, k) => {
        const cx = 36 + (k % 2) * (w / 2 - 12);
        const cy = 70 + Math.floor(k / 2) * 110;
        g.fillStyle = 'rgba(246,236,216,0.92)';
        g.fillRect(cx, cy, w / 2 - 48, 102);
        g.fillStyle = '#3a2a22';
        g.font = `11px ${CHALK}`;
        lt.lines.forEach((line, j) => g.fillText(line, cx + 10, cy + 17 + j * 17, w / 2 - 66));
      });
      g.textAlign = 'center';
      g.font = `bold 14px ${ROUND}`;
      g.fillStyle = (stop >> 3) % 2 ? '#ffffff' : 'rgba(255,255,255,0.6)';
      g.fillText(ui.touch ? 'tap to close, swipe to turn the page' : '● close   ▲ ▼ turn the page', w / 2, h - 16);
      g.restore();
      g.textAlign = 'left';
      return;
    }
    if (ui.page === 3) {
      // the potter's keepsakes: one found in each reel of the campaign
      const keeps = ui.keeps || [];
      const got = keeps.filter((k) => k.found).length;
      clayText(g, got === keeps.length ? 'THE ASHBY STUDIO' : 'KEEPSAKES', 36, 50, 32, '#f0a860', 1, 'left');
      this.footer(g, `${got} OF ${keeps.length} FOUND`, w - 36, 46, 'right');
      g.font = `14px ${CHALK}`;
      g.fillStyle = 'rgba(239,230,214,0.75)';
      g.fillText('One lies on the bench somewhere in each reel of a campaign. Land on it to pick it up.', 36, 76);
      const cols = 3;
      const cw = (w - 72) / cols;
      const ch = 46;
      const sel = keeps.find((k) => k.reel === ui.keepSel && k.found) || [...keeps].reverse().find((k) => k.found) || null;
      keeps.forEach((k, i) => {
        const cx = 36 + (i % cols) * cw;
        const cy = 88 + Math.floor(i / cols) * (ch + 4);
        const on = sel && sel.reel === k.reel;
        g.fillStyle = on ? 'rgba(240,168,96,0.28)' : k.found ? 'rgba(246,236,216,0.12)' : 'rgba(0,0,0,0.18)';
        roundRect(g, cx + 3, cy, cw - 6, ch, 8);
        if (on) {
          g.strokeStyle = 'rgba(240,180,74,0.8)';
          g.lineWidth = 2;
          g.beginPath();
          roundRectPath(g, cx + 3, cy, cw - 6, ch, 8);
          g.stroke();
        }
        drawKeepsake(g, cx + 26, cy + ch / 2 + 2, 12, k.found);
        g.font = `bold 14px ${ROUND}`;
        g.fillStyle = k.found ? '#fff1d6' : 'rgba(239,230,214,0.45)';
        g.fillText(k.found ? k.name : '?', cx + 48, cy + 21, cw - 60);
        g.font = `11px ${MONO}`;
        g.fillStyle = 'rgba(240,180,74,0.7)';
        g.fillText(`REEL ${k.reel}`, cx + 48, cy + 37);
        if (k.found) this.hits.push({ id: 'keep_' + k.reel, x: x + cx + 3, y: y + cy, w: cw - 6, h: ch });
      });
      // the one picked, read out on a scrap of paper
      const py = 88 + 5 * (ch + 4) + 4;
      g.fillStyle = 'rgba(246,236,216,0.92)';
      g.fillRect(36, py, w - 72, 64);
      g.fillStyle = '#3a2a22';
      g.font = `16px ${CHALK}`;
      const text = sel ? sel.line : 'Nothing found yet. The first is somewhere in reel 1.';
      // up to two lines, broken at a space
      const words = text.split(' ');
      const lines = [''];
      for (const wd of words) {
        const tryLine = lines[lines.length - 1] ? lines[lines.length - 1] + ' ' + wd : wd;
        if (g.measureText(tryLine).width > w - 104 && lines[lines.length - 1]) lines.push(wd);
        else lines[lines.length - 1] = tryLine;
      }
      lines.slice(0, 2).forEach((l, k) => g.fillText(l, 52, py + 26 + k * 24, w - 104));
      g.textAlign = 'center';
      g.font = `bold 14px ${ROUND}`;
      g.fillStyle = (stop >> 3) % 2 ? '#ffffff' : 'rgba(255,255,255,0.6)';
      g.fillText(ui.touch ? 'tap one to read it, swipe to turn the page' : 'click one to read it   ▲ ▼ turn the page', w / 2, h - 16);
      g.restore();
      g.textAlign = 'left';
      return;
    }
    if (ui.page === 2) {
      clayText(g, 'BONUS SCENE', 36, 50, 32, '#f0a860', 1, 'left');
      // a little picture of it: a window at night, a sill, two lumps
      const px = w / 2 - 170;
      const py = 80;
      g.fillStyle = '#141a33';
      g.fillRect(px, py, 340, 200);
      g.fillStyle = '#e9e4cf';
      g.beginPath();
      g.arc(px + 270, py + 50, 18, 0, TAU);
      g.fill();
      g.fillStyle = '#6b4630';
      g.fillRect(px - 10, py + 168, 360, 18);
      if (ui.bonus) {
        lump(g, this.tex, px + 140, py + 150, 24, 20, '#2f8f88', 5, 0, { wet: 1, gloss: 1, light: [0.4, -0.8] });
        lump(g, this.tex, px + 200, py + 154, 16, 14, this.clayColor({ heat: 4 }), 9, stop >> 2, { wet: 0.8, light: [0.4, -0.8] });
      } else {
        this.drawLock(g, px + 170, py + 110);
      }
      g.textAlign = 'center';
      g.font = `17px ${CHALK}`;
      g.fillStyle = '#efe6d6';
      g.fillText(ui.bonus ? 'After the credits, back at M.’s window.' : 'Wrap all five acts to unlock it.', w / 2, py + 236);
      if (ui.bonus) {
        g.fillStyle = 'rgba(240,168,96,0.25)';
        roundRect(g, w / 2 - 110, py + 256, 220, 44, 10);
        clayText(g, 'WATCH IT', w / 2, py + 286, 20, '#fff1d6', 1, 'center');
        this.hits.push({ id: 'bonus', x: x + w / 2 - 110, y: y + py + 256, w: 220, h: 44 });
      }
      g.font = `bold 14px ${ROUND}`;
      g.fillStyle = (stop >> 3) % 2 ? '#ffffff' : 'rgba(255,255,255,0.6)';
      g.fillText(ui.touch ? (ui.bonus ? 'tap WATCH IT, swipe to turn the page, tap elsewhere to close' : 'swipe to turn the page, tap to close') : ui.bonus ? '● watch   ▲ ▼ turn the page   ◆ close' : '● close   ▲ ▼ turn the page', w / 2, h - 16);
      g.textAlign = 'left';
      g.restore();
      return;
    }
    clayText(g, 'STUDIO NOTEBOOK', 36, 50, 32, '#f0a860', 1, 'left');
    const done = ui.goals.filter((q) => q.done).length;
    this.footer(g, `${done} OF ${ui.goals.length} DONE`, w - 36, 46, 'right');
    const half = Math.ceil(ui.goals.length / 2);
    const step = Math.min(27, Math.floor((h - 112) / half));
    ui.goals.forEach((q, k) => {
      const cx = k < half ? 36 : w / 2 + 12;
      const cy = 80 + (k % half) * step;
      g.strokeStyle = q.done ? '#9fe8d8' : 'rgba(239,230,214,0.45)';
      g.lineWidth = 2;
      g.strokeRect(cx, cy, 16, 16);
      if (q.done) {
        g.beginPath();
        g.moveTo(cx + 3, cy + 8);
        g.lineTo(cx + 7, cy + 13);
        g.lineTo(cx + 15, cy + 2);
        g.stroke();
      }
      // a long goal shrinks to keep clear of its coins
      const room = w / 2 - 54 - 26 - 40;
      let px = 15;
      g.font = `${px}px ${CHALK}`;
      while (px > 11 && g.measureText(q.text).width > room) g.font = `${--px}px ${CHALK}`;
      g.fillStyle = q.done ? 'rgba(239,230,214,0.55)' : '#efe6d6';
      g.fillText(q.text, cx + 26, cy + 14);
      g.font = `bold 12px ${MONO}`;
      g.fillStyle = q.done ? 'rgba(159,232,216,0.7)' : '#f0b44a';
      g.textAlign = 'right';
      g.fillText(`+${q.coins}`, cx + w / 2 - 54, cy + 14);
      g.textAlign = 'left';
    });
    g.textAlign = 'center';
    g.font = `bold 14px ${ROUND}`;
    g.fillStyle = (stop >> 3) % 2 ? '#ffffff' : 'rgba(255,255,255,0.6)';
    g.fillText(ui.touch ? 'tap to close, swipe for the letters' : '● close   ▲ ▼ the letters', w / 2, h - 16);
    g.restore();
    g.textAlign = 'left';
  }

  // ------------------------------------------------------------ fifth-take extras

  // The shape hint: a chalk tag over what's coming that names the shape (or
  // shapes) that get Slip through it, in the colours of the shape buttons.
  drawHint(g, s, cam, now, adv) {
    // hang it over the first thing that matters in the next two frames
    let at = s.pos + 1;
    for (let k = 1; k <= 2; k++) {
      const c = column(s, s.pos + k);
      if (c.tile !== T.FLOOR || c.item) {
        at = s.pos + k;
        break;
      }
    }
    const c = column(s, at);
    const x = clamp(this.sx(at * CW, cam), 90, W - 90);
    const y = FY - 178;
    const what = (adv.least ? 'Least harm: ' : '') + (HAZARD_WORD[c.tile] || (c.item ? 'Coming up' : 'Next frame'));
    // the words, piece by piece: each shape in its own colour, "or" between
    const BIG = `900 18px ${ROUND}`;
    const SMALL = `bold 13px ${ROUND}`;
    const parts = [];
    adv.safe.slice(0, 2).forEach((f, k) => {
      if (k) parts.push({ t: ' or ', font: SMALL, color: 'rgba(243,231,211,0.65)' });
      parts.push({ icon: f, w: 22, color: FORM_TINT[f] });
      parts.push({ t: f.toUpperCase(), font: BIG, color: FORM_TINT[f] });
    });
    let lw = 0;
    for (const p of parts) {
      if (p.t) {
        g.font = p.font;
        p.w = g.measureText(p.t).width;
      }
      lw += p.w;
    }
    const key = `${at}|${adv.safe.join()}`;
    if (this.hintKey !== key) {
      this.hintKey = key;
      this.hintAt = now;
    }
    const a = clamp((now - this.hintAt) * 6, 0, 1);
    g.save();
    g.globalAlpha = a * 0.95;
    const tw = Math.max(lw, 90) + 28;
    const bob = this.smooth ? Math.sin(now * 4) * 2 : ((Math.floor(now * 12) >> 2) % 2) * 2;
    const by = y + bob - (1 - a) * 8;
    // tag body, with a little tail down to the thing it's about
    g.fillStyle = 'rgba(32,24,22,0.86)';
    roundRect(g, x - tw / 2, by - 30, tw, 46, 12);
    g.beginPath();
    g.moveTo(x - 9, by + 16);
    g.lineTo(x + 9, by + 16);
    g.lineTo(x, by + 27);
    g.closePath();
    g.fill();
    g.strokeStyle = FORM_TINT[adv.safe[0]] || '#f3e7d3';
    g.lineWidth = 2.5;
    g.beginPath();
    roundRectPath(g, x - tw / 2, by - 30, tw, 46, 12);
    g.stroke();
    g.textAlign = 'center';
    g.font = `bold 11px ${MONO}`;
    g.fillStyle = 'rgba(243,231,211,0.75)';
    g.fillText(what.toUpperCase(), x, by - 15);
    g.textAlign = 'left';
    let tx = x - lw / 2;
    for (const p of parts) {
      if (p.icon) formIcon(g, p.icon, tx + 9, by + 1, 8, p.color);
      else {
        g.font = p.font;
        g.fillStyle = p.color;
        g.fillText(p.t, tx, by + 7);
      }
      tx += p.w;
    }
    g.restore();
  }

  // The rehearsal's chalk tip for whatever is coming up next.
  drawTip(g, s, now, stop, ui = {}) {
    let tip = null;
    for (let k = 1; k <= 3 && !tip; k++) tip = column(s, s.pos + k).tip;
    if (!tip) tip = column(s, s.pos).tip;
    if (!tip) return;
    g.save();
    g.font = `bold 18px ${CHALK}`;
    const lines = wrap(g, tip, 620);
    // and how to make the shape the lesson needs, on this device
    const need = ui.advice?.need && !ui.advice.safe.includes(s.form) ? ui.advice.safe[0] : ui.advice?.need;
    const how = need ? HOW[need]?.[ui.touch ? 1 : 0] : null;
    const w = Math.min(680, Math.max(...lines.map((l) => g.measureText(l).width), how ? 380 : 0) + 40);
    const h = 20 + lines.length * 24 + (how ? 30 : 0);
    const y = 172;
    g.fillStyle = 'rgba(38,44,42,0.9)';
    roundRect(g, W / 2 - w / 2, y, w, h, 10);
    g.strokeStyle = 'rgba(240,180,74,0.8)';
    g.lineWidth = 2;
    g.beginPath();
    roundRectPath(g, W / 2 - w / 2, y, w, h, 10);
    g.stroke();
    g.textAlign = 'center';
    g.fillStyle = '#efe6d6';
    lines.forEach((l, i) => g.fillText(l, W / 2, y + 30 + i * 24));
    if (how) {
      const hy = y + 30 + lines.length * 24 + 4;
      g.font = `900 15px ${ROUND}`;
      const hw = g.measureText(how).width + 26;
      formIcon(g, need, W / 2 - hw / 2 + 8, hy - 5, 8, FORM_TINT[need]);
      g.fillStyle = FORM_TINT[need];
      g.textAlign = 'left';
      g.fillText(how, W / 2 - hw / 2 + 24, hy);
      g.textAlign = 'center';
    }
    g.font = `bold 11px ${MONO}`;
    g.fillStyle = '#f0b44a';
    g.fillText(ui.clocked ? 'THE SHUTTER IS RUNNING: WATCH THE DIAL' : 'TAKE YOUR TIME: THE SHUTTER WAITS FOR YOU', W / 2, y - 8);
    g.restore();
    g.textAlign = 'left';
    // after a fumble the film winds back: a scratchy, flickering rewind
    if (now - this.rewindT < 0.6) {
      g.save();
      g.fillStyle = `rgba(255,255,255,${stop % 2 ? 0.08 : 0.02})`;
      g.fillRect(0, STRIP, W, H - STRIP * 2);
      g.strokeStyle = 'rgba(255,255,255,0.35)';
      for (let k = 0; k < 6; k++) {
        const x = hash(stop, k) * W;
        g.beginPath();
        g.moveTo(x, STRIP);
        g.lineTo(x + 4, H - STRIP);
        g.stroke();
      }
      clayText(g, '◀◀ REWIND', W / 2, H / 2 - 40, 34, '#9fe8d8', 1, 'center');
      g.restore();
      g.textAlign = 'left';
    }
  }

  // The great kiln: a brick arch at the right of the picture whose door glows
  // the frame before it breathes a blast of heat down the bench.
  drawGreatKiln(g, s, now, stop) {
    const k = s.kiln;
    if (!k) return;
    const warn = blastAt(s.step + 1);
    const blasted = s.last && s.last.some((e) => e.k === 'blast' || e.k === 'brace' || e.k === 'updraft');
    const t = now - this.shotT0;
    const x = W - 260;
    const top = FY - 220;
    // the great kiln, which M. and Iris built by hand, risen up as a brick golem:
    // a domed head with a chimney and two burning eyes, great brick arms with
    // their fists on the bench, and its firebox mouth for a belly
    const heat = warn ? 1 : blasted && t < 0.3 ? 0.9 : 0.62 + (this.smooth ? Math.sin(now * 3) * 0.05 : ((stop >> 2) % 2) * 0.05);
    g.save();
    // the fire throws light along the bench and up the wall
    g.save();
    g.globalCompositeOperation = 'lighter';
    let gr = g.createRadialGradient(x + 110, FY - 60, 20, x + 110, FY - 60, 330);
    gr.addColorStop(0, `rgba(255,140,50,${(0.22 * heat + 0.06).toFixed(3)})`);
    gr.addColorStop(1, 'rgba(255,90,30,0)');
    g.fillStyle = gr;
    g.fillRect(x - 240, FY - 330, 560, 360);
    g.restore();
    this.tile(g, 'golem|body', x - 80, top - 130, 370, FY - top + 132, (cg) => {
      cg.translate(80 - x, 130 - top);
      golemBody(cg, x, top);
    });
    // its eyes burn, and flare white as it draws breath for a blast
    const ey = top - 34 + (warn ? (this.smooth ? Math.sin(now * 14) * 1.5 : (stop % 2) * 2) : 0);
    for (const ex of [x + 82, x + 138]) {
      const eg = g.createRadialGradient(ex, ey, 1, ex, ey, 22);
      eg.addColorStop(0, warn ? 'rgba(255,255,230,1)' : 'rgba(255,220,120,0.95)');
      eg.addColorStop(0.35, warn ? 'rgba(255,200,90,0.9)' : 'rgba(255,130,40,0.75)');
      eg.addColorStop(1, 'rgba(255,80,20,0)');
      g.fillStyle = eg;
      g.fillRect(ex - 22, ey - 22, 44, 44);
      g.fillStyle = warn ? '#fffbe0' : '#ffcf6a';
      g.beginPath();
      g.ellipse(ex, ey, 9, warn ? 6 : 4, 0, 0, TAU);
      g.fill();
    }
    // smoke from the chimney on its head
    if (!this.calm) {
      for (let p = 0; p < 3; p++) {
        const ph = ((this.smooth ? now : Math.floor(now * 6) / 6) * 0.5 + p / 3) % 1;
        g.fillStyle = `rgba(90,80,84,${(0.45 * (1 - ph)).toFixed(3)})`;
        lumpPath(g, x + 164 + ph * 30, top - 126 - ph * 70, 10 + ph * 18, 8 + ph * 12, 90 + p, 0, 0.2);
        g.fill();
      }
    }
    // the mouth, glowing brighter when it is about to breathe
    gr = g.createRadialGradient(x + 110, FY - 70, 10, x + 110, FY - 70, 120);
    gr.addColorStop(0, `rgba(255,${warn ? 250 : 200},${warn ? 180 : 90},${heat})`);
    gr.addColorStop(1, `rgba(255,80,20,${heat * 0.4})`);
    g.fillStyle = gr;
    g.beginPath();
    g.moveTo(x + 40, FY);
    g.lineTo(x + 40, FY - 110);
    g.arc(x + 110, FY - 110, 70, Math.PI, 0);
    g.lineTo(x + 180, FY);
    g.closePath();
    g.fill();
    // flames licking up inside, and the fire's own light, added on top
    g.save();
    g.beginPath();
    g.moveTo(x + 40, FY);
    g.lineTo(x + 40, FY - 110);
    g.arc(x + 110, FY - 110, 70, Math.PI, 0);
    g.lineTo(x + 180, FY);
    g.closePath();
    g.clip();
    g.globalCompositeOperation = 'lighter';
    const fl = this.smooth ? now * 7 : Math.floor(now * 12) / 2;
    for (let f = 0; f < 5; f++) {
      const fx = x + 58 + f * 26;
      const fh = (warn ? 120 : 70) * (0.6 + 0.4 * Math.abs(Math.sin(fl + f * 1.7)));
      const fg = g.createLinearGradient(0, FY, 0, FY - fh);
      fg.addColorStop(0, `rgba(255,230,140,${(0.8 * heat).toFixed(3)})`);
      fg.addColorStop(0.5, `rgba(255,140,40,${(0.6 * heat).toFixed(3)})`);
      fg.addColorStop(1, 'rgba(255,60,10,0)');
      g.fillStyle = fg;
      g.beginPath();
      g.moveTo(fx - 16, FY);
      g.quadraticCurveTo(fx - 14, FY - fh * 0.5, fx + Math.sin(fl + f) * 6, FY - fh);
      g.quadraticCurveTo(fx + 14, FY - fh * 0.5, fx + 16, FY);
      g.closePath();
      g.fill();
    }
    g.restore();
    // pots stacked inside, as many as have gone in this reel
    for (let p = 0; p < k.pots; p++) {
      firedPot(g, this.tex, x + 70 + (p % 3) * 40, FY - 6 - Math.floor(p / 3) * 40, 34, 22, '#e8cfb0', false, p + 71);
    }
    g.restore();
    if (warn) clayText(g, 'BLAST NEXT FRAME: GO FLAT', W / 2, 198, 24, stop % 2 ? '#ffffff' : '#ffb25a', 1, 'center');
    g.textAlign = 'left';
    // the blast itself: a wave of heat rolling down the bench, on twos
    if (blasted && t < 0.4) {
      const f = Math.floor(t * 12);
      g.save();
      g.globalCompositeOperation = 'lighter';
      const wx = W - f * 260;
      const wg = g.createLinearGradient(wx - 300, 0, wx, 0);
      wg.addColorStop(0, 'rgba(255,120,40,0)');
      wg.addColorStop(1, 'rgba(255,160,60,0.5)');
      g.fillStyle = wg;
      g.fillRect(wx - 300, FY - 110, 300, 110);
      g.restore();
    }
  }

  // the slip-caster's and the gallery's tallies, where the kiln's bar goes
  drawBossBar(g, s, which = s.caster ? 'caster' : 'gallery', y = H - 58, x = W / 2 - 150) {
    plaque(g, x, y, 300, 30, 8, 0.6);
    g.font = `bold 12px ${MONO}`;
    const [name, good, bad, goodName, badName] = which === 'caster'
      ? ['SLIP-CASTER', s.caster.cast, s.caster.missed, 'cast', 'missed']
      : ['THE SHOW', s.gallery.saved, s.gallery.smashed, 'caught', 'broken'];
    g.fillStyle = '#d8e8ff';
    g.fillText(name, x + 10, y + 19);
    g.fillStyle = SIG.safe;
    g.fillText(`${good} ${goodName}`, x + 132, y + 19);
    g.textAlign = 'right';
    g.fillStyle = bad ? SIG.danger : 'rgba(239,230,214,0.6)';
    g.fillText(bad ? `${bad} ${badName}` : 'clean so far', x + 290, y + 19);
    g.textAlign = 'left';
  }

  // the marks the clay remembers: a spiral, a scorch and a crack, with how many of each
  drawMarkBadges(g, s, now, stop) {
    const kinds = ['stamp', 'burn', 'crack'].filter((k) => s.marks[k] > 0);
    kinds.forEach((k, j) => {
      const x = 166;
      const y = 44 + j * 12;
      const fresh = now - (this.markT?.[k] ?? -9) < 1;
      g.save();
      if (k === 'stamp') {
        g.strokeStyle = '#d8b48a';
        g.lineWidth = 1.3;
        g.beginPath();
        for (let a = 0; a < TAU * 1.6; a += 0.4) {
          const r = 0.6 + a * 0.9;
          a === 0 ? g.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r) : g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
        }
        g.stroke();
      } else if (k === 'burn') {
        g.fillStyle = '#3a2016';
        g.beginPath();
        g.arc(x, y, 4.5, 0, TAU);
        g.fill();
        g.strokeStyle = '#ff9a4a';
        g.lineWidth = 1.2;
        g.stroke();
      } else {
        g.strokeStyle = '#e8d8c0';
        g.lineWidth = 1.6;
        g.beginPath();
        g.moveTo(x - 4, y - 5);
        g.lineTo(x, y - 1);
        g.lineTo(x - 2, y + 1);
        g.lineTo(x + 3, y + 5);
        g.stroke();
      }
      g.font = `bold 10px ${MONO}`;
      g.fillStyle = fresh && stop % 2 ? '#ffffff' : 'rgba(255,240,220,0.75)';
      g.fillText(`${'●'.repeat(s.marks[k])}`, x + 9, y + 3.5);
      g.restore();
    });
  }

  // A small plaque beside the boss bar: the kinder way past this boss, and how far along it is.
  drawKindTag(g, s, b, y, x, stop) {
    const fr = (who) => s.friends?.includes(who);
    let label;
    let pips = null;
    let won = false;
    let note = null;
    if (b === 'pug') {
      won = fr('mungo');
      label = won ? 'MUNGO: A FRIEND' : 'OIL MUNGO';
      pips = [s.boss.oil || 0, 3];
    } else if (b === 'applause') {
      won = fr('ivo');
      const ok = s.director.applause >= BOW_APPLAUSE;
      label = won ? 'IVO: A FRIEND' : 'BOW AT THE END';
      if (!won) note = ok ? 'the house is with you' : `needs ${BOW_APPLAUSE} applause`;
    } else if (b === 'firing') {
      won = fr('kiln');
      const m = s.kiln.maud;
      label = won ? 'THE KILN: A FRIEND' : m === 'carried' ? "M.'S POT: TO A BOARD" : m === 'broken' ? "M.'S POT BROKE" : "FIND M.'S POT";
    } else if (b === 'caster') {
      won = fr('caster');
      label = won ? 'THE CASTER: A FRIEND' : 'ORIGINALS';
      pips = [(s.caster.originals || []).length, 3];
    } else if (b === 'gallery') {
      won = fr('town');
      label = won ? 'THE SHELVES HOLD' : 'SHIM THE SHELVES';
      pips = [s.gallery.shims || 0, 3];
    }
    if (!label) return;
    plaque(g, x, y, 184, 30, 8, 0.6);
    g.font = `bold 11px ${MONO}`;
    const fresh = this.lastNow - (this.friendT ?? -9) < 1.2;
    g.fillStyle = won ? (fresh && stop % 2 ? '#ffffff' : '#ffd36a') : '#d9cdb4';
    g.fillText(label, x + 10, y + (note ? 14 : 19));
    if (note) {
      g.font = `10px ${MONO}`;
      g.fillStyle = s.director.applause >= BOW_APPLAUSE ? SIG.safe : 'rgba(239,230,214,0.6)';
      g.fillText(note, x + 10, y + 26);
    }
    if (pips && !won) {
      for (let k = 0; k < pips[1]; k++) {
        g.fillStyle = k < pips[0] ? '#ffd36a' : 'rgba(255,255,255,0.15)';
        g.beginPath();
        g.arc(x + 146 + k * 13, y + 15, 4.5, 0, TAU);
        g.fill();
      }
    }
  }

  drawFiringBar(g, s, y = H - 58, x = W / 2 - 150) {
    const k = s.kiln;
    plaque(g, x, y, 300, 30, 8, 0.6);
    g.font = `bold 12px ${MONO}`;
    g.fillStyle = '#ffb25a';
    g.fillText('GREAT FIRING', x + 10, y + 19);
    for (let p = 0; p < KILN_NEED; p++) {
      const on = p < k.pots;
      g.fillStyle = on ? '#ffe27a' : 'rgba(255,255,255,0.15)';
      g.beginPath();
      g.moveTo(x + 124 + p * 26, y + 25);
      g.lineTo(x + 118 + p * 26, y + 8);
      g.lineTo(x + 138 + p * 26, y + 8);
      g.lineTo(x + 132 + p * 26, y + 25);
      g.closePath();
      g.fill();
    }
    g.textAlign = 'right';
    g.fillStyle = '#efe6d6';
    g.fillText(k.pots >= KILN_NEED ? 'FIRED!' : `${KILN_NEED - k.pots} more pots`, x + 290, y + 19);
    g.textAlign = 'left';
  }

  // The closing scene: the kiln door swings open on everything Slip fired,
  // then the credits roll.
  drawEnding(g, s, now, stop, ui) {
    const t = now - ui.endAt;
    g.fillStyle = '#0d080b';
    g.fillRect(0, 0, W, H);
    // the kiln, filling the picture
    const open = clamp((Math.floor(t * 6) / 6 - 0.4) / 1.6, 0, 1);
    const cx = W / 2;
    const glow = g.createRadialGradient(cx, 300, 20, cx, 300, 420);
    glow.addColorStop(0, `rgba(255,190,90,${0.2 + open * 0.6})`);
    glow.addColorStop(1, 'rgba(120,30,10,0)');
    g.fillStyle = glow;
    g.fillRect(0, 0, W, H);
    g.fillStyle = '#4a2418';
    g.fillRect(cx - 260, 90, 520, 330);
    g.fillStyle = `rgba(255,${170 + open * 60},${80 + open * 60},${0.4 + open * 0.6})`;
    g.fillRect(cx - 220, 120, 440, 270);
    // the door, swinging open on stepped frames
    g.save();
    g.translate(cx + 220, 120);
    g.scale(1 - open * 0.92, 1);
    g.fillStyle = '#6a3a28';
    g.fillRect(-440, 0, 440, 270);
    g.fillStyle = '#3a1a10';
    g.fillRect(-420, 120, 30, 30);
    g.restore();
    // shelves of fired pots, one more per stop frame
    const pots = s.pots.slice(0, 27);
    const shown = Math.floor(clamp(t - 2, 0, 99) * 8);
    for (let r = 0; r < 3; r++) {
      g.fillStyle = '#2a140c';
      g.fillRect(cx - 220, 200 + r * 90, 440, 6);
    }
    pots.forEach((p, k) => {
      if (k >= shown) return;
      const row = Math.floor(k / 9);
      const col = k % 9;
      const col_ = p.glazed ? '#2f8f88' : p.tier === 2 ? '#e8cfb0' : '#c98d66';
      firedPot(g, this.tex, cx - 190 + col * 47, 200 + row * 90, p.tier === 2 ? 50 : 40, 28, col_, p.glazed, k + 31);
    });
    // your masterpiece, carried out of the kiln last and set on its own plinth
    if (ui.piece && t > 2.4) {
      const rise = clamp(Math.floor((t - 2.4) * 8) / 8 / 0.8, 0, 1);
      const px = cx + 345;
      g.fillStyle = '#3a2418';
      g.fillRect(px - 62, 452, 124, 40);
      g.fillStyle = '#5a3826';
      g.fillRect(px - 70, 444, 140, 10);
      g.save();
      g.globalAlpha = rise;
      drawPiece(g, ui.piece, px, 444 + (1 - rise) * 30, 200, 120);
      g.restore();
      if (t > 3.4) {
        g.textAlign = 'center';
        g.font = `bold 12px ${ROUND}`;
        g.fillStyle = '#ffe27a';
        g.fillText(PIECE_NAMES[ui.piece.ending], px, 477, 118);
        g.textAlign = 'left';
      }
    }
    // Slip rolls in to look, on fours
    if (t > 3) {
      const sx = Math.min(cx - 40, -60 + Math.floor((t - 3) * 3) * 90);
      const wob = (stop >> 2) % 2;
      castShadow(g, sx, 470, 40, 30, [0.5, -0.8], 0.3);
      lump(g, this.tex, sx, 446 - wob * 3, 34 + wob * 2, 30 - wob * 2, this.clayColor({ heat: 20 }), 17, stop >> 2, { wet: 0.6, light: [0.5, -0.8] });
      g.fillStyle = '#fff';
      g.beginPath();
      g.arc(sx + 8, 436, 5, 0, TAU);
      g.arc(sx + 22, 436, 5, 0, TAU);
      g.fill();
      g.fillStyle = '#1a1010';
      g.fillRect(sx + 9, 432, 3, 4);
      g.fillRect(sx + 23, 432, 3, 4);
    }
    // credits
    if (t > 5) {
      const lines = [
        ['KILNFRAME', 44, '#f0a860'],
        ['a film by Ivo, for Maud Ashby', 16, '#ffe9b0'],
        ['', 16],
        ['starring', 16, '#efe6d6'],
        ['SLIP', 30, '#fff1d6'],
        ['', 12],
        ['the pugmill  ·  as itself', 16, '#efe6d6'],
        ['the director  ·  as the director', 16, '#efe6d6'],
        ['the great kiln  ·  as the great kiln', 16, '#efe6d6'],
        ['the slip-caster  ·  in plaster', 16, '#efe6d6'],
        ['the gallery shelves  ·  briefly', 16, '#efe6d6'],
        ['M.  ·  off camera', 16, '#efe6d6'],
        ['ember beetles  ·  various', 16, '#efe6d6'],
        ['the studio cat  ·  asleep, mostly', 16, '#efe6d6'],
        ['', 12],
        [`${s.pots.length} pots fired  ·  ${s.score} points  ·  ${s.step - s.start} frames`, 16, '#ffe27a'],
        [s.firings ? 'the great firing: complete' : 'the great firing: next time', 16, '#ffe27a'],
        ...(ui.piece ? [[`your masterpiece  ·  ${PIECE_NAMES[ui.piece.ending].toLowerCase()}  ·  ${ui.piece.glaze} glaze`, 16, '#ffe27a']] : []),
        ['', 16],
        ['thanks for shooting', 20, '#9fe8d8'],
      ];
      const scroll = Math.floor((t - 5) * 12) * 3.5;
      let y = H + 20 - scroll;
      g.fillStyle = 'rgba(13,8,11,0.55)';
      g.fillRect(W / 2 - 280, 0, 560, H);
      for (const [text, size, col] of lines) {
        y += size * 1.6;
        if (!text || y < -40 || y > H + 40) continue;
        if (size >= 30) clayText(g, text, W / 2, y, size, col, 1, 'center');
        else {
          g.font = `${size}px ${CHALK}`;
          g.textAlign = 'center';
          g.fillStyle = col;
          g.fillText(text, W / 2, y);
        }
      }
      g.textAlign = 'left';
    }
    if (t > 1.5) {
      g.textAlign = 'center';
      g.font = `bold 13px ${ROUND}`;
      g.fillStyle = 'rgba(255,255,255,0.6)';
      g.fillText(ui.touch ? 'tap to skip' : 'any key to skip', W - 90, H - 34);
      g.textAlign = 'left';
    }
  }

  // The bench editor: the real bench, a cursor on the frame being edited, and
  // a palette of chips across the top.
  drawEditor(g, s, now, stop, ui) {
    const e = ui.edit;
    if (!e) return;
    const cam = this.cam(now);
    const first = s.start + RUNWAY;
    // frame numbers and tap targets along the bench
    for (let k = 0; k < e.cols.length; k++) {
      const i = first + k;
      const x = this.sx(i * CW - CW / 2, cam);
      if (x < -CW || x > W) continue;
      const on = k === e.cur;
      if (on) {
        g.fillStyle = 'rgba(255,226,122,0.16)';
        g.fillRect(x + 2, BENCH_BACK - 190, CW - 4, 190 + BENCH_FRONT - BENCH_BACK);
        g.strokeStyle = '#ffe27a';
        g.lineWidth = 3;
        g.strokeRect(x + 2, BENCH_BACK - 190, CW - 4, 190 + BENCH_FRONT - BENCH_BACK);
      }
      g.fillStyle = on ? '#ffe27a' : 'rgba(255,248,230,0.7)';
      g.font = `bold 14px ${MONO}`;
      g.textAlign = 'center';
      g.fillText(String(k + 1), x + CW / 2, BENCH_FRONT + 46);
      this.hits.push({ id: 'col_' + k, x, y: 210, w: CW, h: BENCH_BOTTOM - 210 });
    }
    g.textAlign = 'left';
    // start and finish lines
    for (const [i, label] of [[first, 'START'], [first + e.cols.length, 'FINISH']]) {
      const x = this.sx(i * CW - CW / 2, cam);
      if (x < -10 || x > W + 10) continue;
      g.strokeStyle = 'rgba(255,248,230,0.8)';
      g.setLineDash([6, 6]);
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(x, BENCH_BACK - 40);
      g.lineTo(x, BENCH_BOTTOM);
      g.stroke();
      g.setLineDash([]);
      g.font = `bold 12px ${MONO}`;
      g.fillStyle = '#efe6d6';
      g.fillText(label, x + 4, BENCH_BACK - 30);
    }
    // the palette
    g.fillStyle = 'rgba(20,14,16,0.86)';
    g.fillRect(0, STRIP, W, 170);
    g.font = `bold 12px ${MONO}`;
    g.fillStyle = '#f0b44a';
    g.fillText(`BENCH EDITOR  ·  FRAME ${e.cur + 1} OF ${e.cols.length}`, 16, STRIP + 18);
    const items = ui.menu.items;
    const rows = { tile: 0, item: 1, tool: 1, act: 2 };
    const xs = [14, 14, 14];
    // a row with many tiles tightens its type, then its buttons, until it fits the screen
    const fit = [13, 13, 13];
    const squeeze = [1, 1, 1];
    const widthOf = (it, px) => {
      g.font = `bold ${px}px ${ROUND}`;
      return Math.max(px >= 12 ? 56 : 40, g.measureText(it.label).width + (px >= 12 ? 18 : 12));
    };
    for (let r = 0; r < 3; r++) {
      const row = items.filter((it) => rows[it.group] === r);
      let total = 0;
      for (let px = 13; px >= 9; px--) {
        total = 14;
        for (const it of row) total += widthOf(it, px) + 6;
        fit[r] = px;
        if (total <= W - 8) break;
      }
      if (total > W - 8) squeeze[r] = (W - 8 - 14 - 6 * row.length) / (total - 14 - 6 * row.length);
    }
    for (const it of items) {
      const r = rows[it.group];
      const px = fit[r];
      const w = widthOf(it, px) * squeeze[r];
      const y = STRIP + 28 + r * 44;
      // the tools sit apart from the items on the second row
      if (it.group === 'tool' && xs[1] < 440) xs[1] = 440;
      const xx = xs[r];
      xs[r] = xx + w + 6;
      g.save();
      g.globalAlpha = it.locked ? 0.35 : 1;
      g.fillStyle = it.on ? '#f0b44a' : it.group === 'act' ? (it.id === 'play' ? '#2f8f88' : 'rgba(239,230,214,0.16)') : 'rgba(239,230,214,0.1)';
      roundRect(g, xx, y, w, 36, 8);
      g.fillStyle = it.on ? '#2a1a14' : '#efe6d6';
      g.textAlign = 'center';
      g.fillText(it.label, xx + w / 2, y + 23);
      g.restore();
      this.hits.push({ id: it.id, x: xx, y, w, h: 36 });
    }
    g.textAlign = 'center';
    g.font = `bold 13px ${ROUND}`;
    g.fillStyle = 'rgba(255,255,255,0.7)';
    g.fillText(ui.touch ? 'tap a frame to pick it  ·  ● TILE flips through the tiles' : '← → pick a frame  ·  Enter flips the tile  ·  Esc done', W / 2, H - 34);
    g.textAlign = 'left';
  }

  // ------------------------------------------------------------ sixth-take extras

  // The opening: two clay thumbs pinch a raw lump into Slip, its eyes pop
  // open, it hops, and the title stamps down letter by letter.
  drawIntro(g, now, stop, ui) {
    const t = now - ui.introAt;
    const f = Math.floor(t * 12); // stop frames
    const cx = W / 2;
    const base = FY - 2;
    g.fillStyle = 'rgba(15,10,14,0.25)';
    g.fillRect(0, STRIP, W, H - STRIP * 2);
    const clay = this.clayColor({ heat: 6 });
    // the lump's shape for each moment of the pinch, stepped
    const keys = [
      [0, 1.35, 0.8, 0.16], // raw, wide, lumpy
      [0.9, 1.9, 0.42, 0.1], // pressed flat
      [1.2, 1.5, 0.7, 0.08],
      [1.5, 0.78, 1.35, 0.07], // squeezed tall
      [1.8, 1.0, 1.05, 0.06],
      [2.1, 1.25, 0.72, 0.05], // pinched round
      [2.4, 1.0, 1.0, 0.045],
    ];
    let k = keys[0];
    for (const key of keys) if (t >= key[0]) k = key;
    let [, sx, sy, amt] = k;
    let hop = 0;
    if (t > 2.9 && t < 3.5) hop = [0, 30, 52, 60, 52, 30, 0][Math.min(6, Math.floor((t - 2.9) * 12))];
    if (t > 3.5 && t < 3.7) {
      sx *= 1.25;
      sy *= 0.8;
    }
    const R = 44;
    const rx = R * sx;
    const ry = R * sy;
    const cy = base - ry - hop;
    castShadow(g, cx, base + 2, rx, ry * 2 + 10, this.L.key, 0.25);
    contact(g, cx, base + 2, rx * 1.1 * (1 - hop / 160), 0.4);
    lump(g, this.tex, cx, cy, rx, ry, clay, 17, f >> 1, { wet: 0.8, light: this.L.key, amt, sss: 1, bounce: [217, 195, 160] });
    // a fingerprint left by each pinch
    if (t > 0.9) {
      g.strokeStyle = 'rgba(90,40,25,0.35)';
      g.lineWidth = 1;
      for (let r = 1; r <= 3; r++) {
        g.beginPath();
        g.ellipse(cx - rx * 0.35, cy - ry * 0.1, r * 3, r * 2, 0.4, 0.3, TAU - 0.5);
        g.stroke();
      }
    }
    if (t > 1.5) {
      g.strokeStyle = 'rgba(90,40,25,0.3)';
      for (let r = 1; r <= 3; r++) {
        g.beginPath();
        g.ellipse(cx + rx * 0.4, cy + ry * 0.15, r * 3, r * 2, -0.5, 0.3, TAU - 0.5);
        g.stroke();
      }
    }
    // the animator's two thumbs, coming in from either side on twos
    if (t > 0.5 && t < 2.6) {
      const into = Math.min(1, (Math.floor((t - 0.5) * 6) / 6) * 2);
      const out = t > 2.3 ? Math.min(1, Math.floor((t - 2.3) * 12) / 3) : 0;
      const reach = into * (1 - out);
      const squeeze = Math.sin(t * 10.5) > 0 ? 6 : 0;
      for (const side of [-1, 1]) {
        const hx = cx + side * (rx + 40 - reach * 30 - squeeze);
        const hy = cy - 20 - (1 - reach) * 160;
        g.save();
        g.translate(hx, hy);
        g.rotate(side * 0.5);
        lump(g, this.tex, 0, -50, 30, 60, '#e0a888', 40 + side, f >> 1, { wet: 0.2, light: this.L.key, amt: 0.06 });
        lump(g, this.tex, -side * 4, 6, 20, 26, '#e8b494', 42 + side, f >> 1, { wet: 0.3, light: this.L.key });
        g.fillStyle = 'rgba(255,240,230,0.7)';
        g.beginPath();
        g.ellipse(-side * 4, -6, 10, 8, 0, 0, TAU);
        g.fill();
        g.restore();
      }
    }
    // eyes pop open
    if (t > 2.9) {
      const blink = t > 4.6 && t < 4.75;
      const ex = cx + rx * 0.3;
      const ey = cy - ry * 0.2;
      for (const dx of [-10, 10]) {
        g.fillStyle = '#fffaf0';
        g.beginPath();
        g.ellipse(ex + dx, ey, 8, blink ? 1.5 : 9, 0, 0, TAU);
        g.fill();
        if (!blink) {
          g.fillStyle = '#1a1010';
          g.beginPath();
          g.arc(ex + dx + 2, ey + 1, 4, 0, TAU);
          g.fill();
        }
      }
      if (t > 3.6) {
        g.strokeStyle = '#3a1a14';
        g.lineWidth = 2.5;
        g.beginPath();
        g.arc(ex, ey + 14, 8, 0.2, Math.PI - 0.2);
        g.stroke();
      }
    }
    // the title, one clay letter a stop frame
    if (t > 4) {
      const word = 'KILNFRAME';
      const shown = Math.min(word.length, Math.floor((t - 4) * 12) >> 1);
      g.font = `900 60px ${ROUND}`;
      const total = g.measureText(word).width;
      let x = cx - total / 2;
      for (let i = 0; i < word.length; i++) {
        const ch = word[i];
        const w = g.measureText(ch).width;
        if (i < shown) {
          const drop = i === shown - 1 ? -10 : 0;
          clayText(g, ch, x, 150 + drop, 60, '#f0a860', 1, 'left');
        }
        x += w;
      }
      if (t > 5.3) {
        g.textAlign = 'center';
        g.font = `18px ${CHALK}`;
        g.fillStyle = '#fff1d6';
        g.fillText('a stop-motion clay runner', cx, 186);
        g.textAlign = 'left';
      }
    }
    g.textAlign = 'center';
    g.font = `bold 13px ${ROUND}`;
    g.fillStyle = 'rgba(255,255,255,0.6)';
    g.fillText(ui.touch ? 'tap to skip' : 'any key to skip', W - 90, H - 34);
    g.textAlign = 'left';
  }

  // The flipbook: the take played back a frame at a time, in a film gate.
  drawFlipbook(g, now, stop, ui) {
    const fb = ui.flip;
    g.fillStyle = '#0d080b';
    g.fillRect(0, 0, W, H);
    const fw = 704;
    const fh = 396;
    const x = (W - fw) / 2;
    const y = 36;
    // film edge with sprockets that move with the frame number
    g.fillStyle = '#1e1618';
    g.fillRect(x - 40, 0, fw + 80, H);
    g.fillStyle = '#0d080b';
    for (let k = -1; k < 12; k++) {
      const yy = ((k * 48 - (fb.idx % 2) * 24) % (H + 48)) - 12;
      g.fillRect(x - 30, yy, 18, 26);
      g.fillRect(x + fw + 12, yy, 18, 26);
    }
    const frame = fb.frames[fb.idx];
    if (frame) {
      g.imageSmoothingEnabled = true;
      g.drawImage(frame, x, y, fw, fh);
    }
    // gate flicker and grain
    g.fillStyle = `rgba(255,250,235,${(hash(stop, 77) * 0.05).toFixed(3)})`;
    g.fillRect(x, y, fw, fh);
    g.strokeStyle = 'rgba(255,248,230,0.25)';
    g.lineWidth = 2;
    g.strokeRect(x, y, fw, fh);
    g.font = `bold 14px ${MONO}`;
    g.fillStyle = '#f0b44a';
    g.fillText(`FRAME ${String(fb.idx + 1).padStart(3, '0')} / ${fb.frames.length}`, x, y + fh + 26);
    g.textAlign = 'right';
    g.fillText(fb.playing ? 'PLAYING · 12 FPS' : 'II PAUSED', x + fw, y + fh + 26);
    g.textAlign = 'left';
    // scrubber: tap or drag along it to jump to a frame
    g.fillStyle = 'rgba(255,255,255,0.15)';
    g.fillRect(x, y + fh + 36, fw, 6);
    g.fillStyle = '#f0b44a';
    g.fillRect(x, y + fh + 36, (fw * (fb.idx + 1)) / Math.max(1, fb.frames.length), 6);
    const kx = x + (fw * (fb.idx + 0.5)) / Math.max(1, fb.frames.length);
    g.beginPath();
    g.arc(kx, y + fh + 39, 8, 0, TAU);
    g.fill();
    this.scrub = { x, y: y + fh + 24, w: fw, h: 30, n: fb.frames.length };
    // chips
    const CHIP = { playon: 190, gif: 130, back: 90 };
    let cx = x + fw - ui.menu.items.reduce((a, it) => a + (CHIP[it.id] || 100) + 10, -10);
    for (const it of ui.menu.items) {
      const w = CHIP[it.id] || 100;
      g.fillStyle = it.id === 'playon' ? '#c8693d' : it.id === 'gif' ? '#2f8f88' : 'rgba(239,230,214,0.18)';
      roundRect(g, cx, y + fh + 52, w, 40, 10);
      g.textAlign = 'center';
      g.font = `bold 15px ${ROUND}`;
      g.fillStyle = '#fff6e6';
      g.fillText(it.label, cx + w / 2, y + fh + 77);
      g.textAlign = 'left';
      this.hits.push({ id: it.id, x: cx, y: y + fh + 52, w, h: 40 });
      cx += w + 10;
    }
    g.font = `bold 13px ${ROUND}`;
    g.fillStyle = 'rgba(255,255,255,0.6)';
    g.fillText(ui.touch ? 'tap to pause · drag the bar' : '● pause  ◀ ▶ step', x, y + fh + 77);
    if (fb.cut) {
      g.font = `bold 12px ${MONO}`;
      g.fillStyle = '#f0b44a';
      g.fillText("DIRECTOR'S CUT", x, y - 12);
    }
  }

  // frame timing from the page, for behind the scenes
  timing(drawMs, dt, scale) {
    this.drawMs = this.drawMs === undefined ? drawMs : this.drawMs * 0.92 + drawMs * 0.08;
    this.frameMs = this.frameMs === undefined ? dt * 1000 : this.frameMs * 0.92 + dt * 1000 * 0.08;
    this.pxScale = scale;
  }

  // Behind the scenes: what the game sees. A box over every frame of bench in
  // view with the shapes that pass it, Slip's own box, and the numbers.
  drawStudio(g, s, now, ui) {
    const cam = this.cam(now);
    g.save();
    g.lineWidth = 1.5;
    g.font = `bold 10px ${MONO}`;
    g.textAlign = 'center';
    for (let i = s.pos; i <= s.pos + 7; i++) {
      const col = column(s, i);
      const cx = this.sx(i * CW, cam);
      if (cx < -CW || cx > W + CW) continue;
      const ph = phaseAt(col, s.step + (i - s.pos));
      // the shapes that pass this frame as Slip will meet it (moving things by their pose then)
      const safe =
        col.tile === T.TRIM ? (trimLow(ph) ? ['spring'] : ['flat', 'coil'])
        : col.tile === T.PRESS ? (ph === 2 ? ['flat'] : FORMS_ALL)
        : col.tile === T.WHEEL ? (wheelSpinning(ph) ? ['ball'] : FORMS_ALL)
        : col.tile === T.VENT ? (ph === 2 ? ['spring'] : FORMS_ALL)
        : col.tile === T.GAP ? gapPass(s, i)
        : SAFE_SHAPES[col.tile] || FORMS_ALL;
      const all = safe.length === 4;
      g.setLineDash(all ? [3, 5] : [6, 3]);
      g.strokeStyle = all ? 'rgba(160,230,255,0.35)' : 'rgba(255,120,90,0.85)';
      g.strokeRect(cx - CW / 2 + 3, FY - 150, CW - 6, 150);
      g.setLineDash([]);
      g.fillStyle = 'rgba(10,14,20,0.7)';
      g.fillRect(cx - CW / 2 + 4, FY + 4, CW - 8, 30);
      g.fillStyle = all ? 'rgba(200,240,255,0.8)' : '#ffb39a';
      g.fillText(`${i} ${col.tile}${CYCLE_OF[col.tile] ? ' p' + ph : ''}`, cx, FY + 16);
      g.fillStyle = 'rgba(200,240,255,0.75)';
      g.fillText(safe.length ? safe.map((f) => f[0].toUpperCase()).join(' ') : '—', cx, FY + 29);
      if (col.item || col.cue || col.mould) {
        g.fillStyle = '#ffe27a';
        g.fillText([col.item, col.cue && 'cue:' + col.cue, col.mould && 'mould:' + col.mould].filter(Boolean).join(' '), cx, FY - 156);
      }
    }
    // Slip's box
    const R = 20 + Math.max(s.mass, 0.6) * 3.6;
    const [bx, by] = BASE[s.inAir ? 'spring' : s.form] || [1, 1];
    g.strokeStyle = '#7fffd4';
    g.setLineDash([4, 3]);
    g.strokeRect(PX - R * bx, FY - 2 - (this.airNow || 0) - R * by * 2, R * bx * 2, R * by * 2);
    g.setLineDash([]);
    // the numbers
    const lines = [
      `seed ${s.seed}  ${s.mode}${s.daily ? ' daily' : ''}${s.weekly ? ' weekly' : ''}  reel ${reelOf(s.step)}  frame ${s.step}`,
      `heat ${s.heat.toFixed(1)}  clay ${s.mass}/${s.maxMass}  form ${s.form}${s.inAir ? ' (air ' + s.air + ')' : ''}${s.rope !== null && s.rope !== undefined ? ' rope' : ''}`,
      `shutter ${(ui.shutter * 100).toFixed(0)}%  streak ${s.clean}  diff ${s.diff}${s.branch && s.branchReel === reelOf(s.step) ? '  bench ' + s.branch : ''}`,
      `habit ${['ball', 'flat', 'spring', 'coil'].map((f) => f[0] + (s.habit?.[f] || 0).toFixed(1)).join(' ')}${s.noticed ? '  noticed ' + s.noticed : ''}`,
      `hint ${ui.advice?.need ? ui.advice.safe.join('/') + (ui.advice.least ? ' (least harm)' : '') : 'all clear'}`,
      `draw ${(this.drawMs || 0).toFixed(1)} ms  frame ${(this.frameMs || 0).toFixed(1)} ms  pixels x${(this.pxScale || 1).toFixed(2)}`,
    ];
    if (ui.autopilot) lines.unshift('AUTOPILOT  (B or the pause menu to take over)');
    const pw = 420;
    const ph2 = 16 * lines.length + 14;
    const px = W - pw - 16;
    const py = 136;
    g.fillStyle = 'rgba(8,12,18,0.82)';
    roundRect(g, px, py, pw, ph2, 8);
    g.textAlign = 'left';
    g.font = `11px ${MONO}`;
    lines.forEach((l, k) => {
      g.fillStyle = k === 0 && ui.autopilot ? '#7fffd4' : 'rgba(210,235,255,0.92)';
      g.fillText(l, px + 10, py + 18 + k * 16);
    });
    g.restore();
  }

  // a boss that has learned your habit says so, by the shutter
  drawNoticed(g, s, now) {
    const f = s.noticed;
    const y = 166;
    const fresh = now - (this.noticedT ?? -9) < 0.6;
    g.save();
    g.font = `bold 12px ${MONO}`;
    const text = `IT'S WATCHING YOUR ${f.toUpperCase()}: MIX IT UP`;
    const w = g.measureText(text).width + 40;
    g.fillStyle = fresh ? 'rgba(80,20,20,0.92)' : 'rgba(40,20,22,0.78)';
    roundRect(g, W / 2 - w / 2, y - 14, w, 22, 11);
    formIcon(g, f, W / 2 - w / 2 + 14, y - 3, 6, FORM_TINT[f]);
    g.fillStyle = '#ffd0b0';
    g.textAlign = 'left';
    g.fillText(text, W / 2 - w / 2 + 26, y + 1);
    g.restore();
  }

  // where along the flipbook's scrub bar a point falls, as a frame, or null
  scrubAt(px, py) {
    const b = this.scrub;
    if (!b || px < b.x - 10 || px > b.x + b.w + 10 || py < b.y || py > b.y + b.h) return null;
    return clamp(Math.floor(((px - b.x) / b.w) * b.n), 0, b.n - 1);
  }

  // ------------------------------------------------------------ hud extras

  drawReelTag(g, s, stop) {
    const reel = reelOf(s.step);
    const tag =
      s.mode === 'rehearsal'
        ? 'REHEARSAL'
        : s.mode === 'puzzle'
          ? 'PUZZLE BENCH'
          : s.mode === 'custom'
          ? s.weekly
            ? 'WEEKLY BENCH'
            : 'YOUR BENCH'
          : s.mode === 'endless'
            ? `OVERTIME · REEL ${reel}`
            : s.mode === 'marathon'
              ? `ENDLESS KILN · FRAME ${s.step - s.start}`
              : s.mode === 'encore'
                ? `ENCORE · REEL ${reel} OF ${CAMPAIGN_REELS}`
                : `REEL ${reel} OF ${CAMPAIGN_REELS}`;
    g.textAlign = 'center';
    g.fillStyle = s.boss ? ((stop >> 2) % 2 ? '#ff7a5a' : '#ffb08a') : 'rgba(255,241,214,0.75)';
    // it has to fit inside the shutter plaque: smaller type, then the short form
    let text = s.boss ? `FINALE · ${tag}` : tag;
    let size = 11;
    g.font = `bold ${size}px ${MONO}`;
    while (g.measureText(text).width > 110 && size > 9) g.font = `bold ${--size}px ${MONO}`;
    if (g.measureText(text).width > 110) text = text.replace(' OF ', '/');
    g.fillText(text, W / 2, 120);
    g.textAlign = 'left';
  }

  // the studio tools you're carrying, in a row under the job card (the bottom
  // corners are under your thumbs on a phone)
  drawToolRow(g, s, now, stop) {
    const ids = Object.keys(s.perks);
    if (!ids.length) return;
    const dared = s.dare && s.dare.reel === reelOf(s.step);
    const y = (s.clean > 0 ? 142 : 116) + (s.commission ? 62 : 0) + (dared ? 18 : 0);
    ids.forEach((id, k) => {
      const x = 32 + (k % 7) * 30;
      const yy = y + Math.floor(k / 7) * 30;
      const fresh = id === this.perkId && now - this.perkT < 2 && (stop >> 1) % 2 === 0;
      g.fillStyle = fresh ? 'rgba(255,226,122,0.55)' : 'rgba(20,12,16,0.5)';
      g.beginPath();
      g.arc(x, yy, 14, 0, TAU);
      g.fill();
      // a ring in its family's colour, solid once the family makes a set
      const fam = familyOf(id);
      if (fam) {
        g.strokeStyle = FAMILY_COL[fam];
        g.globalAlpha = setCount(s, fam) >= 2 ? 1 : 0.45;
        g.lineWidth = setCount(s, fam) >= 2 ? 2.5 : 1.5;
        g.beginPath();
        g.arc(x, yy, 14, 0, TAU);
        g.stroke();
        g.globalAlpha = 1;
      }
      this.tile(g, `perk|${id}`, x - 20, yy - 20, 40, 40, (cg) => this.drawPerkIcon(cg, id, 20, 20, 10));
    });
  }

  drawPugBar(g, s, stop, y = H - 58, x = W / 2 - 150) {
    const left = SHOTS_PER_REEL - (s.step % SHOTS_PER_REEL);
    plaque(g, x, y, 300, 30, 8, 0.6);
    g.font = `bold 12px ${MONO}`;
    const friend = !!s.boss.friend;
    g.fillStyle = friend ? '#d9f08a' : s.boss.gap < 2 && stop % 2 ? '#ffffff' : '#ff7a5a';
    g.fillText(friend ? 'MUNGO' : 'PUGMILL', x + 10, y + 19);
    for (let k = 0; k < PUG_MAX; k++) {
      const on = k < Math.ceil(s.boss.gap);
      g.fillStyle = friend ? 'rgba(217,240,138,0.55)' : on ? (s.boss.gap < 2 ? SIG.danger : s.boss.gap < 4 ? SIG.warn : SIG.safe) : 'rgba(255,255,255,0.12)';
      g.fillRect(x + 76 + k * 14, y + 9, 10, 12);
    }
    g.textAlign = 'right';
    g.fillStyle = '#efe6d6';
    g.fillText(`${left} to go`, x + 290, y + 19);
    g.textAlign = 'left';
  }

  // Little clay props for each studio tool.
  drawPerkIcon(g, id, x, y, r) {
    const L = [0.5, -0.8];
    const tex = this.tex;
    g.save();
    switch (id) {
      case 'sponge':
        g.beginPath();
        roundRectPath(g, x - r, y - r * 0.65, r * 2, r * 1.3, r * 0.4);
        clayFill(g, tex, x, y, r, r * 0.65, '#e8c860', { wet: 0.5, light: L, texAlpha: 0.1 });
        g.fillStyle = 'rgba(150,110,30,0.6)';
        for (let k = 0; k < 5; k++) {
          g.beginPath();
          g.arc(x - r * 0.6 + hash(k, 1) * r * 1.2, y - r * 0.4 + hash(k, 2) * r * 0.8, r * 0.13, 0, TAU);
          g.fill();
        }
        break;
      case 'apron':
        g.beginPath();
        g.moveTo(x - r * 0.5, y - r);
        g.lineTo(x + r * 0.5, y - r);
        g.lineTo(x + r * 0.9, y + r);
        g.lineTo(x - r * 0.9, y + r);
        g.closePath();
        clayFill(g, tex, x, y, r, r, '#c9b48e', { wet: 0, light: L, texAlpha: 0.15 });
        g.strokeStyle = '#7a5a3a';
        g.lineWidth = r * 0.15;
        g.beginPath();
        g.arc(x, y - r, r * 0.45, Math.PI, 0);
        g.stroke();
        break;
      case 'pin':
        g.beginPath();
        roundRectPath(g, x - r * 0.7, y - r * 0.38, r * 1.4, r * 0.76, r * 0.3);
        clayFill(g, tex, x, y, r * 0.7, r * 0.38, '#c89a64', { wet: 0, light: L, texAlpha: 0.12 });
        g.fillStyle = '#8a5a36';
        g.fillRect(x - r * 1.1, y - r * 0.14, r * 0.4, r * 0.28);
        g.fillRect(x + r * 0.7, y - r * 0.14, r * 0.4, r * 0.28);
        break;
      case 'spare':
        lump(g, tex, x, y, r * 0.9, r * 0.75, this.clayColor({ heat: 5 }), 9, 0, { wet: 0.6, light: L });
        g.fillStyle = '#fff1d6';
        g.font = `900 ${r}px ${ROUND}`;
        g.textAlign = 'center';
        g.fillText('+', x, y + r * 0.35);
        break;
      case 'brick':
        g.beginPath();
        g.rect(x - r, y - r * 0.55, r * 2, r * 1.1);
        clayFill(g, tex, x, y, r, r * 0.55, '#d8b48a', { wet: 0, light: L, texAlpha: 0.2 });
        g.fillStyle = 'rgba(90,60,40,0.5)';
        g.fillRect(x - r * 0.6, y - r * 0.2, r * 0.3, r * 0.4);
        g.fillRect(x + r * 0.3, y - r * 0.2, r * 0.3, r * 0.4);
        break;
      case 'steady':
        g.beginPath();
        g.arc(x, y, r * 0.9, 0, TAU);
        clayFill(g, tex, x, y, r * 0.9, r * 0.9, '#efe6d6', { wet: 0.1, light: L, texAlpha: 0.1 });
        g.strokeStyle = '#2a1a14';
        g.lineWidth = r * 0.14;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x, y - r * 0.6);
        g.moveTo(x, y);
        g.lineTo(x + r * 0.45, y + r * 0.1);
        g.stroke();
        break;
      case 'stamp':
        lump(g, tex, x, y - r * 0.45, r * 0.35, r * 0.5, '#8a5a36', 3, 0, { wet: 0, light: L });
        g.beginPath();
        g.rect(x - r * 0.8, y + r * 0.1, r * 1.6, r * 0.5);
        clayFill(g, tex, x, y + r * 0.35, r * 0.8, r * 0.25, '#2f8f88', { wet: 0.2, light: L });
        break;
      case 'thumb':
        lump(g, tex, x, y, r * 0.7, r * 0.95, '#e0a888', 5, 0, { wet: 0.3, light: L });
        g.strokeStyle = 'rgba(120,60,40,0.55)';
        g.lineWidth = 1;
        for (let k = 1; k <= 3; k++) {
          g.beginPath();
          g.ellipse(x, y + r * 0.1, r * 0.17 * k, r * 0.22 * k, 0, Math.PI * 1.1, Math.PI * 1.9);
          g.stroke();
        }
        break;
      case 'glazer':
        g.strokeStyle = '#8a5a36';
        g.lineWidth = r * 0.3;
        g.lineCap = 'round';
        g.beginPath();
        g.moveTo(x + r * 0.7, y - r * 0.8);
        g.lineTo(x - r * 0.1, y + r * 0.1);
        g.stroke();
        lump(g, tex, x - r * 0.35, y + r * 0.45, r * 0.4, r * 0.5, '#2f8f88', 7, 0, { wet: 1, gloss: 1, light: L });
        break;
      case 'knees':
        for (let k = 0; k < 3; k++) {
          lump(g, tex, x, y + r * 0.55 - k * r * 0.55, r * (0.9 - k * 0.12), r * 0.3, this.clayColor({ heat: 20 }), k + 11, 0, { wet: 0.4, light: L });
        }
        break;
      case 'metronome':
        g.beginPath();
        g.moveTo(x, y - r);
        g.lineTo(x + r * 0.75, y + r);
        g.lineTo(x - r * 0.75, y + r);
        g.closePath();
        clayFill(g, tex, x, y, r * 0.75, r, '#7a4b30', { wet: 0, light: L, texAlpha: 0.12 });
        g.strokeStyle = '#efe6d6';
        g.lineWidth = r * 0.12;
        g.beginPath();
        g.moveTo(x, y + r * 0.7);
        g.lineTo(x + r * 0.4, y - r * 0.8);
        g.stroke();
        break;
      case 'mallet':
        g.strokeStyle = '#8a5a36';
        g.lineWidth = r * 0.25;
        g.beginPath();
        g.moveTo(x - r * 0.6, y + r * 0.9);
        g.lineTo(x + r * 0.2, y - r * 0.1);
        g.stroke();
        g.save();
        g.translate(x + r * 0.3, y - r * 0.3);
        g.rotate(-0.8);
        g.beginPath();
        g.rect(-r * 0.7, -r * 0.4, r * 1.4, r * 0.8);
        clayFill(g, tex, 0, 0, r * 0.7, r * 0.4, '#b8875a', { wet: 0, light: L, texAlpha: 0.12 });
        g.restore();
        break;
      case 'oilcan':
        g.beginPath();
        roundRectPath(g, x - r * 0.7, y - r * 0.3, r * 1.2, r * 1.1, r * 0.2);
        clayFill(g, tex, x - r * 0.1, y + r * 0.25, r * 0.6, r * 0.55, '#7d8a92', { wet: 0.3, gloss: 0.5, light: L });
        g.strokeStyle = '#5f6a72';
        g.lineWidth = r * 0.16;
        g.beginPath();
        g.moveTo(x + r * 0.4, y - r * 0.1);
        g.lineTo(x + r, y - r * 0.8);
        g.stroke();
        break;
      case 'megaphone':
        // a cone of card with a handle
        g.beginPath();
        g.moveTo(x - r * 0.8, y - r * 0.2);
        g.lineTo(x + r * 0.7, y - r * 0.75);
        g.lineTo(x + r * 0.7, y + r * 0.75);
        g.lineTo(x - r * 0.8, y + r * 0.2);
        g.closePath();
        clayFill(g, tex, x, y, r * 0.8, r * 0.75, '#e8dcc0', { wet: 0, light: L, texAlpha: 0.1 });
        g.fillStyle = '#c0392b';
        g.fillRect(x + r * 0.55, y - r * 0.75, r * 0.15, r * 1.5);
        g.strokeStyle = '#4a3020';
        g.lineWidth = r * 0.14;
        g.beginPath();
        g.moveTo(x - r * 0.2, y + r * 0.1);
        g.lineTo(x - r * 0.35, y + r * 0.85);
        g.stroke();
        break;
      case 'gloves':
        // a quilted kiln mitt with its thumb out
        g.beginPath();
        roundRectPath(g, x - r * 0.45, y - r * 0.75, r * 0.9, r * 1.5, r * 0.42);
        clayFill(g, tex, x, y, r * 0.45, r * 0.75, '#d9c49a', { wet: 0, light: L, texAlpha: 0.14 });
        g.beginPath();
        g.ellipse(x - r * 0.55, y + r * 0.05, r * 0.2, r * 0.38, -0.5, 0, TAU);
        clayFill(g, tex, x - r * 0.55, y + r * 0.05, r * 0.2, r * 0.38, '#cdb487', { wet: 0, light: L, texAlpha: 0.14 });
        g.strokeStyle = 'rgba(120,90,50,0.55)';
        g.lineWidth = Math.max(1, r * 0.06);
        for (let k = -1; k <= 1; k++) {
          g.beginPath();
          g.moveTo(x - r * 0.4, y + k * r * 0.35);
          g.lineTo(x + r * 0.4, y + k * r * 0.35);
          g.stroke();
        }
        g.fillStyle = '#8a3a2a';
        g.fillRect(x - r * 0.45, y + r * 0.55, r * 0.9, r * 0.2);
        break;
      case 'cushion':
        // a plump little cushion with a button in the middle
        g.beginPath();
        g.moveTo(x - r * 0.8, y - r * 0.55);
        g.quadraticCurveTo(x, y - r * 0.35, x + r * 0.8, y - r * 0.55);
        g.quadraticCurveTo(x + r * 0.6, y, x + r * 0.8, y + r * 0.55);
        g.quadraticCurveTo(x, y + r * 0.35, x - r * 0.8, y + r * 0.55);
        g.quadraticCurveTo(x - r * 0.6, y, x - r * 0.8, y - r * 0.55);
        g.closePath();
        clayFill(g, tex, x, y, r * 0.8, r * 0.55, '#d98a8a', { wet: 0.2, light: L, texAlpha: 0.12 });
        g.fillStyle = '#8a3a4a';
        g.beginPath();
        g.arc(x, y, r * 0.12, 0, TAU);
        g.fill();
        break;
    }
    g.restore();
  }

  // ------------------------------------------------------------ slates

  slate(g, now, stop, x, y, w, h, clapT) {
    // a clay clapperboard. The clapper stick snaps shut in three stop frames.
    g.save();
    g.translate(x, y);
    g.rotate(-0.008);
    // the board itself never changes: a chalkboard in a honey-wood frame with
    // brass screws and old chalk dust, drawn once per size and kept
    this.tile(g, `slate|${Math.round(w)}|${Math.round(h)}`, -6, -6, w + 26, h + 30, (cg) => {
      cg.translate(6, 6);
      cg.fillStyle = 'rgba(0,0,0,0.38)';
      roundRect(cg, 8, 12, w, h, 10);
      cg.beginPath();
      cg.rect(0, 0, w, h);
      clayFill(cg, this.tex, w / 2, h / 2, w / 2, h / 2, '#2c3230', { wet: 0, texAlpha: 0.12, seed: 5, light: [0.5, -0.8] });
      // chalk dust where old words were wiped off
      for (let k = 0; k < 7; k++) {
        const dg = cg.createRadialGradient(0, 0, 0, 0, 0, 1);
        dg.addColorStop(0, 'rgba(235,235,225,0.07)');
        dg.addColorStop(1, 'rgba(235,235,225,0)');
        cg.save();
        cg.translate(w * hash(k, 81), h * (0.2 + 0.7 * hash(k, 82)));
        cg.scale(60 + hash(k, 83) * 120, 18 + hash(k, 84) * 30);
        cg.rotate(-0.1);
        cg.fillStyle = dg;
        cg.fillRect(-1, -1, 2, 2);
        cg.restore();
      }
      // the frame
      const fw = 9;
      const fg = cg.createLinearGradient(0, 0, 0, h);
      fg.addColorStop(0, '#c08a52');
      fg.addColorStop(1, '#8a5a32');
      cg.strokeStyle = fg;
      cg.lineWidth = fw;
      cg.strokeRect(fw / 2, fw / 2, w - fw, h - fw);
      cg.strokeStyle = 'rgba(255,228,186,0.35)';
      cg.lineWidth = 1;
      cg.strokeRect(0.5, 0.5, w - 1, h - 1);
      cg.strokeStyle = 'rgba(30,14,6,0.55)';
      cg.strokeRect(fw - 0.5, fw - 0.5, w - fw * 2 + 1, h - fw * 2 + 1);
      cg.strokeStyle = 'rgba(80,44,20,0.35)';
      cg.lineWidth = 0.8;
      for (let k = 0; k < 3; k++) {
        cg.beginPath();
        cg.moveTo(fw, 2 + k * 2.5);
        cg.lineTo(w - fw, 2.5 + k * 2.5);
        cg.moveTo(fw, h - 2 - k * 2.5);
        cg.lineTo(w - fw, h - 2.5 - k * 2.5);
        cg.stroke();
      }
      for (const [sx, sy] of [[fw / 2, fw / 2], [w - fw / 2, fw / 2], [fw / 2, h - fw / 2], [w - fw / 2, h - fw / 2]]) {
        const sgr = cg.createRadialGradient(sx - 1, sy - 1, 0.3, sx, sy, 3.4);
        sgr.addColorStop(0, '#fff0b0');
        sgr.addColorStop(1, '#8a6420');
        cg.fillStyle = sgr;
        cg.beginPath();
        cg.arc(sx, sy, 3.2, 0, TAU);
        cg.fill();
        cg.strokeStyle = 'rgba(60,40,10,0.7)';
        cg.lineWidth = 0.8;
        cg.beginPath();
        cg.moveTo(sx - 2, sy);
        cg.lineTo(sx + 2, sy);
        cg.stroke();
      }
    });
    const k = clamp(Math.floor((now - clapT) * 12), 0, 3);
    const angle = [-0.34, -0.2, -0.06, 0][k];
    const stick = (ang, yy) => {
      g.save();
      g.translate(0, yy);
      g.rotate(ang);
      g.beginPath();
      g.rect(0, -26, w, 24);
      g.fillStyle = '#efe9df';
      g.fill();
      g.clip();
      g.fillStyle = '#2c3230';
      for (let s = -40; s < w + 40; s += 56) {
        g.beginPath();
        g.moveTo(s, -26);
        g.lineTo(s + 28, -26);
        g.lineTo(s + 10, -2);
        g.lineTo(s - 18, -2);
        g.closePath();
        g.fill();
      }
      g.restore();
    };
    stick(0, 0); // the fixed lower stick
    stick(angle, -26); // the clapper, hinged at the left
    g.restore();
  }

  dim(g, a = 0.4) {
    g.fillStyle = `rgba(15,10,14,${a})`;
    g.fillRect(0, STRIP, W, H - STRIP * 2);
  }

  // A chalk menu: one row per item. Rows are tappable: each registers a hit box.
  drawMenu(g, items, sel, ox, oy, x, y, w, rowH, now, stop, opts = {}) {
    items.forEach((it, k) => {
      const ry = y + k * rowH;
      const on = k === sel;
      const nudge = on && it.locked && now - this.nudgeT < 0.3 ? (stop % 2 ? 4 : -4) : 0;
      g.save();
      g.translate(nudge, 0);
      if (on) {
        g.fillStyle = 'rgba(240,168,96,0.2)';
        roundRect(g, x, ry + 2, w, rowH - 4, 8);
        g.strokeStyle = 'rgba(240,180,74,0.7)';
        g.lineWidth = 2;
        g.beginPath();
        roundRectPath(g, x, ry + 2, w, rowH - 4, 8);
        g.stroke();
        // a chalk arrow that nudges on fours
        const ax = x + 12 + ((stop >> 2) % 2) * 2;
        const ay = ry + rowH / 2 + (it.sub && opts.subs !== false ? -6 : 0);
        g.fillStyle = '#f0b44a';
        g.beginPath();
        g.moveTo(ax, ay - 7);
        g.lineTo(ax + 11, ay);
        g.lineTo(ax, ay + 7);
        g.closePath();
        g.fill();
      }
      g.globalAlpha = it.locked ? 0.45 : 1;
      const tx = x + 34;
      const hasSub = it.sub && opts.subs !== false;
      g.font = `bold ${opts.size || 19}px ${ROUND}`;
      g.fillStyle = on ? '#fff1d6' : '#efe6d6';
      g.fillText(it.label, tx, ry + (hasSub ? rowH * 0.46 : rowH / 2 + 7));
      if (it.levels) {
        const lw = g.measureText(it.label).width;
        for (let l = 0; l < it.levels; l++) {
          g.fillStyle = l < it.level ? '#f0b44a' : 'rgba(255,240,220,0.25)';
          g.beginPath();
          g.arc(tx + lw + 16 + l * 14, ry + rowH * 0.46 - 6, 5, 0, TAU);
          g.fill();
        }
      }
      if (hasSub) {
        g.font = `14px ${CHALK}`;
        g.fillStyle = 'rgba(239,230,214,0.75)';
        g.fillText(it.sub, tx, ry + rowH * 0.84);
      }
      if (it.star) {
        g.font = `bold 14px ${MONO}`;
        starPath(g, x + w - 14 - g.measureText(it.right || '').width - 16, ry + rowH / 2, 9, 4);
        g.fillStyle = it.star === 'gold' ? '#ffd36a' : '#cfd6dc';
        g.fill();
      }
      if (it.right) {
        g.textAlign = 'right';
        g.font = `bold 14px ${MONO}`;
        g.fillStyle = it.locked ? 'rgba(239,230,214,0.6)' : '#f0b44a';
        g.fillText(it.right, x + w - 14, hasSub && it.dare ? ry + rowH * 0.46 : ry + rowH / 2 + 5);
        g.textAlign = 'left';
      }
      if (it.locked && !it.right) this.drawLock(g, x + w - 26, ry + rowH / 2);
      g.restore();
      this.hits.push({ id: it.id, x: ox + x, y: oy + ry, w, h: rowH });
    });
  }

  drawLock(g, x, y) {
    g.strokeStyle = '#efe6d6';
    g.lineWidth = 2.5;
    g.beginPath();
    g.arc(x, y - 4, 6, Math.PI, 0);
    g.stroke();
    g.fillStyle = '#efe6d6';
    g.fillRect(x - 8, y - 4, 16, 12);
    g.fillStyle = '#2c3230';
    g.fillRect(x - 1, y, 2, 4);
  }

  footer(g, text, x, y, align = 'left') {
    g.font = `bold 13px ${MONO}`;
    g.fillStyle = '#f0b44a';
    g.textAlign = align;
    g.fillText(text, x, y);
    g.textAlign = 'left';
  }

  drawTitle(g, now, stop, ui) {
    this.dim(g, 0.35);
    const x = 130;
    const y = 62;
    const w = 700;
    const h = 444;
    this.slate(g, now, stop, x, y, w, h, ui.clapT ?? -10);
    g.save();
    g.translate(x, y);
    g.textAlign = 'center';
    clayText(g, 'KILNFRAME', w / 2, 56, 50, '#f0a860', 1, 'center');
    g.font = `17px ${CHALK}`;
    g.fillStyle = '#efe6d6';
    g.fillText('a stop-motion clay runner, in five acts', w / 2, 80);
    g.textAlign = 'left';
    // two columns: where to start on the left, the studio on the right
    const m = ui.menu;
    const split = m.items.findIndex((i) => i.col === 2);
    const left = m.items.slice(0, split);
    const right = m.items.slice(split);
    const rowH = Math.min(48, Math.floor(290 / Math.max(left.length, right.length)));
    const cw = (w - 84) / 2;
    g.font = `bold 11px ${MONO}`;
    g.fillStyle = 'rgba(240,180,74,0.8)';
    g.fillText('SHOOT', 40, 104);
    g.fillText('STUDIO', 52 + cw, 104);
    this.drawMenu(g, left, ui.sel, x, y, 30, 110, cw, rowH, now, stop, { size: 18 });
    this.drawMenu(g, right, ui.sel - split, x, y, 54 + cw, 110, cw, rowH, now, stop, { size: 18 });
    // Slip, in the chosen clay, rolling beside its row
    const ci = right.findIndex((i) => i.id === 'skin');
    if (ci >= 0) {
      // beside the row's name, clear of the clay body's trait underneath
      g.font = `bold 18px ${ROUND}`;
      const lx = Math.min(54 + cw * 2 - 104, 54 + cw + 34 + g.measureText(right[ci].label).width + 22);
      const ly = 110 + ci * rowH + rowH * 0.3;
      const wob = ((stop >> 2) % 2) * 0.06;
      lump(g, this.tex, lx, ly, 12 * (1 + wob), 10 * (1 - wob), this.clayColor({ heat: 8 }), 17, stop >> 1, { wet: 0.7, light: [0.5, -0.8] });
    }
    g.strokeStyle = 'rgba(239,230,214,0.35)';
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(30, h - 44);
    g.lineTo(w - 30, h - 44);
    g.stroke();
    this.footer(g, `TAKE ${ui.take}   BEST ${String(ui.best).padStart(6, '0')}   KILN LOG ${ui.kiln || 0} POTS`, 40, h - 18);
    g.textAlign = 'right';
    const blink = (stop >> 3) % 2 === 0;
    g.fillStyle = blink ? '#ffffff' : 'rgba(255,255,255,0.55)';
    g.font = `bold 14px ${ROUND}`;
    g.fillText(ui.touch ? 'tap a row' : '↑ ↓ choose   → pick', w - 40, h - 18);
    g.restore();
    g.textAlign = 'left';
  }

  // the pause menu, and the options (from the pause menu or the title)
  drawPaused(g, now, stop, ui) {
    this.dim(g, 0.55);
    const m = ui.menu;
    // a long list (the options) splits into two columns so every row stays a good size to tap
    const two = m.items.length > 9;
    const split = two ? Math.ceil(m.items.length / 2) : m.items.length;
    const w = two ? 800 : m.title === 'OPTIONS' ? 460 : 400;
    const x = (W - w) / 2;
    const rowH = two ? 50 : m.items.length > 7 ? 42 : 44;
    const h = 76 + split * rowH;
    const y = Math.max(STRIP + 8, (H - h) / 2);
    g.fillStyle = 'rgba(30,26,28,0.92)';
    roundRect(g, x, y, w, h, 12);
    g.textAlign = 'center';
    clayText(g, m.title, W / 2, y + 50, 36, '#f0b44a', 1, 'center');
    g.textAlign = 'left';
    if (!two) this.drawMenu(g, m.items, ui.sel, 0, 0, x + 20, y + 66, w - 40, rowH, now, stop, { subs: false, size: 18 });
    else {
      const cw = (w - 60) / 2;
      this.drawMenu(g, m.items.slice(0, split), ui.sel, 0, 0, x + 20, y + 66, cw, rowH, now, stop, { subs: false, size: 18 });
      this.drawMenu(g, m.items.slice(split), ui.sel - split, 0, 0, x + 40 + cw, y + 66, cw, rowH, now, stop, { subs: false, size: 18 });
    }
  }

  // Between reels: the bench as it comes, a steady one or a wild one
  drawBranch(g, now, stop, ui) {
    this.dim(g, 0.5);
    const x = 150;
    const y = 70;
    const w = 660;
    const h = 380;
    this.slate(g, now, stop, x, y, w, h, -8);
    g.save();
    g.translate(x, y);
    clayText(g, 'THE NEXT BENCH', 36, 52, 34, '#f0a860', 1, 'left');
    g.font = `15px ${CHALK}`;
    g.fillStyle = 'rgba(239,230,214,0.8)';
    g.fillText('Take the next reel as it comes, play it safe, or push your luck.', 38, 82);
    this.drawMenu(g, ui.menu.items, ui.sel, x, y, 30, 104, w - 60, 78, now, stop, { size: 21 });
    // your masterpiece so far, with the band this reel just added
    if (ui.piece) {
      drawPiece(g, ui.piece, w - 70, 84, 62, 70);
      g.textAlign = 'center';
      g.font = `bold 10px ${MONO}`;
      g.fillStyle = 'rgba(240,180,74,0.85)';
      g.fillText(`MASTERPIECE · BAND ${ui.piece.bands.length}`, w - 70, 99);
      g.textAlign = 'left';
    }
    g.restore();
    g.textAlign = 'left';
  }

  // The puzzle box: ten handmade benches in two columns, and the brief for the one picked
  drawPuzzles(g, now, stop, ui) {
    this.dim(g, 0.45);
    const x = 80;
    const y = 36;
    const w = 800;
    const h = 470;
    this.slate(g, now, stop, x, y, w, h, -6);
    g.save();
    g.translate(x, y);
    clayText(g, 'PUZZLE BOX', 36, 50, 34, '#f0a860', 1, 'left');
    g.font = `15px ${CHALK}`;
    g.fillStyle = 'rgba(239,230,214,0.8)';
    g.fillText('One pellet of clay, so any hit ends it, and only so many changes of shape.', 38, 78);
    g.fillText('Changing shape in the air, and the shape you land in, are free. Solve it in par for a gold star.', 38, 96);
    const items = ui.menu.items;
    const half = 5;
    const cw = (w - 80) / 2;
    const rowH = 54;
    this.drawMenu(g, items.slice(0, half), ui.sel, x, y, 26, 108, cw, rowH, now, stop, { size: 17 });
    this.drawMenu(g, items.slice(half, half * 2), ui.sel - half, x, y, 54 + cw, 108, cw, rowH, now, stop, { size: 17 });
    // the brief for the puzzle picked, and Back
    const pick = items[ui.sel];
    const pz = pick?.id?.startsWith('pz_') ? PUZZLES.find((p) => p.id === pick.id.slice(3)) : null;
    g.strokeStyle = 'rgba(239,230,214,0.3)';
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(30, 392);
    g.lineTo(w - 30, 392);
    g.stroke();
    if (pz && !pick.locked) {
      g.font = `16px ${CHALK}`;
      g.fillStyle = '#ffe9b0';
      g.fillText(`“${pz.text}”`, 38, 418, w - 220);
    }
    this.drawMenu(g, items.slice(half * 2), ui.sel - half * 2, x, y, w - 190, 398, 160, 44, now, stop, { size: 17 });
    g.restore();
    g.textAlign = 'left';
  }

  // A puzzle bench's own strip: its name, its brief, the changes of shape left
  // (the last pip is the spare: spend it and the solve is out of par), and any pots it asks for
  drawPuzzleBar(g, s, now, stop, pz) {
    const bw = 440;
    const bx = W / 2 - bw / 2;
    const by = H - 62;
    plaque(g, bx, by, bw, 34, 9, 0.62);
    g.font = `bold 12px ${MONO}`;
    g.fillStyle = '#f0b44a';
    g.fillText(`PUZZLE ${pz.n} · ${pz.name.toUpperCase()}`.slice(0, 30), bx + 12, by + 21);
    const total = s.par + 1;
    const left = Math.max(0, s.budget);
    const px = bx + bw - 14 - total * 18 - (s.needPots ? 64 : 0);
    g.font = `bold 11px ${MONO}`;
    g.fillStyle = 'rgba(239,230,214,0.75)';
    g.textAlign = 'right';
    g.fillText('CHANGES', px - 6, by + 21);
    g.textAlign = 'left';
    const flash = left === 0 && (stop >> 2) % 2 === 0;
    for (let k = 0; k < total; k++) {
      const cx = px + 8 + k * 18;
      const spare = k === total - 1;
      const on = k < left;
      g.beginPath();
      g.arc(cx, by + 17, 6.5, 0, TAU);
      if (on) {
        g.fillStyle = spare ? '#cfd6dc' : '#ffd36a';
        g.fill();
      } else {
        g.strokeStyle = flash ? SIG.danger : 'rgba(255,240,220,0.4)';
        g.lineWidth = 1.5;
        g.stroke();
      }
    }
    if (s.needPots) {
      g.font = `bold 12px ${MONO}`;
      g.fillStyle = s.pots.length >= s.needPots ? '#9fe8d8' : '#efe6d6';
      g.textAlign = 'right';
      g.fillText(`POT ${s.pots.length}/${s.needPots}`, bx + bw - 12, by + 21);
      g.textAlign = 'left';
    }
    // the brief, chalked on a strip under the reel tag for the first few frames
    // (it's on the puzzle box too), so it doesn't sit over the points as they pop
    if (s.step - s.start > 2) return;
    g.font = `15px ${CHALK}`;
    const tw = Math.min(W - 460, g.measureText(pz.text).width + 28);
    plaque(g, W / 2 - tw / 2, 130, tw, 26, 8, 0.55);
    g.textAlign = 'center';
    g.fillStyle = 'rgba(255,233,176,0.95)';
    g.fillText(pz.text, W / 2, 148, W - 488);
    g.textAlign = 'left';
  }

  // the end of a puzzle: solved (in par for a gold star) or cut, and why
  drawPuzzleOver(g, s, now, stop, ui, t) {
    this.dim(g, 0.45);
    const x = 190;
    const y = 52;
    const w = 580;
    const h = 436;
    this.slate(g, now, stop, x, y, w, h, (this.overT ?? now) + 0.7);
    g.save();
    g.translate(x, y);
    g.textAlign = 'center';
    const pz = ui.puzzle || {};
    g.font = `bold 12px ${MONO}`;
    g.fillStyle = 'rgba(240,180,74,0.85)';
    g.fillText(`PUZZLE ${pz.n} · ${String(pz.name || '').toUpperCase()}`, w / 2, 34);
    clayText(g, ui.menu.title, w / 2, 78, 42, s.won ? '#9fe8d8' : '#ff7a5a', 1, 'center');
    const st = pz.star;
    const used = s.par + 1 - s.budget;
    const why = s.won
      ? st?.star === 'gold'
        ? `In par: ${used} ${used === 1 ? 'change' : 'changes'} of shape. That's the clever way.`
        : `Solved with ${used} changes. Par is ${s.par}: there's a cleverer way.`
      : s.cause === 'fired'
        ? 'Fired solid. Watch the heat: coils and hot plates add up.'
        : s.cause === 'unfired'
          ? `You got to the end, but the puzzle wanted ${s.needPots} pot fired on the way.`
          : 'One hit is all it takes in a puzzle.';
    // below the star, clear of any notebook note that pops up top
    g.font = `17px ${CHALK}`;
    g.fillStyle = '#efe6d6';
    g.fillText(why, w / 2, 226, w - 40);
    // the star: gold for par, silver for solved; it lands on a stop frame
    if (s.won && t > 0.9) {
      const gold = st?.star === 'gold';
      const pop = Math.min(1, (Math.floor((t - 0.9) * 12) / 12) * 3);
      g.save();
      g.translate(w / 2, 142);
      g.scale(0.6 + 0.4 * pop, 0.6 + 0.4 * pop);
      starPath(g, 0, 0, 38, 17);
      g.fillStyle = gold ? '#ffd36a' : '#cfd6dc';
      g.fill();
      g.strokeStyle = gold ? '#a86a10' : '#6c757c';
      g.lineWidth = 3;
      g.stroke();
      g.restore();
      g.font = `bold 13px ${MONO}`;
      g.fillStyle = gold ? '#ffe27a' : '#dfe6ea';
      const nx = PUZZLES[pz.n];
      g.fillText(`${st?.better ? 'UPGRADED TO GOLD' : gold ? 'GOLD STAR' : 'SILVER STAR'}${st?.first && nx ? `  ·  PUZZLE ${pz.n + 1} IS OPEN` : ''}`, w / 2, 200);
    } else if (!s.won) {
      g.font = `15px ${CHALK}`;
      g.fillStyle = 'rgba(239,230,214,0.75)';
      g.fillText('Step back a frame to try that bit again, or start the puzzle over.', w / 2, 168);
    }
    g.textAlign = 'left';
    if (t > 1.3) this.drawMenu(g, ui.menu.items, ui.sel, x, y, 110, 240, w - 220, 36, now, stop, { subs: false, size: 17 });
    g.restore();
    g.textAlign = 'left';
  }

  // Your masterpieces on a shelf: every one fired by wrapping a campaign, and the
  // one from your latest take, still unfired, if it didn't wrap
  drawPieceShelf(g, now, stop, ui) {
    this.dim(g, 0.45);
    const x = 70;
    const y = 40;
    const w = 820;
    const h = 466;
    this.slate(g, now, stop, x, y, w, h, -8);
    g.save();
    g.translate(x, y);
    clayText(g, 'YOUR MASTERPIECE', 36, 50, 32, '#f0a860', 1, 'left');
    g.font = `15px ${CHALK}`;
    g.fillStyle = 'rgba(239,230,214,0.85)';
    const lines = [
      'Every reel of a campaign adds a band of clay, shaped by the shape you held most:',
      'BALL swells a belly, FLAT spreads a shoulder, SPRING stretches a neck, COIL lays a ridge.',
      'Hits crack it (plenty of cracks get mended in gold). How hot you ran sets the glaze.',
      'Wrap the campaign to fire it. Its shape decides how the story ends.',
    ];
    lines.forEach((l, k) => g.fillText(l, 38, 80 + k * 20, w - 76));
    const pieces = [...(ui.shelf || []).slice(0, 4), ...(ui.lastPiece ? [ui.lastPiece] : [])];
    // the plank
    const py = 372;
    g.fillStyle = '#7a4e32';
    g.fillRect(40, py, w - 80, 12);
    g.fillStyle = 'rgba(255,230,200,0.3)';
    g.fillRect(40, py, w - 80, 2);
    g.fillStyle = 'rgba(0,0,0,0.3)';
    g.fillRect(40, py + 12, w - 80, 5);
    if (!pieces.length) {
      g.setLineDash([6, 6]);
      g.strokeStyle = 'rgba(239,230,214,0.4)';
      g.lineWidth = 2;
      g.beginPath();
      g.ellipse(w / 2, py - 70, 50, 66, 0, 0, TAU);
      g.stroke();
      g.setLineDash([]);
      g.textAlign = 'center';
      g.font = `16px ${CHALK}`;
      g.fillStyle = 'rgba(239,230,214,0.75)';
      g.fillText('Nothing on the shelf yet. Play a campaign take and it starts to take shape.', w / 2, py + 40);
    }
    const slot = (w - 80) / Math.max(1, pieces.length);
    pieces.forEach((p, k) => {
      const cx = 40 + slot * (k + 0.5);
      drawPiece(g, p, cx, py, 170, Math.min(150, slot - 30));
      g.textAlign = 'center';
      g.font = `bold 13px ${ROUND}`;
      g.fillStyle = p.fired ? '#fff1d6' : 'rgba(239,230,214,0.7)';
      g.fillText(p.fired ? PIECE_NAMES[p.ending] : 'Unfired', cx, py + 36, slot - 12);
      g.font = `12px ${CHALK}`;
      g.fillStyle = 'rgba(239,230,214,0.7)';
      const sub = p.fired ? `${p.glaze} glaze  ·  ${p.bands.length} bands${p.gold ? '  ·  gold seams' : ''}` : `${p.bands.length} bands so far: wrap a campaign`;
      g.fillText(sub, cx, py + 54, slot - 12);
    });
    g.textAlign = 'left';
    this.drawMenu(g, ui.menu.items, ui.sel, x, y, w - 180, 24, 150, 44, now, stop, { size: 17 });
    g.restore();
    g.textAlign = 'left';
  }

  // ------------------------------------------------------------ side quests

  onSide(st, ev, now) {
    for (const e of ev) {
      if (e.k === 'dip' || e.k === 'wrong') this.dipFlash = { form: e.k === 'dip' ? e.form : e.got, t: now, bad: e.k === 'wrong' };
      if (e.k === 'catch' || e.k === 'smash' || e.k === 'tangle' || e.k === 'bounce') this.catPops = [...(this.catPops || []).filter((p) => now - p.t < 0.8), { ...e, t: now }];
      if (e.k === 'nudge') this.wheelNudge = { dir: e.dir, t: now };
      if (e.k === 'recipe') this.recipeT = now;
      if (e.k === 'miss') this.findMiss = [...(this.findMiss || []).filter((m) => now - m.t < 0.6), { x: e.x, y: e.y, t: now }];
    }
  }

  drawSide(g, now, stop, ui) {
    const st = ui.side;
    if (!st) return;
    this.dim(g, 0.5);
    const info = SIDES.find((x) => x.id === st.kind);
    if (st.kind === 'wheel') this.drawWheelGame(g, st, now, stop);
    else if (st.kind === 'cat') this.drawCatGame(g, st, now, stop);
    else if (st.kind === 'find') this.drawFindGame(g, st, now, stop);
    else this.drawGlazeGame(g, st, now, stop);
    // the rules, chalked up top for the first few seconds
    if (!st.done && now - st.t0 < 4.5) {
      g.font = `15px ${CHALK}`;
      const tw = Math.min(W - 120, g.measureText(info.text).width + 30);
      plaque(g, W / 2 - tw / 2, 44, tw, 28, 8, 0.72);
      g.textAlign = 'center';
      g.fillStyle = '#ffe9b0';
      g.fillText(info.text, W / 2, 63, W - 150);
      g.textAlign = 'left';
    }
    if (st.done && now - st.endAt > 0.6) {
      this.dim(g, 0.4);
      const x = 270;
      const y = 120;
      const w = 420;
      const h = 300;
      this.slate(g, now, stop, x, y, w, h, st.endAt + 0.6);
      g.save();
      g.translate(x, y);
      g.textAlign = 'center';
      clayText(g, info.name.toUpperCase(), w / 2, 50, 30, '#f0a860', 1, 'center');
      const line = st.kind === 'find' ? `${st.things.filter((x) => x.found).length} of ${st.things.length} found  ·  ${st.score} points` : st.kind === 'wheel' ? `${st.score}% on the line` : st.kind === 'cat' ? `${st.score} ${st.score === 1 ? 'pot' : 'pots'} caught` : `a recipe of ${st.score} ${st.score === 1 ? 'dip' : 'dips'}`;
      clayText(g, line, w / 2, 96, 26, '#fff1d6', 1, 'center');
      g.font = `bold 13px ${MONO}`;
      g.fillStyle = ui.sideBest?.fresh ? '#9fe8d8' : '#f0b44a';
      g.fillText(ui.sideBest?.fresh ? '*  NEW BEST  *' : `BEST ${ui.sideBest?.best ?? 0}${st.kind === 'wheel' ? '%' : ''}`, w / 2, 122);
      g.textAlign = 'left';
      if (now - st.endAt > 1) this.drawMenu(g, ui.menu?.items || [], ui.sel, x, y, 70, 140, w - 140, 44, now, stop, { subs: false, size: 18 });
      g.restore();
      g.textAlign = 'left';
    }
  }

  // Throw a pot: a banding wheel, a chalk outline, and the wall rising row by row
  drawWheelGame(g, st, now) {
    const cx = W / 2;
    const base = 440;
    const U = 120; // a radius of 1, in pixels
    const PH = 270; // the pot's height
    const shape = WHEEL_SHAPES.find((x) => x.id === st.shape);
    const rowH = PH / WHEEL_ROWS;
    // the wheel head, spinning
    g.fillStyle = '#3a2a22';
    g.beginPath();
    g.ellipse(cx, base + 22, 230, 40, 0, 0, TAU);
    g.fill();
    g.fillStyle = '#6b5446';
    g.beginPath();
    g.ellipse(cx, base + 12, 210, 34, 0, 0, TAU);
    g.fill();
    g.strokeStyle = 'rgba(255,240,220,0.25)';
    g.lineWidth = 2;
    const spin = st.phase === 'throw' ? now * 6 : now * 0.6;
    for (let k = 0; k < 6; k++) {
      const a = spin + (k * TAU) / 6;
      g.beginPath();
      g.ellipse(cx, base + 12, 190, 30, 0, a, a + 0.35);
      g.stroke();
    }
    // the chalk line to follow
    g.setLineDash([7, 7]);
    g.strokeStyle = 'rgba(255,248,230,0.85)';
    g.lineWidth = 2.5;
    for (const side of [-1, 1]) {
      g.beginPath();
      for (let k = 0; k <= 40; k++) {
        const u = k / 40;
        const xx = cx + side * shape.r(u) * U;
        const yy = base - u * PH;
        if (k) g.lineTo(xx, yy);
        else g.moveTo(xx, yy);
      }
      g.stroke();
    }
    g.setLineDash([]);
    // the wall thrown so far: wet clay, row by row, and the row on the wheel now
    const rows = st.phase === 'throw' ? [...st.rows, st.r] : st.rows;
    if (rows.length) {
      const pts = rows.map((r, i) => [base - i * rowH, r * U]);
      g.beginPath();
      g.moveTo(cx - pts[0][1], base);
      for (const [y, r] of pts) g.lineTo(cx - r, y);
      const topY = pts[pts.length - 1][0] - rowH;
      g.lineTo(cx - pts[pts.length - 1][1], topY);
      g.lineTo(cx + pts[pts.length - 1][1], topY);
      for (let i = pts.length - 1; i >= 0; i--) g.lineTo(cx + pts[i][1], pts[i][0]);
      g.lineTo(cx + pts[0][1], base);
      g.closePath();
      const grd = g.createLinearGradient(cx - U * 1.2, 0, cx + U * 1.2, 0);
      grd.addColorStop(0, '#6a3a22');
      grd.addColorStop(0.4, '#b86a42');
      grd.addColorStop(0.6, '#e0a07a');
      grd.addColorStop(1, '#6a3a22');
      g.fillStyle = grd;
      g.fill();
      // throwing rings, turning with the wheel
      g.strokeStyle = 'rgba(60,24,12,0.35)';
      g.lineWidth = 1.5;
      for (let i = 1; i < pts.length; i += 2) {
        const [y, r] = pts[i];
        g.beginPath();
        g.ellipse(cx, y, r, 4, 0, 0, Math.PI);
        g.stroke();
      }
      // where a row strayed off the line, a chalk tick beside it
      st.rows.forEach((r, i) => {
        if (rowScore(r, shape.r(i / (WHEEL_ROWS - 1))) < 0.5) {
          g.fillStyle = 'rgba(255,122,90,0.85)';
          g.fillRect(cx + U * 1.3, base - i * rowH - 3, 10, 3);
        }
      });
      // the potter's fingertips at the rim of the row being thrown
      if (st.phase === 'throw') {
        const [y, r] = pts[pts.length - 1];
        const push = this.wheelNudge && now - this.wheelNudge.t < 0.15 ? this.wheelNudge.dir : null;
        for (const side of [-1, 1]) {
          const fx = cx + side * (r + 12 + (push === 'left' ? -6 : push === 'right' ? 6 : 0));
          g.fillStyle = '#f2c8a8';
          g.beginPath();
          g.ellipse(fx, y - 4, 11, 8, 0, 0, TAU);
          g.fill();
          g.strokeStyle = 'rgba(90,50,30,0.5)';
          g.lineWidth = 1.5;
          g.stroke();
        }
      }
    }
    // what's happening, and the pots so far
    g.textAlign = 'center';
    const n = Math.min(st.pot + 1, WHEEL_POTS);
    g.font = `bold 13px ${MONO}`;
    g.fillStyle = 'rgba(240,180,74,0.9)';
    g.fillText(`THROW A POT  ·  ${n} OF ${WHEEL_POTS}`, cx, 98);
    if (st.phase === 'show') clayText(g, `Throw ${WHEEL_SHAPES.find((x) => x.id === st.shape).name}`, cx, 140, 30, '#fff1d6', 1, 'center');
    if (st.phase === 'throw') {
      const live = st.rows.length ? Math.round((st.rows.reduce((a, r, i) => a + rowScore(r, shape.r(i / (WHEEL_ROWS - 1))), 0) / st.rows.length) * 100) : 100;
      clayText(g, `${live}%`, cx, 140, 30, live >= 80 ? '#9fe8d8' : live >= 50 ? '#ffe27a' : '#ff9a7a', 1, 'center');
    }
    if (st.phase === 'look') {
      const pct = st.scores[st.scores.length - 1];
      clayText(g, `${pct}%  ·  ${pct >= 90 ? 'beautiful' : pct >= 75 ? 'lovely' : pct >= 50 ? 'a bit wonky' : 'a wobbly one'}`, cx, 140, 28, '#fff1d6', 1, 'center');
    }
    g.textAlign = 'left';
    st.scores.forEach((p, k) => {
      g.font = `bold 14px ${ROUND}`;
      g.fillStyle = '#efe6d6';
      g.fillText(`pot ${k + 1}: ${p}%`, 40, 120 + k * 22);
    });
    // a tap on either half of the picture pulls in or lets out
    if (st.phase === 'throw') {
      this.hits.push({ id: 'side_in', x: 0, y: 80, w: W / 2, h: H - 110 });
      this.hits.push({ id: 'side_out', x: W / 2, y: 80, w: W / 2, h: H - 110 });
      g.font = `bold 15px ${ROUND}`;
      g.fillStyle = 'rgba(255,240,220,0.7)';
      const arrow = (x, d) => {
        g.beginPath();
        g.moveTo(x, base - 5);
        g.lineTo(x - d * 10, base - 12);
        g.lineTo(x - d * 10, base + 2);
        g.closePath();
        g.fill();
      };
      arrow(40, 1);
      g.fillText('PULL IN', 50, base);
      g.textAlign = 'right';
      g.fillText('LET OUT', W - 50, base);
      g.textAlign = 'left';
      arrow(W - 30, 1);
    }
  }

  // Cat on the shelf: the cat on a high shelf, pots falling, Slip rolling under them
  drawCatGame(g, st, now, stop) {
    const lx = (l) => W / 2 + (l - 1) * 200;
    const shelfY = 150;
    const floor = 462;
    // the shelf, with the pots still on it
    g.fillStyle = '#6a4228';
    g.fillRect(150, shelfY, W - 300, 12);
    g.fillStyle = 'rgba(0,0,0,0.3)';
    g.fillRect(150, shelfY + 12, W - 300, 5);
    for (let k = 0; k < 9; k++) firedPot(g, this.tex, 190 + k * 72, shelfY, 26 + (k % 3) * 6, 18, ['#c98d66', '#2f8f88', '#e8cfb0'][k % 3], k % 3 === 1, k + 50);
    // the cat, sitting by the lane it's about to swat
    const cxc = lx(st.cat) + 34;
    const cy = shelfY - 6;
    const paw = st.warn && now - st.warn.at < 0.6;
    g.fillStyle = '#4a3f3a';
    g.beginPath();
    g.ellipse(cxc, cy - 30, 30, 30, 0, 0, TAU);
    g.fill();
    g.beginPath();
    g.arc(cxc + 4, cy - 72, 20, 0, TAU);
    g.fill();
    for (const s of [-1, 1]) {
      g.beginPath();
      g.moveTo(cxc + 4 + s * 16, cy - 84);
      g.lineTo(cxc + 4 + s * 12, cy - 104);
      g.lineTo(cxc + 4 + s * 4, cy - 90);
      g.fill();
    }
    // the tail, twitching on fours
    g.strokeStyle = '#4a3f3a';
    g.lineWidth = 8;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(cxc + 26, cy - 10);
    g.quadraticCurveTo(cxc + 70, cy - 20 - ((stop >> 2) % 2) * 14, cxc + 60, cy - 60);
    g.stroke();
    g.fillStyle = '#ffe27a';
    for (const s of [-1, 1]) {
      g.beginPath();
      g.ellipse(cxc + 4 + s * 8, cy - 74, 4, paw ? 2 : 4, 0, 0, TAU);
      g.fill();
    }
    // the paw: up over the lane, then down
    g.fillStyle = '#5a4d47';
    g.beginPath();
    g.ellipse(lx(st.cat) + 4, paw ? cy - 50 : cy - 8, 9, 7, 0, 0, TAU);
    g.fill();
    // falling pots, yarn and gold
    for (const p of st.pots) {
      const f = potFall(p, now);
      const x = lx(p.lane);
      if (p.landed) {
        // what became of it, for a moment
        if (p.yarn || p.lane === st.lane) continue;
        g.fillStyle = '#a86a4a';
        for (let k = 0; k < 6; k++) g.fillRect(x - 30 + k * 11, floor - 6 - (k % 2) * 6, 9, 6);
        continue;
      }
      const y = shelfY - 20 + f * f * (floor - shelfY - 30);
      g.save();
      g.translate(x, y);
      g.rotate(f * 4 * (p.lane - 1 || 1));
      if (p.yarn) {
        g.fillStyle = '#d0483a';
        g.beginPath();
        g.arc(0, 0, 18, 0, TAU);
        g.fill();
        g.strokeStyle = 'rgba(255,220,210,0.7)';
        g.lineWidth = 2;
        for (let k = -1; k <= 1; k++) {
          g.beginPath();
          g.arc(k * 6, 0, 14, 0.8, 2.4);
          g.stroke();
        }
      } else firedPot(g, this.tex, 0, 18, p.gold ? 40 : 34, 24, p.gold ? '#f2c14e' : '#c98d66', p.gold, 60 + (p.at * 10) | 0);
      g.restore();
    }
    // Slip, rolling to its lane
    const tx = lx(st.lane);
    this.catSlipX = this.catSlipX === undefined ? tx : this.catSlipX + (tx - this.catSlipX) * 0.35;
    const sx = this.catSlipX;
    const wob = (stop >> 2) % 2;
    lump(g, this.tex, sx, floor - 26 - wob * 2, 34 + wob * 2, 28 - wob * 2, this.clayColor({ heat: 20 }), 17, stop >> 2, { wet: 0.6, light: [0.5, -0.8] });
    g.fillStyle = '#fff';
    g.beginPath();
    g.arc(sx - 6, floor - 36, 5, 0, TAU);
    g.arc(sx + 8, floor - 36, 5, 0, TAU);
    g.fill();
    g.fillStyle = '#1a1010';
    g.fillRect(sx - 5, floor - 39, 3, 4);
    g.fillRect(sx + 9, floor - 39, 3, 4);
    // what just happened, popped above the lane
    for (const p of this.catPops || []) {
      const a = (now - p.t) / 0.8;
      if (a > 1) continue;
      g.textAlign = 'center';
      g.font = `bold 20px ${ROUND}`;
      g.fillStyle = p.k === 'catch' ? (p.gold ? '#ffd36a' : '#9fe8d8') : p.k === 'bounce' ? '#efe6d6' : '#ff7a5a';
      g.fillText(p.k === 'catch' ? (p.gold ? '+3 GOLD!' : '+1') : p.k === 'smash' ? 'SMASH' : p.k === 'tangle' ? 'TANGLED' : 'BOING', lx(p.lane), floor - 90 - a * 30);
      g.textAlign = 'left';
    }
    // the score, and a cracked pot for every slip
    clayText(g, String(st.caught), 40, 120, 34, '#fff1d6', 1, 'left');
    g.font = `bold 12px ${MONO}`;
    g.fillStyle = 'rgba(240,180,74,0.9)';
    g.fillText('CAUGHT', 42, 138);
    for (let k = 0; k < CAT_MISSES; k++) {
      const mx = W - 110 + k * 30;
      g.strokeStyle = k < st.misses ? '#ff7a5a' : 'rgba(239,230,214,0.3)';
      g.lineWidth = 4;
      g.beginPath();
      g.moveTo(mx - 8, 104);
      g.lineTo(mx + 8, 120);
      g.moveTo(mx + 8, 104);
      g.lineTo(mx - 8, 120);
      g.stroke();
    }
    g.font = `bold 12px ${MONO}`;
    g.fillStyle = 'rgba(240,180,74,0.9)';
    g.fillText('SLIPS', W - 120, 138);
    // a tap on a lane rolls straight there
    for (let l = 0; l < CAT_LANES; l++) this.hits.push({ id: 'lane' + l, x: lx(l) - 100, y: 80, w: 200, h: H - 110 });
  }

  // Lost in the studio: a cluttered set of shelves with six things hidden in it
  drawFindGame(g, st, now, stop) {
    // the back wall and the shelves
    g.fillStyle = '#3b2a22';
    g.fillRect(30, 78, W - 60, 366);
    g.fillStyle = 'rgba(255,220,180,0.05)';
    for (let k = 0; k < 14; k++) g.fillRect(30 + k * 66, 78, 2, 366);
    for (const y of FIND_SHELVES) {
      g.fillStyle = '#6a4228';
      g.fillRect(30, y, W - 60, 10);
      g.fillStyle = 'rgba(0,0,0,0.35)';
      g.fillRect(30, y + 10, W - 60, 6);
    }
    const CL = ['#c98d66', '#8a9a7a', '#b8a48a', '#7a6a8a'];
    // the clutter first, then the hidden things among it, in clay-ish colours so they
    // blend, then a few more bits in front of them
    const clutter = (c) => {
      const col = CL[c.hue];
      if (c.kind === 'pot' || c.kind === 'jar' || c.kind === 'bowl') {
        const h = c.kind === 'bowl' ? c.size * 0.6 : c.kind === 'jar' ? c.size * 1.3 : c.size;
        firedPot(g, this.tex, c.x, c.y + 4, h + 8, c.size * 0.9, col, c.hue === 1, c.seed + 80);
      } else if (c.kind === 'lump') {
        lump(g, this.tex, c.x, c.y - c.size * 0.35, c.size * 0.7, c.size * 0.45, [200, 140, 104], c.seed, 0, { wet: 0.3, light: [0.5, -0.8] });
      } else if (c.kind === 'rag') {
        g.fillStyle = c.hue % 2 ? '#a89a86' : '#8a6a5a';
        g.beginPath();
        g.ellipse(c.x, c.y - 6, c.size * 0.9, 8, 0.1, 0, TAU);
        g.fill();
      } else if (c.kind === 'tool') {
        g.strokeStyle = '#8a6040';
        g.lineWidth = 5;
        g.beginPath();
        g.moveTo(c.x - c.size * 0.8, c.y - 3);
        g.lineTo(c.x + c.size * 0.8, c.y - 9);
        g.stroke();
      } else {
        g.fillStyle = '#5a7a4a';
        g.beginPath();
        g.ellipse(c.x, c.y - 8, 10, 5, -0.5, 0, TAU);
        g.fill();
      }
    };
    st.clutter.forEach(clutter);
    for (const [i, x] of st.things.entries()) {
      if (x.found) continue;
      g.save();
      g.translate(x.x, x.y - x.size * 0.6);
      g.rotate(x.rot * 0.4);
      drawThing(g, x.kind, x.size);
      g.restore();
      // a hint: a sparkle ring that shrinks onto it
      if (st.hint?.i === i && now - st.hint.at < 3) {
        const a = (now - st.hint.at) / 3;
        g.strokeStyle = `rgba(255,226,122,${1 - a})`;
        g.lineWidth = 3;
        g.beginPath();
        g.arc(x.x, x.y - x.size * 0.6, 70 - a * 40, 0, TAU);
        g.stroke();
      }
    }
    st.front.forEach(clutter);
    // found things lift out with a ring, for a moment
    for (const x of st.things) {
      if (!x.found) continue;
      g.strokeStyle = 'rgba(159,232,216,0.9)';
      g.lineWidth = 2.5;
      g.beginPath();
      g.arc(x.x, x.y - x.size * 0.6, x.size + 8, 0, TAU);
      g.stroke();
      g.save();
      g.translate(x.x, x.y - x.size * 0.6);
      g.globalAlpha = 0.5;
      drawThing(g, x.kind, x.size);
      g.restore();
    }
    // the list along the bottom, crossed off as you go
    plaque(g, 30, 450, W - 60, 34, 9, 0.75);
    const cw = (W - 60) / st.things.length;
    st.things.forEach((x, k) => {
      const tx = 30 + cw * (k + 0.5);
      g.save();
      g.translate(tx - 52, 467);
      drawThing(g, x.kind, 9);
      g.restore();
      g.textAlign = 'left';
      g.font = `bold 14px ${ROUND}`;
      g.fillStyle = x.found ? 'rgba(159,232,216,0.6)' : '#fff1d6';
      g.fillText(FIND_NAMES[x.kind], tx - 38, 472, cw - 50);
      if (x.found) {
        g.strokeStyle = '#9fe8d8';
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(tx - 40, 467);
        g.lineTo(tx - 38 + Math.min(cw - 50, g.measureText(FIND_NAMES[x.kind]).width) + 2, 467);
        g.stroke();
      }
    });
    // the clock, and how soon a hint is ready
    const left = Math.max(0, Math.ceil(st.end - (st.done ? st.endAt : now)));
    plaque(g, W - 230, 40, 196, 30, 8, 0.75);
    g.font = `bold 15px ${MONO}`;
    g.fillStyle = left <= 10 && (stop >> 2) % 2 ? '#ff7a5a' : '#fff1d6';
    g.fillText(`${left}s`, W - 220, 61);
    const ready = st.done ? 0 : Math.max(0, Math.ceil(st.hintAt + FIND_HINT_SECS - now));
    g.font = `bold 12px ${MONO}`;
    g.fillStyle = ready ? 'rgba(239,230,214,0.6)' : '#ffe27a';
    g.fillText(ready ? `hint in ${ready}s` : 'BALL: a hint', W - 160, 60);
    // a wrong tap: a little red cross where it landed
    for (const m of this.findMiss || []) {
      if (now - m.t > 0.6) continue;
      g.strokeStyle = '#ff7a5a';
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(m.x - 9, m.y - 9);
      g.lineTo(m.x + 9, m.y + 9);
      g.moveTo(m.x + 9, m.y - 9);
      g.lineTo(m.x - 9, m.y + 9);
      g.stroke();
      g.font = `bold 14px ${ROUND}`;
      g.fillStyle = '#ff7a5a';
      g.fillText('-3s', m.x + 12, m.y - 8);
    }
  }

  // Glaze memory: four buckets of glaze, lit in the potter's order, then yours
  drawGlazeGame(g, st, now) {
    // left to right as the buttons sit under your thumbs: coil, ball | spring, flat
    const order = ['coil', 'ball', 'spring', 'flat'];
    const NAMES = { coil: 'CELADON', ball: 'AMBER', spring: 'HONEY', flat: 'COBALT' };
    const lit = glazeLit(st, now);
    const fl = this.dipFlash && now - this.dipFlash.t < 0.3 ? this.dipFlash : null;
    order.forEach((f, k) => {
      const x = 180 + k * 200;
      const y = 380;
      const on = (lit && lit.form === f) || (fl && fl.form === f);
      const lift = on ? 14 : 0;
      // the bucket
      g.fillStyle = '#5a5048';
      g.beginPath();
      g.moveTo(x - 62, y - 70 - lift);
      g.lineTo(x + 62, y - 70 - lift);
      g.lineTo(x + 50, y + 30 - lift);
      g.lineTo(x - 50, y + 30 - lift);
      g.closePath();
      g.fill();
      g.strokeStyle = '#2a221e';
      g.lineWidth = 3;
      g.stroke();
      // the glaze in it, glowing when it's dipped
      g.fillStyle = FORM_TINT[f];
      g.globalAlpha = on ? 1 : 0.55;
      g.beginPath();
      g.ellipse(x, y - 70 - lift, 60, 14, 0, 0, TAU);
      g.fill();
      g.globalAlpha = 1;
      if (on) {
        const glow = g.createRadialGradient(x, y - 70, 10, x, y - 70, 120);
        glow.addColorStop(0, fl?.bad ? 'rgba(255,90,70,0.6)' : 'rgba(255,250,220,0.55)');
        glow.addColorStop(1, 'rgba(255,250,220,0)');
        g.fillStyle = glow;
        g.fillRect(x - 120, y - 190, 240, 240);
        // a drip falling off the dipped pot
        g.fillStyle = FORM_TINT[f];
        g.beginPath();
        g.ellipse(x, y - 130 - lift, 8, 12, 0, 0, TAU);
        g.fill();
      }
      g.textAlign = 'center';
      g.font = `bold 14px ${ROUND}`;
      g.fillStyle = '#efe6d6';
      g.fillText(NAMES[f], x, y + 58);
      g.textAlign = 'left';
      this.hits.push({ id: 'dip_' + f, x: x - 90, y: 180, w: 180, h: 300 });
    });
    // the recipe card: a dot for every dip, filled as you get them back
    const n = st.seq.length;
    const step = Math.min(30, 600 / n);
    for (let k = 0; k < n; k++) {
      const x = W / 2 - ((n - 1) * step) / 2 + k * step;
      g.beginPath();
      g.arc(x, 200, 9, 0, TAU);
      const shown = st.phase === 'input' ? k < st.got : lit ? k <= lit.k : false;
      g.fillStyle = shown ? (st.phase === 'input' ? FORM_TINT[st.seq[k]] : '#ffe27a') : 'rgba(255,240,220,0.18)';
      g.fill();
    }
    g.textAlign = 'center';
    g.font = `bold 13px ${MONO}`;
    g.fillStyle = 'rgba(240,180,74,0.9)';
    g.fillText(`GLAZE MEMORY  ·  RECIPE OF ${n}`, W / 2, 98);
    const flash = this.recipeT && now - this.recipeT < 0.7;
    const say = st.done ? '' : flash ? 'Just right!' : st.phase === 'show' ? 'Watch the potter dip...' : 'Your turn: dip them back';
    clayText(g, say, W / 2, 150, 28, flash ? '#9fe8d8' : st.phase === 'show' ? '#fff1d6' : '#ffe27a', 1, 'center');
    g.textAlign = 'left';
  }

  // the slate of other ways to play
  drawTakes(g, now, stop, ui) {
    this.dim(g, 0.45);
    const x = 170;
    const y = 52;
    const w = 620;
    const h = 436;
    this.slate(g, now, stop, x, y, w, h, -10);
    g.save();
    g.translate(x, y);
    clayText(g, ui.menu.title, 36, 50, 34, '#f0a860', 1, 'left');
    // a row less tall once the list is long, so it still fits on the slate
    const rowH = ui.menu.items.length > 7 ? 44 : 50;
    this.drawMenu(g, ui.menu.items, ui.sel, x, y, 30, 70, w - 60, rowH, now, stop, { size: 19 });
    g.restore();
    g.textAlign = 'left';
  }

  // the ghost race slate
  drawGhostMenu(g, now, stop, ui) {
    this.dim(g, 0.45);
    const x = 170;
    const y = 80;
    const w = 620;
    const h = 380;
    this.slate(g, now, stop, x, y, w, h, -10);
    g.save();
    g.translate(x, y);
    clayText(g, 'GHOST RACE', 36, 54, 34, '#d8e8ff', 1, 'left');
    g.font = `16px ${CHALK}`;
    g.fillStyle = '#efe6d6';
    g.fillText('Race a pale replay of a take on the same bench. Most points wins.', 36, 84);
    this.drawMenu(g, ui.menu.items, ui.sel, x, y, 30, 104, w - 60, 56, now, stop, { size: 19 });
    // a ghost drifting by the title
    const gx = w - 90 + (this.calm ? 0 : ((stop >> 2) % 2) * 3);
    g.globalAlpha = 0.45;
    lumpPath(g, gx, 42, 26, 24, 23, this.calm ? 0 : stop >> 1, 0.05);
    g.fillStyle = '#d8e8ff';
    g.fill();
    g.globalAlpha = 1;
    g.fillStyle = 'rgba(40,50,80,0.75)';
    for (const k of [-1, 1]) {
      g.beginPath();
      g.ellipse(gx + 8 + k * 6, 38, 3, 5, 0, 0, TAU);
      g.fill();
    }
    g.restore();
  }

  // The opening film. First a countdown leader, like the start of an old reel:
  // a sweep hand going round once a second over a big number, scratches and
  // dust. Then the game plays itself, with a title card under each scene.
  drawLeader(g, now, stop, ui) {
    const L = ui.leader;
    if (!L) return;
    const lt = now - L.at;
    const top = STRIP;
    const h = H - STRIP * 2;
    if (lt < 3) {
      const num = 3 - Math.floor(lt);
      // the sweep steps round at 12 frames a second
      const sweep = (Math.floor((lt % 1) * 12) / 12) * TAU;
      const cx = W / 2;
      const cy = top + h / 2;
      g.save();
      g.beginPath();
      g.rect(0, top, W, h);
      g.clip();
      g.fillStyle = '#8f877a';
      g.fillRect(0, top, W, h);
      g.beginPath();
      g.moveTo(cx, cy);
      g.arc(cx, cy, 400, -Math.PI / 2, -Math.PI / 2 + sweep);
      g.closePath();
      g.fillStyle = '#5f584e';
      g.fill();
      g.strokeStyle = '#efe6d6';
      g.lineWidth = 3;
      for (const r of [150, 175]) {
        g.beginPath();
        g.arc(cx, cy, r, 0, TAU);
        g.stroke();
      }
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(0, cy);
      g.lineTo(W, cy);
      g.moveTo(cx, top);
      g.lineTo(cx, top + h);
      g.stroke();
      g.fillStyle = '#efe6d6';
      g.textAlign = 'center';
      g.font = `bold 190px ${ROUND}`;
      g.fillText(String(num), cx, cy + 68);
      g.textAlign = 'left';
      this.drawScratches(g, stop, 1);
      // the vignette of an old projector
      const gr = g.createRadialGradient(cx, cy, h * 0.3, cx, cy, W * 0.62);
      gr.addColorStop(0, 'rgba(0,0,0,0)');
      gr.addColorStop(1, 'rgba(20,10,10,0.7)');
      g.fillStyle = gr;
      g.fillRect(0, top, W, h);
      g.restore();
    } else {
      this.drawScratches(g, stop, 0.55);
      // a title card under each scene, like a silent film
      if (L.caption) {
        g.font = `bold 22px ${ROUND}`;
        const tw = g.measureText(L.caption).width + 56;
        const x = (W - tw) / 2;
        const y = H - STRIP - 74;
        g.fillStyle = 'rgba(18,12,14,0.86)';
        roundRect(g, x, y, tw, 50, 6);
        g.strokeStyle = 'rgba(239,230,214,0.7)';
        g.lineWidth = 1.5;
        g.strokeRect(x + 5, y + 5, tw - 10, 40);
        g.fillStyle = '#f3e7d3';
        g.textAlign = 'center';
        g.fillText(L.caption, W / 2, y + 33);
        g.textAlign = 'left';
      }
    }
    // the way out, always in the corner
    g.font = `bold 13px ${ROUND}`;
    g.textAlign = 'right';
    g.fillStyle = (stop >> 3) % 2 ? 'rgba(255,255,255,0.9)' : 'rgba(255,255,255,0.5)';
    g.fillText(L.attract ? (ui.touch ? 'tap to play' : 'any key to play') : ui.touch ? 'tap to skip' : 'any key to skip', W - 24, top + 22);
    g.textAlign = 'left';
  }

  // The bonus scene, after the credits: M.'s window at night. Slip, fired and
  // glazed, sits on the sill. The studio cat strolls in, noses a fresh lump of
  // clay into view, and the lump opens its eyes. Everything moves on twos.
  drawBonus(g, now, stop, ui) {
    const t = Math.floor((now - ui.bonusAt) * 12) / 12;
    const top = STRIP;
    const sillY = 400;
    // the room: dark, a lamp glow, a window with the moon in it
    g.fillStyle = '#17121a';
    g.fillRect(0, top, W, H - top * 2);
    let gr = g.createRadialGradient(170, 200, 20, 170, 200, 420);
    gr.addColorStop(0, 'rgba(255,196,120,0.32)');
    gr.addColorStop(1, 'rgba(255,196,120,0)');
    g.fillStyle = gr;
    g.fillRect(0, top, W, H - top * 2);
    const wx = 380;
    const wy = 70;
    g.fillStyle = '#0f1530';
    g.fillRect(wx, wy, 380, 300);
    const r = makeRng(77);
    for (let i = 0; i < 40; i++) {
      g.fillStyle = `rgba(255,248,220,${(hash(i, stop >> 3) > 0.85 ? 0.3 : 0.85).toFixed(2)})`;
      g.fillRect(wx + r() * 380, wy + r() * 300, 1.6, 1.6);
    }
    g.fillStyle = '#e9e4cf';
    g.beginPath();
    g.arc(wx + 290, wy + 80, 30, 0, TAU);
    g.fill();
    g.fillStyle = '#0f1530';
    g.beginPath();
    g.arc(wx + 302, wy + 72, 26, 0, TAU);
    g.fill();
    g.fillStyle = '#4a3428';
    g.fillRect(wx - 14, wy - 14, 408, 14);
    g.fillRect(wx - 14, wy, 14, 300);
    g.fillRect(wx + 380, wy, 14, 300);
    g.fillRect(wx + 185, wy, 10, 300);
    g.fillRect(wx, wy + 145, 380, 10);
    // the sill
    g.fillStyle = '#6b4630';
    g.fillRect(60, sillY, W - 120, 22);
    g.fillStyle = 'rgba(255,220,170,0.25)';
    g.fillRect(60, sillY, W - 120, 3);
    // Slip, fired and glazed, sitting by the window
    const sx = 330;
    const R = 34;
    lumpPath(g, sx, sillY - R * 0.95, R * 1.05, R * 0.95, 17, 0, 0.045);
    clayFill(g, this.tex, sx, sillY - R * 0.95, R * 1.05, R * 0.95, mix(this.clayColor({ heat: 90 }), '#2f8f88', 0.75), { wet: 1, gloss: 1, light: [0.6, -0.7], texAlpha: 0.08 });
    this.gaze = t > 5 ? [0.8, 0.2] : t > 3 ? [0.9, -0.2] : [0.3, 0];
    this.mood = t > 7.5 && t < 8.6 ? 'grin' : 'idle';
    this.drawFace(g, { heat: 0 }, sx + R * 0.4, sillY - R * 1.1, R, 'ball', t > 7.5 && t < 8.3 ? 0 : stop);
    if (t > 7.5 && t < 8.3) {
      // a wink: one eye shut
      g.strokeStyle = '#2a1714';
      g.lineWidth = 2.5;
      g.beginPath();
      g.moveTo(sx + R * 0.4 - 12, sillY - R * 1.12);
      g.lineTo(sx + R * 0.4 - 3, sillY - R * 1.12);
      g.stroke();
    }
    // the cat strolls in along the sill, stepped on twos
    const catX = t < 1.5 ? W + 80 : t < 3 ? W + 80 - ((t - 1.5) / 1.5) * 380 : W - 300;
    const walk = t > 1.5 && t < 3 ? (stop >> 1) % 2 : 0;
    this.drawSillCat(g, catX, sillY, walk, t > 3 && t < 4.5, t > 8.6 && t < 9.4);
    // a fresh lump of clay, nosed into view
    if (t > 4.5) {
      const lx = t < 6 ? catX - 40 - ((t - 4.5) / 1.5) * 150 : catX - 190;
      const hop = t > 8.6 && t < 9.4 ? [0, 24, 40, 24, 0][Math.min(4, Math.floor((t - 8.6) * 6))] : 0;
      const roll = t < 6 ? Math.floor(t * 12) : 0;
      const lr = 24;
      lumpPath(g, lx, sillY - lr * 0.9 - hop, lr * 1.05, lr * 0.9, 31, roll, 0.06);
      clayFill(g, this.tex, lx, sillY - lr * 0.9 - hop, lr * 1.05, lr * 0.9, this.clayColor({ heat: 4 }), { wet: 0.8, light: [0.6, -0.7], texAlpha: 0.2 });
      if (t > 6.5) {
        this.mood = t > 6.5 && t < 6.75 ? 'ouch' : t > 8.6 ? 'whee' : 'idle';
        this.gaze = t < 7.5 ? [-0.8, -0.3] : [-0.9, 0];
        this.drawFace(g, { heat: 0 }, lx - lr * 0.3, sillY - lr * 1.0 - hop, lr * 1.1, 'ball', stop);
      }
    }
    this.mood = 'idle';
    // the last card
    if (t > 10) {
      g.fillStyle = `rgba(10,6,8,${Math.min(0.75, (t - 10) * 0.6).toFixed(2)})`;
      g.fillRect(0, top, W, H - top * 2);
      g.textAlign = 'center';
      g.font = `20px ${CHALK}`;
      g.fillStyle = '#efe6d6';
      g.fillText(ui.keepsAll ? '...and the studio had a new lump. Somebody kept the light on.' : '...and the studio had a new lump.', W / 2, 230);
      clayText(g, 'THE END?', W / 2, 300, 46, '#f0a860', 1, 'center');
      g.textAlign = 'left';
    }
    this.drawScratches(g, stop, 0.4);
    g.font = `bold 13px ${ROUND}`;
    g.textAlign = 'right';
    g.fillStyle = 'rgba(255,255,255,0.6)';
    g.fillText(ui.touch ? 'tap to skip' : 'any key to skip', W - 24, top + 22);
    g.textAlign = 'left';
  }

  // the studio cat, drawn plain: body, head, ears and a tail that flicks
  drawSillCat(g, x, y, walk, sniff, startled) {
    g.save();
    g.fillStyle = '#2b2326';
    // tail
    g.strokeStyle = '#2b2326';
    g.lineWidth = 7;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(x + 52, y - 26);
    g.quadraticCurveTo(x + 90, y - 40 - (startled ? 30 : 0), x + 82, y - 78 - (startled ? 20 : 0));
    g.stroke();
    // body and legs
    g.beginPath();
    g.ellipse(x + 20, y - 30, 46, 22, 0, 0, TAU);
    g.fill();
    for (const [lx, k] of [[-14, 0], [2, 1], [36, 0], [52, 1]]) g.fillRect(x + lx, y - 16 - (walk === k ? 4 : 0), 8, 16 + (walk === k ? 4 : 0));
    // head, lowered when it sniffs
    const hx = x - 28;
    const hy = y - (sniff ? 30 : 54) - (startled ? 8 : 0);
    g.beginPath();
    g.arc(hx, hy, 18, 0, TAU);
    g.fill();
    for (const s of [-1, 1]) {
      g.beginPath();
      g.moveTo(hx + s * 6, hy - 12);
      g.lineTo(hx + s * 16, hy - (startled ? 34 : 28));
      g.lineTo(hx + s * 17, hy - 6);
      g.closePath();
      g.fill();
    }
    g.fillStyle = '#e8c35a';
    for (const s of [-1, 1]) {
      g.beginPath();
      g.ellipse(hx - 6 + s * 6, hy - 2, 3, startled ? 4.5 : 3.5, 0, 0, TAU);
      g.fill();
    }
    g.restore();
  }

  // scratches, a hair and dust on the film, different every stop frame
  drawScratches(g, stop, amount) {
    if (this.calm) return;
    const r = makeRng(stop * 977 + 13);
    g.save();
    g.lineWidth = 1;
    for (let k = 0; k < 3; k++) {
      if (r() > 0.55 * amount) continue;
      const x = r() * W;
      g.strokeStyle = r() > 0.5 ? 'rgba(255,250,235,0.35)' : 'rgba(20,10,10,0.4)';
      g.beginPath();
      g.moveTo(x, STRIP);
      g.lineTo(x + (r() - 0.5) * 6, H - STRIP);
      g.stroke();
    }
    for (let k = 0; k < 14 * amount; k++) {
      g.fillStyle = r() > 0.4 ? 'rgba(20,10,10,0.55)' : 'rgba(255,250,235,0.5)';
      g.beginPath();
      g.arc(r() * W, STRIP + r() * (H - STRIP * 2), 0.8 + r() * 2.2, 0, TAU);
      g.fill();
    }
    g.restore();
  }

  // a letter from the potter, on a sheet of paper pinned to the slate
  drawLetter(g, now, stop, ui) {
    const lt = ui.letter;
    if (!lt) return;
    this.dim(g, 0.5);
    if (lt.from === 'ivo') this.drawIvoNote(g, lt, now, stop);
    else this.drawPaper(g, lt, 150, 70, 660, 400, now, stop);
    const t = now - lt.at;
    g.textAlign = 'center';
    g.font = `bold 14px ${ROUND}`;
    g.fillStyle = t > 0.6 && (stop >> 3) % 2 ? '#ffffff' : 'rgba(255,255,255,0.55)';
    g.fillText(ui.touch ? 'tap to carry on' : 'any key to carry on', W / 2, 500);
    g.textAlign = 'left';
  }

  // Ivo's note before a finale: chalked on a clapper slate, the way he marks a scene
  drawIvoNote(g, lt, now, stop) {
    const x = 130;
    const y = 90;
    const w = 700;
    const h = 330;
    this.slate(g, now, stop, x, y, w, h, lt.at);
    g.save();
    g.translate(x, y);
    g.font = `bold 12px ${MONO}`;
    g.fillStyle = 'rgba(240,180,74,0.85)';
    g.fillText('KILNFRAME  ·  A FILM BY IVO', 36, 44);
    clayText(g, lt.title || 'SCENE', 36, 86, 30, '#f0a860', 1, 'left');
    g.font = `18px ${CHALK}`;
    g.fillStyle = '#efe6d6';
    lt.lines.forEach((l, k) => g.fillText(l, 38, 128 + k * 32, w - 76));
    g.font = `italic 18px ${CHALK}`;
    g.textAlign = 'right';
    g.fillStyle = '#ffe9b0';
    g.fillText('Ivo, behind the camera', w - 40, h - 26);
    g.textAlign = 'left';
    g.restore();
  }

  drawPaper(g, lt, x, y, w, h, now, stop) {
    g.save();
    g.translate(x + w / 2, y + h / 2);
    g.rotate(this.calm ? 0 : -0.012 + ((stop >> 3) % 2) * 0.002);
    g.translate(-w / 2, -h / 2);
    g.fillStyle = 'rgba(0,0,0,0.35)';
    g.fillRect(8, 10, w, h);
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, '#f6ecd8');
    gr.addColorStop(1, '#e6d6b8');
    g.fillStyle = gr;
    g.fillRect(0, 0, w, h);
    // a clay thumbprint in the corner, and a pin
    g.fillStyle = 'rgba(160,80,50,0.18)';
    g.beginPath();
    g.ellipse(w - 70, h - 60, 26, 32, 0.4, 0, TAU);
    g.fill();
    g.strokeStyle = 'rgba(140,70,40,0.25)';
    g.lineWidth = 1.2;
    for (let k = 1; k <= 4; k++) {
      g.beginPath();
      g.ellipse(w - 70, h - 60, 6 * k, 7.5 * k, 0.4, 0.4, TAU - 0.5);
      g.stroke();
    }
    g.fillStyle = '#c4643e';
    g.beginPath();
    g.arc(w / 2, 14, 7, 0, TAU);
    g.fill();
    // ruled lines and the potter's hand
    g.strokeStyle = 'rgba(80,110,160,0.18)';
    g.lineWidth = 1;
    for (let ly = 70; ly < h - 20; ly += 30) {
      g.beginPath();
      g.moveTo(30, ly + 8);
      g.lineTo(w - 30, ly + 8);
      g.stroke();
    }
    g.fillStyle = '#3a2a22';
    g.font = `19px ${CHALK}`;
    lt.lines.forEach((line, k) => g.fillText(line, 44, 74 + k * 30, w - 88));
    g.font = `italic 22px ${CHALK}`;
    g.textAlign = 'right';
    g.fillText('M.', w - 60, h - 30);
    g.textAlign = 'left';
    g.restore();
  }

  drawOver(g, s, now, stop, ui) {
    const t = now - (this.overT ?? now);
    if (t < 0.7) return;
    if (s.mode === 'puzzle') return this.drawPuzzleOver(g, s, now, stop, ui, t);
    this.dim(g, 0.45);
    const x = 150;
    const y = 62;
    const w = 660;
    const h = 444;
    this.slate(g, now, stop, x, y, w, h, (this.overT ?? now) + 0.7);
    g.save();
    g.translate(x, y);
    g.textAlign = 'center';
    clayText(g, ui.menu.title, w / 2, 50, s.won ? 40 : 46, s.won ? '#9fe8d8' : '#ff7a5a', 1, 'center');
    g.font = `17px ${CHALK}`;
    g.fillStyle = '#efe6d6';
    const why =
      s.cause === 'rehearsed'
        ? 'Every move learned. The bench is all yours now.'
        : s.cause === 'cleared'
          ? 'You cleared a bench you built yourself.'
          : s.cause === 'wrapped'
        ? 'All fifteen reels are in the can. The gallery applauds.'
        : s.cause === 'fired'
          ? 'Slip was fired solid in the kiln.'
          : 'Slip crumbled. Not enough clay left.';
    g.fillText(why, w / 2, 76);
    clayText(g, String(s.score).padStart(6, '0'), w / 2, 116, 38, '#fff1d6', 1, 'center');
    g.font = `bold 13px ${MONO}`;
    g.fillStyle = ui.newBest ? '#9fe8d8' : '#f0b44a';
    const best = s.mode === 'endless' ? ui.save.bestEndless : ui.best;
    g.fillText(ui.newBest ? '*  NEW BEST TAKE  *' : `BEST ${String(best).padStart(6, '0')}`, w / 2, 138);
    g.font = `14px ${CHALK}`;
    g.fillStyle = 'rgba(239,230,214,0.9)';
    g.fillText(`reel ${Math.min(reelOf(s.step), s.won ? CAMPAIGN_REELS : 99)}  ·  ${s.step - s.start} frames  ·  jobs ${s.jobs}  ·  beetles squished ${s.squished}  ·  best streak x${s.bestCombo}`, w / 2, 160);
    g.fillText(`pugmills outrun ${s.escapes}  ·  cues hit ${s.cues}  ·  flourishes ${s.flourishes}  ·  perfect pots ${s.perfects}  ·  tools ${Object.keys(s.perks).length}`, w / 2, 178);
    // reel grades, stamped one per stop frame
    if (s.grades.length) {
      const n = s.grades.length;
      const shown = Math.min(n, Math.floor((t - 0.8) * 10));
      const gx = w / 2 - ((n - 1) * 34) / 2;
      for (let k = 0; k < shown; k++) this.gradeChip(g, s.grades[k], gx + k * 34, 200, 12, true);
    }
    // the pots fired this take, stood up on a plank one stop frame at a time
    const py = 286;
    g.fillStyle = '#8b5e3f';
    g.fillRect(70, py, w - 140, 8);
    g.fillStyle = 'rgba(255,230,200,0.3)';
    g.fillRect(70, py, w - 140, 2);
    if (!s.pots.length) {
      g.font = `14px ${CHALK}`;
      g.fillStyle = 'rgba(239,230,214,0.6)';
      g.fillText('no pots fired: go flat on a ware board while you are hot', w / 2, py - 12);
    } else {
      const shown = Math.min(s.pots.length, Math.floor((t - 0.9) * 8));
      const n = Math.min(s.pots.length, 14);
      const step = Math.min(30, (w - 180) / n);
      for (let k = 0; k < Math.min(shown, n); k++) {
        const p = s.pots[k];
        const px = w / 2 - ((n - 1) * step) / 2 + k * step;
        const col = p.glazed ? '#2f8f88' : p.tier === 2 ? '#e8cfb0' : '#c98d66';
        firedPot(g, this.tex, px, py, p.tier === 2 ? 36 : 28, 20, col, p.glazed, k + 21);
      }
    }
    // wages, counted up like a till
    const counted = Math.min(ui.earned, Math.floor(Math.max(0, t - 1) * 40));
    g.font = `bold 15px ${MONO}`;
    g.fillStyle = '#ffe27a';
    if (s.mode !== 'rehearsal' && s.mode !== 'custom') g.fillText(`+${counted} KILN COINS   ·   ${ui.coins} IN THE JAR`, w / 2, py + 26);
    g.textAlign = 'left';
    if (t > 1.3) {
      // up to three rows fit under the pots, so a longer menu goes in two columns
      const items = ui.menu.items;
      if (items.length <= 3) this.drawMenu(g, items, ui.sel, x, y, 150, py + 34, w - 300, 38, now, stop, { subs: false, size: 18 });
      else {
        const half = Math.ceil(items.length / 2);
        const cw = (w - 100) / 2;
        this.drawMenu(g, items.slice(0, half), ui.sel, x, y, 40, py + 34, cw, 38, now, stop, { subs: false, size: 17 });
        this.drawMenu(g, items.slice(half), ui.sel - half, x, y, 60 + cw, py + 34, cw, 38, now, stop, { subs: false, size: 17 });
      }
    }
    g.restore();
    g.textAlign = 'left';
  }

  gradeChip(g, gr, x, y, r, label = false) {
    const col = { S: '#ffe27a', A: '#9fe8d8', B: '#efe6d6', C: '#9a8f86' }[gr.grade];
    g.save();
    g.translate(x, y);
    g.rotate(-0.12);
    g.strokeStyle = col;
    g.lineWidth = 2.5;
    g.beginPath();
    g.arc(0, 0, r, 0, TAU);
    g.stroke();
    g.textAlign = 'center';
    g.font = `900 ${Math.round(r * 1.2)}px ${ROUND}`;
    g.fillStyle = col;
    g.fillText(gr.grade, 0, r * 0.42);
    g.restore();
    if (!label) return;
    g.font = `bold 9px ${MONO}`;
    g.textAlign = 'center';
    g.fillStyle = 'rgba(239,230,214,0.6)';
    g.fillText(`R${gr.reel}`, x, y + r + 12);
  }

  // Pick a studio tool: cards side by side, under the grade for the reel just shot.
  drawDraft(g, s, now, stop, ui) {
    const fade = clamp((now - (ui.draftAt - 0.5)) / 0.4, 0, 1);
    if (fade <= 0) return;
    g.save();
    g.globalAlpha = fade;
    this.dim(g, 0.62);
    const m = ui.menu;
    const cards = m.items.filter((i) => i.perk);
    const fresh = s.step === s.start;
    g.textAlign = 'center';
    const gr = this.reelGrade;
    if (!fresh && gr) {
      clayText(g, `REEL ${gr.reel} WRAPPED`, W / 2 - 40, 82, 32, '#fff1d6', 1, 'center');
      this.gradeChip(g, gr, W / 2 + 150, 70, 22);
      g.font = `bold 12px ${MONO}`;
      g.fillStyle = '#ffe27a';
      g.textAlign = 'center';
      if (gr.pts) g.fillText(`GRADE BONUS +${gr.pts}`, W / 2 + 150, 112);
    } else {
      clayText(g, 'PACK YOUR TOOLBOX', W / 2, 82, 32, '#fff1d6', 1, 'center');
    }
    g.textAlign = 'center';
    g.font = `16px ${CHALK}`;
    g.fillStyle = '#efe6d6';
    const more = s.draftsOwed > 1 ? `  ·  ${s.draftsOwed} picks to go` : '';
    g.fillText(`Pick a studio tool. It lasts the rest of the take.${more}`, W / 2, 132);
    const n = cards.length;
    const cw = n > 3 ? 190 : 210;
    const gap = 18;
    const total = n * cw + (n - 1) * gap;
    const x0 = (W - total) / 2;
    const cy = 152;
    const ch = 256;
    cards.forEach((it, k) => {
      const on = m.items.indexOf(it) === ui.sel;
      const cx = x0 + k * (cw + gap);
      const lift = on ? -8 : 0;
      g.save();
      g.translate(cx, cy + lift);
      g.rotate((k - (n - 1) / 2) * 0.012);
      g.fillStyle = 'rgba(0,0,0,0.35)';
      roundRect(g, 6, 8, cw, ch, 12);
      g.beginPath();
      roundRectPath(g, 0, 0, cw, ch, 12);
      clayFill(g, this.tex, cw / 2, ch / 2, cw / 2, ch / 2, on ? '#e9dcc4' : '#d6c6aa', { wet: 0, texAlpha: 0.18, seed: k + 61, light: [0.5, -0.8] });
      if (on) {
        g.strokeStyle = '#f0b44a';
        g.lineWidth = 4;
        g.beginPath();
        roundRectPath(g, 0, 0, cw, ch, 12);
        g.stroke();
      }
      // the tool itself, on a little plinth
      g.fillStyle = 'rgba(60,40,30,0.18)';
      g.beginPath();
      g.ellipse(cw / 2, 92, 44, 9, 0, 0, TAU);
      g.fill();
      const bob = on ? ((stop >> 2) % 2) * 3 : 0;
      this.drawPerkIcon(g, it.perk, cw / 2, 60 - bob, 30);
      g.textAlign = 'center';
      g.font = `900 18px ${ROUND}`;
      g.fillStyle = '#3a2418';
      g.fillText(it.label, cw / 2, 128);
      g.font = `15px ${CHALK}`;
      g.fillStyle = '#4a3428';
      wrap(g, it.sub, cw - 28).forEach((line, li) => g.fillText(line, cw / 2, 154 + li * 19));
      // its family, and what taking it would add up to
      const fam = familyOf(it.perk);
      if (fam) {
        const have = setCount(s, fam);
        const F = FAMILIES[fam];
        g.fillStyle = FAMILY_COL[fam];
        g.fillRect(14, ch - 52, cw - 28, 2);
        g.fillStyle = FAMILY_INK[fam];
        g.font = `bold 11px ${MONO}`;
        g.fillText(`${F.name.toUpperCase()}  ·  ${have + 1} OF 4`, cw / 2, ch - 36);
        const n2 = have + 1;
        const next = n2 === 2 ? `set of two: ${F.two}` : n2 === 3 ? `set of three: ${F.three}` : n2 > 3 ? 'the whole family' : `two make a set: ${F.two}`;
        g.font = `${n2 === 2 || n2 === 3 ? 'bold ' : ''}12px ${ROUND}`;
        g.fillStyle = n2 === 2 || n2 === 3 ? FAMILY_INK[fam] : '#5a4436';
        wrap(g, next, cw - 24)
          .slice(0, 2)
          .forEach((line, li) => g.fillText(line, cw / 2, ch - 21 + li * 13));
      }
      g.restore();
      this.hits.push({ id: it.id, x: cx, y: cy, w: cw, h: ch });
    });
    const re = m.items.find((i) => i.id === 'reroll');
    const dr = m.items.find((i) => i.id === 'dare');
    g.textAlign = 'left';
    const rows = [re, dr].filter(Boolean);
    const rw = rows.length > 1 ? 440 : 600;
    rows.forEach((it, k) => {
      const on = m.items.indexOf(it) === ui.sel;
      const rx = rows.length > 1 ? W / 2 - rw - 10 + k * (rw + 20) : W / 2 - rw / 2;
      this.drawMenu(g, [it], on ? 0 : -1, 0, 0, rx, cy + ch + 12, rw, 46, now, stop);
    });
    // how the last reel's dare went
    const dres = this.dareResult;
    if (!fresh && dres && now - dres.t0 < 6) {
      g.textAlign = 'center';
      g.font = `bold 12px ${MONO}`;
      g.fillStyle = dres.won ? '#ffe27a' : '#ff9a7a';
      g.fillText(dres.won ? `DARE KEPT: ${dareInfo(dres.id).name.toUpperCase()}  +${dres.pts}` : `DARE LOST: ${dareInfo(dres.id).name.toUpperCase()}`, W / 2 - 40, 112);
    }
    g.textAlign = 'center';
    g.font = `bold 14px ${ROUND}`;
    g.fillStyle = (stop >> 3) % 2 ? '#ffffff' : 'rgba(255,255,255,0.6)';
    g.fillText(ui.touch ? 'tap a tool to take it' : '← → choose   ● or Enter take', W / 2, H - 40);
    g.restore();
    g.textAlign = 'left';
  }

  drawShop(g, now, stop, ui) {
    this.dim(g, 0.45);
    const x = 120;
    const y = 64;
    const w = 720;
    const h = 440;
    this.slate(g, now, stop, x, y, w, h, -10);
    g.save();
    g.translate(x, y);
    clayText(g, 'TOOL RACK', 40, 50, 36, '#f0a860', 1, 'left');
    g.font = `15px ${CHALK}`;
    g.fillStyle = '#efe6d6';
    g.fillText('upgrades that last for every take', 44, 72);
    // the coin jar
    g.textAlign = 'right';
    clayText(g, `${ui.coins}`, w - 70, 52, 32, '#ffe27a', 1, 'right');
    g.textAlign = 'left';
    g.beginPath();
    g.arc(w - 44, 41, 14, 0, TAU);
    clayFill(g, this.tex, w - 44, 41, 14, 14, '#e0a93a', { wet: 0.3, gloss: 0.6, light: [0.5, -0.8] });
    g.font = `bold 11px ${MONO}`;
    g.fillStyle = '#f0b44a';
    g.textAlign = 'right';
    g.fillText('KILN COINS', w - 30, 72);
    g.textAlign = 'left';
    // every row has to fit on the slate, however many upgrades there are
    const rowH = Math.min(47, Math.floor((h - 84 - 10) / ui.menu.items.length));
    this.drawMenu(g, ui.menu.items, ui.sel, x, y, 30, 84, w - 60, rowH, now, stop, { size: rowH < 42 ? 16 : 18 });
    g.textAlign = 'center';
    g.font = `bold 13px ${ROUND}`;
    g.fillStyle = 'rgba(255,255,255,0.7)';
    g.fillText(ui.touch ? 'tap an upgrade to buy it' : '↑ ↓ choose   → buy   Esc done', w / 2, h - 12);
    g.restore();
    g.textAlign = 'left';
  }

  drawHelp(g, now, stop, ui) {
    this.dim(g, 0.45);
    const x = 100;
    const y = 66;
    const w = 760;
    const h = 430;
    this.slate(g, now, stop, x, y, w, h, -10);
    const page = ui.help[ui.page];
    g.save();
    g.translate(x, y);
    clayText(g, page.title, 40, 54, 30, '#f0a860', 1, 'left');
    g.font = `16px ${CHALK}`;
    g.fillStyle = '#efe6d6';
    page.lines.forEach((l, i) => g.fillText(l, 44, 100 + i * 30));
    for (let k = 0; k < ui.help.length; k++) {
      g.fillStyle = k === ui.page ? '#f0b44a' : 'rgba(239,230,214,0.3)';
      g.beginPath();
      g.arc(w / 2 - (ui.help.length - 1) * 10 + k * 20, h - 46, k === ui.page ? 6 : 4, 0, TAU);
      g.fill();
    }
    g.textAlign = 'center';
    g.font = `bold 14px ${ROUND}`;
    g.fillStyle = (stop >> 3) % 2 ? '#ffffff' : 'rgba(255,255,255,0.6)';
    const lastPage = ui.page === ui.help.length - 1;
    g.fillText(
      ui.touch ? (lastPage ? 'tap to close' : 'tap for the next page') : lastPage ? '↓ or → to close' : '↓ next   ↑ back   → close',
      w / 2,
      h - 18,
    );
    g.restore();
    g.textAlign = 'left';
  }

  drawToasts(g, now, toasts) {
    // while a banner is up, the notes sit under it instead of on top of it
    let top = this.banner ? 262 : this.run?.mode === 'rehearsal' ? 292 : 140;
    this.toastRects = [];
    toasts.forEach((t) => {
      const age = now - t.t0;
      const a = clamp(Math.min(age * 6, (3.2 - age) * 3), 0, 1);
      if (a <= 0) return;
      // at most as wide as the room between the job card and the heat cones;
      // a long second line wraps onto a third
      const MAXW = W - 2 * 228;
      g.save();
      g.font = `14px ${CHALK}`;
      const lines = wrapText(g, t.sub, MAXW - 32);
      const subW = Math.max(0, ...lines.map((l) => g.measureText(l).width));
      g.font = `900 17px ${ROUND}`;
      const bw = Math.min(MAXW, Math.max(320, subW + 40, g.measureText(t.text).width + 40));
      const bh = 30 + lines.length * 18;
      const y = top + (age < 0.25 ? (0.25 - age) * -80 : 0);
      top += bh + 8;
      g.globalAlpha = a;
      g.fillStyle = 'rgba(30,44,42,0.94)';
      roundRect(g, W / 2 - bw / 2, y, bw, bh, 10);
      g.strokeStyle = 'rgba(159,232,216,0.8)';
      g.lineWidth = 2;
      g.beginPath();
      roundRectPath(g, W / 2 - bw / 2, y, bw, bh, 10);
      g.stroke();
      g.textAlign = 'center';
      g.fillStyle = '#9fe8d8';
      g.fillText(t.text, W / 2, y + 21);
      g.font = `14px ${CHALK}`;
      g.fillStyle = '#efe6d6';
      lines.forEach((l, j) => g.fillText(l, W / 2, y + 40 + j * 18));
      g.restore();
      this.toastRects.push([W / 2 - bw / 2, y, bw, bh]);
    });
    g.textAlign = 'left';
  }

  // an iris opening on the new slate, in stepped frames
  drawWipe(g, now) {
    const t = now - this.wipeT;
    if (t < 0 || t > 0.42) return;
    const k = (this.smooth ? t : Math.floor(t * 24) / 24) / 0.42;
    const r = k * k * 620;
    g.save();
    g.fillStyle = '#0d080b';
    g.beginPath();
    g.rect(0, 0, W, H);
    g.arc(W / 2, H / 2, Math.max(1, r), 0, TAU, true);
    g.fill('evenodd');
    g.restore();
  }

}

// ------------------------------------------------------------------ utils

function colorArr(c) {
  if (Array.isArray(c)) return c;
  if (c[0] === '#') return hex(c);
  return c.match(/[\d.]+/g).slice(0, 3).map(Number);
}

// a five-pointed star
// a keepsake: a little parcel in brown paper and string (a ? until it's found)
function drawKeepsake(g, x, y, r, found) {
  g.save();
  g.translate(x, y);
  g.rotate(-0.12);
  g.fillStyle = found ? '#c9a87a' : 'rgba(239,230,214,0.18)';
  g.fillRect(-r, -r * 0.75, r * 2, r * 1.5);
  if (found) {
    g.fillStyle = 'rgba(90,60,30,0.25)';
    g.fillRect(-r, r * 0.45, r * 2, r * 0.3);
    g.strokeStyle = '#8a3a2a';
    g.lineWidth = Math.max(1.5, r * 0.14);
    g.beginPath();
    g.moveTo(0, -r * 0.75);
    g.lineTo(0, r * 0.75);
    g.moveTo(-r, 0);
    g.lineTo(r, 0);
    g.stroke();
    g.beginPath();
    g.ellipse(-r * 0.22, -r * 0.82, r * 0.24, r * 0.14, -0.5, 0, TAU);
    g.ellipse(r * 0.22, -r * 0.82, r * 0.24, r * 0.14, 0.5, 0, TAU);
    g.stroke();
  } else {
    g.fillStyle = 'rgba(239,230,214,0.5)';
    g.font = `bold ${Math.round(r * 1.2)}px ${ROUND}`;
    g.textAlign = 'center';
    g.fillText('?', 0, r * 0.42);
  }
  g.restore();
}

// ------------------------------------------------------------------ hidden things

// Small things to find, drawn round (0, 0) about `r` across, in muted studio colours.
function drawThing(g, kind, r) {
  g.lineCap = 'round';
  g.lineJoin = 'round';
  const line = (w, col) => {
    g.lineWidth = w;
    g.strokeStyle = col;
  };
  switch (kind) {
    case 'key':
      line(r * 0.25, '#b8964a');
      g.beginPath();
      g.arc(-r * 0.5, 0, r * 0.35, 0, TAU);
      g.moveTo(-r * 0.15, 0);
      g.lineTo(r * 0.9, 0);
      g.moveTo(r * 0.6, 0);
      g.lineTo(r * 0.6, r * 0.3);
      g.moveTo(r * 0.85, 0);
      g.lineTo(r * 0.85, r * 0.3);
      g.stroke();
      break;
    case 'teacup':
      g.fillStyle = '#c8b8a0';
      g.beginPath();
      g.moveTo(-r * 0.7, -r * 0.4);
      g.lineTo(r * 0.6, -r * 0.4);
      g.quadraticCurveTo(r * 0.55, r * 0.5, 0, r * 0.5);
      g.quadraticCurveTo(-r * 0.65, r * 0.5, -r * 0.7, -r * 0.4);
      g.fill();
      line(r * 0.15, '#c8b8a0');
      g.beginPath();
      g.arc(r * 0.7, 0, r * 0.25, -1.2, 1.4);
      g.stroke();
      break;
    case 'snail':
      g.fillStyle = '#9a8a6a';
      g.beginPath();
      g.ellipse(0, r * 0.35, r, r * 0.22, 0, 0, TAU);
      g.fill();
      g.fillStyle = '#a0704a';
      g.beginPath();
      g.arc(-r * 0.1, -r * 0.05, r * 0.5, 0, TAU);
      g.fill();
      line(r * 0.08, '#6a4a2a');
      g.beginPath();
      g.arc(-r * 0.1, -r * 0.05, r * 0.25, 0, TAU * 0.8);
      g.stroke();
      break;
    case 'spoon':
      line(r * 0.16, '#a8a8a0');
      g.beginPath();
      g.moveTo(-r, r * 0.2);
      g.lineTo(r * 0.2, 0);
      g.stroke();
      g.fillStyle = '#a8a8a0';
      g.beginPath();
      g.ellipse(r * 0.55, -r * 0.05, r * 0.4, r * 0.25, -0.15, 0, TAU);
      g.fill();
      break;
    case 'button':
      g.fillStyle = '#8a5a7a';
      g.beginPath();
      g.arc(0, 0, r * 0.55, 0, TAU);
      g.fill();
      g.fillStyle = 'rgba(0,0,0,0.35)';
      for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        g.beginPath();
        g.arc(dx * r * 0.15, dy * r * 0.15, r * 0.08, 0, TAU);
        g.fill();
      }
      break;
    case 'fish':
      g.fillStyle = '#7a9aa8';
      g.beginPath();
      g.ellipse(-r * 0.1, 0, r * 0.65, r * 0.32, 0, 0, TAU);
      g.moveTo(r * 0.5, 0);
      g.lineTo(r * 0.95, -r * 0.35);
      g.lineTo(r * 0.95, r * 0.35);
      g.fill();
      g.fillStyle = '#1a1010';
      g.beginPath();
      g.arc(-r * 0.45, -r * 0.05, r * 0.07, 0, TAU);
      g.fill();
      break;
    case 'star':
      starPath(g, 0, 0, r * 0.7, r * 0.3);
      g.fillStyle = '#b8a04a';
      g.fill();
      break;
    case 'mouse':
      g.fillStyle = '#8a8078';
      g.beginPath();
      g.ellipse(0, r * 0.1, r * 0.6, r * 0.35, 0, 0, TAU);
      g.fill();
      g.beginPath();
      g.arc(-r * 0.3, -r * 0.25, r * 0.16, 0, TAU);
      g.fill();
      line(r * 0.08, '#8a8078');
      g.beginPath();
      g.moveTo(r * 0.55, r * 0.15);
      g.quadraticCurveTo(r * 1.1, r * 0.1, r * 0.9, -r * 0.4);
      g.stroke();
      break;
    case 'brush':
      line(r * 0.16, '#8a6040');
      g.beginPath();
      g.moveTo(-r, r * 0.3);
      g.lineTo(r * 0.3, -r * 0.1);
      g.stroke();
      g.fillStyle = '#3a2a1a';
      g.beginPath();
      g.ellipse(r * 0.6, -r * 0.2, r * 0.35, r * 0.14, -0.3, 0, TAU);
      g.fill();
      break;
    case 'thimble':
      g.fillStyle = '#a8a08a';
      g.beginPath();
      g.moveTo(-r * 0.4, r * 0.45);
      g.lineTo(-r * 0.32, -r * 0.3);
      g.quadraticCurveTo(0, -r * 0.6, r * 0.32, -r * 0.3);
      g.lineTo(r * 0.4, r * 0.45);
      g.closePath();
      g.fill();
      g.fillStyle = 'rgba(0,0,0,0.25)';
      for (let k = 0; k < 6; k++) g.fillRect(-r * 0.28 + k * r * 0.1, -r * 0.1, r * 0.05, r * 0.05);
      break;
    case 'scissors':
      line(r * 0.12, '#9a9a96');
      g.beginPath();
      g.moveTo(-r * 0.2, r * 0.1);
      g.lineTo(r * 0.9, -r * 0.35);
      g.moveTo(-r * 0.2, -r * 0.1);
      g.lineTo(r * 0.9, r * 0.35);
      g.stroke();
      line(r * 0.12, '#8a4a3a');
      g.beginPath();
      g.arc(-r * 0.5, -r * 0.25, r * 0.22, 0, TAU);
      g.moveTo(-r * 0.28, r * 0.25);
      g.arc(-r * 0.5, r * 0.25, r * 0.22, 0, TAU);
      g.stroke();
      break;
    default:
      // a little clay bird
      g.fillStyle = '#9a7a5a';
      g.beginPath();
      g.ellipse(0, 0, r * 0.55, r * 0.38, 0, 0, TAU);
      g.fill();
      g.beginPath();
      g.arc(-r * 0.45, -r * 0.3, r * 0.25, 0, TAU);
      g.fill();
      g.fillStyle = '#c89a3a';
      g.beginPath();
      g.moveTo(-r * 0.7, -r * 0.3);
      g.lineTo(-r * 0.95, -r * 0.22);
      g.lineTo(-r * 0.7, -r * 0.18);
      g.fill();
      g.fillStyle = '#7a5a3a';
      g.beginPath();
      g.moveTo(r * 0.4, -r * 0.1);
      g.lineTo(r * 0.95, -r * 0.4);
      g.lineTo(r * 0.5, r * 0.15);
      g.fill();
  }
}

// ------------------------------------------------------------------ your masterpiece

// Each band's swell (against the pot's own curve) and height
const PIECE_SHAPE = { ball: { r: 1.12, h: 1 }, flat: { r: 1.3, h: 0.6 }, spring: { r: 0.74, h: 1.35 }, coil: { r: 0.96, h: 0.85 } };
// glaze colours: [shadow, body, light]
const PIECE_GLAZE = {
  celadon: ['#3f6a5a', '#7fb79c', '#d6efe0'],
  amber: ['#6a3a12', '#c98a3a', '#ffe0a0'],
  tenmoku: ['#140806', '#3a1c12', '#b4683a'],
  bisque: ['#7a5236', '#c9a07a', '#ecd2b4'],
};
// a pot's plain curve, foot to lip, by height 0..1: a foot, a belly, a shoulder and a neck
const potCurve = (t) => 0.55 + 0.5 * Math.sin(Math.PI * Math.min(1, t / 0.8)) ** 0.8 - 0.15 * clamp((t - 0.8) / 0.2, 0, 1);
// the pot's outline: [height up from the foot, radius] from the foot to the lip, in units
function pieceProfile(bands) {
  const n = bands.length;
  const share = (f) => bands.filter((b) => b.form === f).length / n;
  // a pot made mostly of springs stands tall; one made of flats sits low and wide
  const tall = 1.9 + 1.1 * share('spring') + 0.4 * share('coil') - 0.6 * share('flat');
  const sum = bands.reduce((a, b) => a + (PIECE_SHAPE[b.form] || PIECE_SHAPE.ball).h, 0);
  const knots = [[0, 0.5]];
  let y = 0;
  const seps = [];
  const coils = [];
  for (const b of bands) {
    const sh = PIECE_SHAPE[b.form] || PIECE_SHAPE.ball;
    const h = (sh.h / sum) * tall;
    knots.push([y + h / 2, potCurve((y + h / 2) / tall) * sh.r]);
    if (b.form === 'coil') coils.push([y, y + h]);
    y += h;
    seps.push(y);
  }
  const last = knots[knots.length - 1][1];
  knots.push([y, last * 0.95]);
  knots.push([y + 0.08, last * 1.05]);
  const top = y + 0.08;
  // smooth between knots, with a ridge on every coil band
  const pts = [];
  const N = 60;
  for (let i = 0; i <= N; i++) {
    const yy = (top * i) / N;
    let k = 0;
    while (k < knots.length - 2 && knots[k + 1][0] < yy) k++;
    const [y0, r0] = knots[k];
    const [y1, r1] = knots[k + 1];
    const u = y1 > y0 ? clamp((yy - y0) / (y1 - y0), 0, 1) : 0;
    let r = r0 + (r1 - r0) * (0.5 - 0.5 * Math.cos(Math.PI * u));
    for (const [a, b] of coils) if (yy > a && yy < b) r += 0.05 * Math.abs(Math.sin(((yy - a) / (b - a)) * Math.PI * 2));
    pts.push([yy, r]);
  }
  return { pts, top, seps: seps.slice(0, -1), maxR: Math.max(...pts.map((p) => p[1])) };
}
// Draw a masterpiece standing on `baseY`, no taller than maxH or wider than maxW.
function drawPiece(g, piece, cx, baseY, maxH, maxW) {
  if (!piece?.bands?.length) return;
  const prof = pieceProfile(piece.bands);
  const u = Math.min(maxH / prof.top, maxW / 2 / prof.maxR);
  const X = (r, side) => cx + side * r * u;
  const Y = (y) => baseY - y * u;
  const pal = PIECE_GLAZE[piece.fired === false ? 'bisque' : piece.glaze] || PIECE_GLAZE.amber;
  const outline = () => {
    g.beginPath();
    prof.pts.forEach(([y, r], i) => (i ? g.lineTo(X(r, -1), Y(y)) : g.moveTo(X(r, -1), Y(y))));
    for (let i = prof.pts.length - 1; i >= 0; i--) g.lineTo(X(prof.pts[i][1], 1), Y(prof.pts[i][0]));
    g.closePath();
  };
  // a soft shadow on the shelf
  g.fillStyle = 'rgba(0,0,0,0.3)';
  g.beginPath();
  g.ellipse(cx + 6, baseY + 2, prof.maxR * u * 0.9, Math.max(4, prof.maxR * u * 0.16), 0, 0, TAU);
  g.fill();
  g.save();
  outline();
  const grd = g.createLinearGradient(cx - prof.maxR * u, 0, cx + prof.maxR * u, 0);
  grd.addColorStop(0, pal[0]);
  grd.addColorStop(0.35, pal[1]);
  grd.addColorStop(0.62, pal[2]);
  grd.addColorStop(0.8, pal[1]);
  grd.addColorStop(1, pal[0]);
  g.fillStyle = grd;
  g.fill();
  g.clip();
  // the bands: a faint throwing line where each reel's clay meets the next
  g.strokeStyle = piece.fired === false ? 'rgba(90,50,30,0.35)' : 'rgba(255,255,255,0.18)';
  g.lineWidth = Math.max(1, u * 0.02);
  for (const y of prof.seps) {
    g.beginPath();
    g.ellipse(cx, Y(y), prof.maxR * u * 1.2, u * 0.05, 0, 0, Math.PI);
    g.stroke();
  }
  // a reel with a glazed pot in it leaves a run of teal glaze dripping down from its band's top
  const tops = [...prof.seps, prof.top - 0.08];
  piece.bands.forEach((b, k) => {
    if (!b.glazed || piece.fired === false) return;
    const yt = tops[k];
    g.fillStyle = 'rgba(47,143,136,0.75)';
    g.beginPath();
    g.moveTo(cx - prof.maxR * u, Y(yt + 0.02));
    for (let i = 0; i <= 12; i++) {
      const xx = cx - prof.maxR * u + (i / 12) * prof.maxR * u * 2;
      g.lineTo(xx, Y(yt - 0.03 - 0.1 * hash(k * 31 + i, 9)));
    }
    g.lineTo(cx + prof.maxR * u, Y(yt + 0.02));
    g.closePath();
    g.fill();
  });
  // a gloss down the lit side
  if (piece.fired !== false) {
    const gl = g.createLinearGradient(cx + prof.maxR * u * 0.05, 0, cx + prof.maxR * u * 0.5, 0);
    gl.addColorStop(0, 'rgba(255,255,255,0)');
    gl.addColorStop(0.5, 'rgba(255,255,255,0.28)');
    gl.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gl;
    g.fillRect(cx, Y(prof.top), prof.maxR * u, prof.top * u);
  }
  // the cracks from every hit: mended in gold once there are plenty, else plain
  const n = Math.min(12, piece.seams || 0);
  g.strokeStyle = piece.gold ? '#f2c14e' : 'rgba(40,20,12,0.55)';
  g.lineWidth = piece.gold ? Math.max(1.5, u * 0.035) : Math.max(1, u * 0.02);
  g.lineJoin = 'round';
  for (let k = 0; k < n; k++) {
    let yy = prof.top * (0.15 + 0.7 * hash(k, 41));
    let xx = (hash(k, 42) - 0.5) * 0.9;
    g.beginPath();
    g.moveTo(cx + xx * u, Y(yy));
    for (let j = 0; j < 4; j++) {
      yy -= 0.05 + 0.06 * hash(k * 7 + j, 43);
      xx += (hash(k * 7 + j, 44) - 0.5) * 0.25;
      g.lineTo(cx + xx * u, Y(yy));
    }
    g.stroke();
  }
  g.restore();
  // the mouth, and a lustre rim for a take with perfect pots in it
  const lipR = prof.pts[prof.pts.length - 1][1] * u;
  g.fillStyle = '#1a0e0a';
  g.beginPath();
  g.ellipse(cx, Y(prof.top), lipR * 0.86, Math.max(2, lipR * 0.2), 0, 0, TAU);
  g.fill();
  g.strokeStyle = piece.rim ? '#ffd36a' : pal[2];
  g.lineWidth = piece.rim ? Math.max(2, u * 0.06) : Math.max(1, u * 0.03);
  g.beginPath();
  g.ellipse(cx, Y(prof.top), lipR, Math.max(2.5, lipR * 0.24), 0, 0, TAU);
  g.stroke();
}

function starPath(g, x, y, ro, ri) {
  g.beginPath();
  for (let k = 0; k < 10; k++) {
    const a = -Math.PI / 2 + (k * Math.PI) / 5;
    const r = k % 2 ? ri : ro;
    k ? g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r) : g.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  g.closePath();
}

// a heart, for clay hearts: centred on x, y, about r across each lobe
// splits text into lines no wider than `w` in the current font
function wrapText(g, text, w) {
  const lines = [];
  let line = '';
  for (const word of String(text).split(' ')) {
    const t = line ? line + ' ' + word : word;
    if (line && g.measureText(t).width > w) {
      lines.push(line);
      line = word;
    } else line = t;
  }
  if (line) lines.push(line);
  return lines.length ? lines : [''];
}

function heartPath(g, x, y, r) {
  g.beginPath();
  g.moveTo(x, y + r * 0.95);
  g.bezierCurveTo(x - r * 1.25, y + r * 0.15, x - r * 1.15, y - r * 0.95, x - r * 0.05, y - r * 0.45);
  g.lineTo(x, y - r * 0.4);
  g.lineTo(x + r * 0.05, y - r * 0.45);
  g.bezierCurveTo(x + r * 1.15, y - r * 0.95, x + r * 1.25, y + r * 0.15, x, y + r * 0.95);
  g.closePath();
}

// a little mark for each shape, the same ones the shape buttons carry:
// a ball, a flattened pebble, a stacked spring and a spiral coil
function formIcon(g, form, x, y, r, color) {
  g.save();
  g.fillStyle = color;
  g.strokeStyle = color;
  g.lineCap = 'round';
  g.beginPath();
  if (form === 'ball') {
    g.arc(x, y, r * 0.8, 0, TAU);
    g.fill();
  } else if (form === 'flat') {
    g.ellipse(x, y + r * 0.35, r * 1.1, r * 0.45, 0, 0, TAU);
    g.fill();
  } else if (form === 'spring') {
    g.lineWidth = r * 0.36;
    for (let k = 0; k < 3; k++) {
      g.moveTo(x - r * 0.7, y + r * 0.6 - k * r * 0.6);
      g.lineTo(x + r * 0.7, y + r * 0.6 - k * r * 0.6);
    }
    g.stroke();
  } else {
    g.lineWidth = r * 0.3;
    for (let a = 0; a < TAU * 2.2; a += 0.25) {
      const rr = r * (0.12 + (a / (TAU * 2.2)) * 0.85);
      const px = x + Math.cos(a) * rr;
      const py = y + Math.sin(a) * rr;
      a === 0 ? g.moveTo(px, py) : g.lineTo(px, py);
    }
    g.stroke();
  }
  g.restore();
}

function q24(t) {
  return Math.floor(t * 24) / 24;
}

// break a sentence into lines that fit `width`
function wrap(g, text, width) {
  const out = [];
  let line = '';
  for (const word of text.split(' ')) {
    const t = line ? line + ' ' + word : word;
    if (g.measureText(t).width > width && line) {
      out.push(line);
      line = word;
    } else line = t;
  }
  if (line) out.push(line);
  return out;
}

function roundRectPath(g, x, y, w, h, r) {
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

// A small lit blob of clay in one gradient: for hands and feet, which are too
// small to need the full clay treatment and are drawn every frame.
function softBlob(g, x, y, rx, ry, c) {
  const gr = g.createRadialGradient(x - rx * 0.35, y - ry * 0.45, 0, x, y, Math.max(rx, ry) * 1.05);
  gr.addColorStop(0, rgb(shade(c, 0.28)));
  gr.addColorStop(0.55, rgb(c));
  gr.addColorStop(1, rgb(shade(c, -0.35)));
  g.fillStyle = gr;
  g.beginPath();
  g.ellipse(x, y, rx, ry, 0, 0, TAU);
  g.fill();
}

// softBlob at a point, taking a plain [r, g, b] colour
function softBlobAt(g, x, y, rx, ry, c) {
  softBlob(g, x, y, rx, ry, c);
}

// The great kiln's brick body, drawn once: the arched firebox it always was,
// now with a domed head, a chimney, and two brick arms with their fists on the
// bench. (x, top) is the old arch's left foot and top, so the mouth stays put.
function golemBody(g, x, top) {
  const r = makeRng(1971);
  const brickFill = (pathFn, x0, y0, x1, y1, col) => {
    g.save();
    pathFn();
    g.clip();
    g.fillStyle = '#4a2418';
    g.fillRect(x0, y0, x1 - x0, y1 - y0);
    for (let y = y0; y < y1; y += 17) {
      const row = Math.round((y - y0) / 17);
      for (let xx = x0 + (row % 2 ? 0 : -18); xx < x1; xx += 36) {
        const c = shade(hex(col), (r() - 0.5) * 0.36);
        const gr = g.createLinearGradient(0, y, 0, y + 15);
        gr.addColorStop(0, rgb(shade(c, 0.14)));
        gr.addColorStop(1, rgb(shade(c, -0.2)));
        g.fillStyle = gr;
        g.fillRect(xx + 1.5 + (r() - 0.5), y + 1.5, 33, 14);
        g.fillStyle = 'rgba(255,214,170,0.28)';
        g.fillRect(xx + 3.5, y + 2, 29, 1.4);
        g.fillStyle = 'rgba(30,8,4,0.3)';
        g.fillRect(xx + 3, y + 13.5, 31, 1.6);
      }
    }
    g.restore();
  };
  // arms first, behind the body: a shoulder of brick each side, down to a fist
  for (const side of [-1, 1]) {
    const sx = side < 0 ? x - 4 : x + 224;
    const fx = side < 0 ? x - 40 : x + 262;
    brickFill(
      () => {
        g.beginPath();
        g.moveTo(sx - 26 * side, top + 96);
        g.quadraticCurveTo(fx - 34 * side, top + 150, fx - 24 * side, FY - 34);
        g.lineTo(fx + 24 * side, FY - 34);
        g.quadraticCurveTo(fx + 24 * side, top + 140, sx + 24 * side, top + 120);
        g.closePath();
      },
      Math.min(sx, fx) - 70,
      top + 80,
      Math.max(sx, fx) + 70,
      FY,
      '#8f4a2a',
    );
    // the fist: a block of fired clay resting on the boards, knuckles pressed in
    const fg = g.createRadialGradient(fx - 8, FY - 36, 2, fx, FY - 22, 36);
    fg.addColorStop(0, '#c0703e');
    fg.addColorStop(1, '#5a2a18');
    g.fillStyle = fg;
    g.beginPath();
    roundRectPath(g, fx - 30, FY - 46, 60, 46, 14);
    g.fill();
    g.strokeStyle = 'rgba(40,14,6,0.55)';
    g.lineWidth = 2;
    for (let k = 1; k < 4; k++) {
      g.beginPath();
      g.moveTo(fx - 30 + k * 15, FY - 44);
      g.lineTo(fx - 30 + k * 15, FY - 28);
      g.stroke();
    }
  }
  // the body: the old arch, a little broader in the shoulder
  const body = () => {
    g.beginPath();
    g.moveTo(x - 6, FY);
    g.lineTo(x - 10, top + 80);
    g.arc(x + 110, top + 80, 120, Math.PI, 0);
    g.lineTo(x + 226, FY);
    g.closePath();
  };
  brickFill(body, x - 20, top - 50, x + 240, FY, '#a3532f');
  // shading: lit from the window side, dark under the curve
  g.save();
  body();
  g.clip();
  let gr = g.createLinearGradient(x - 10, 0, x + 230, 0);
  gr.addColorStop(0, 'rgba(255,220,170,0.16)');
  gr.addColorStop(1, 'rgba(30,8,4,0.42)');
  g.fillStyle = gr;
  g.fillRect(x - 20, top - 50, 260, FY - top + 50);
  gr = g.createLinearGradient(0, top - 40, 0, FY);
  gr.addColorStop(0, 'rgba(30,8,4,0)');
  gr.addColorStop(1, 'rgba(30,8,4,0.3)');
  g.fillStyle = gr;
  g.fillRect(x - 20, top - 50, 260, FY - top + 50);
  g.restore();
  // the head: a smaller dome on top, with a chimney stack for a hat
  const head = () => {
    g.beginPath();
    g.moveTo(x + 40, top - 2);
    g.lineTo(x + 40, top - 40);
    g.arc(x + 110, top - 40, 70, Math.PI, 0);
    g.lineTo(x + 180, top - 2);
    g.closePath();
  };
  brickFill(head, x + 30, top - 120, x + 190, top, '#9a4c2c');
  g.save();
  head();
  g.clip();
  gr = g.createLinearGradient(x + 40, 0, x + 180, 0);
  gr.addColorStop(0, 'rgba(255,220,170,0.15)');
  gr.addColorStop(1, 'rgba(30,8,4,0.4)');
  g.fillStyle = gr;
  g.fillRect(x + 30, top - 120, 160, 130);
  g.restore();
  // eye sockets under a heavy brow
  g.fillStyle = 'rgba(30,8,4,0.75)';
  for (const ex of [x + 82, x + 138]) {
    g.beginPath();
    g.ellipse(ex, top - 34, 15, 10, 0, 0, TAU);
    g.fill();
  }
  g.fillStyle = '#6a2f1b';
  g.fillRect(x + 62, top - 54, 96, 9);
  g.fillStyle = 'rgba(255,214,170,0.25)';
  g.fillRect(x + 62, top - 54, 96, 1.5);
  // chimney
  g.fillStyle = '#7a3a22';
  g.fillRect(x + 150, top - 116, 28, 50);
  g.fillStyle = '#5a2816';
  g.fillRect(x + 146, top - 122, 36, 9);
  g.fillStyle = 'rgba(255,214,170,0.25)';
  g.fillRect(x + 150, top - 116, 5, 50);
  // the firebox: a dark hollow behind the fire, its back wall glowing faintly
  g.beginPath();
  g.moveTo(x + 40, FY);
  g.lineTo(x + 40, FY - 110);
  g.arc(x + 110, FY - 110, 70, Math.PI, 0);
  g.lineTo(x + 180, FY);
  g.closePath();
  gr = g.createLinearGradient(0, FY - 180, 0, FY);
  gr.addColorStop(0, '#1a0604');
  gr.addColorStop(1, '#4a1408');
  g.fillStyle = gr;
  g.fill();
  // the firebox mouth's ring of wedge bricks, where it always was
  g.strokeStyle = '#5a2414';
  g.lineWidth = 16;
  g.beginPath();
  g.moveTo(x + 40, FY);
  g.lineTo(x + 40, FY - 110);
  g.arc(x + 110, FY - 110, 70, Math.PI, 0);
  g.lineTo(x + 180, FY);
  g.stroke();
  g.strokeStyle = 'rgba(255,200,150,0.3)';
  g.lineWidth = 1.5;
  for (let a = Math.PI; a <= TAU + 0.01; a += Math.PI / 8) {
    g.beginPath();
    g.moveTo(x + 110 + Math.cos(a) * 63, FY - 110 + Math.sin(a) * 63);
    g.lineTo(x + 110 + Math.cos(a) * 78, FY - 110 + Math.sin(a) * 78);
    g.stroke();
  }
  // the year it was built, pressed into the keystone
  g.fillStyle = 'rgba(40,14,6,0.75)';
  g.font = `bold 10px ${MONO}`;
  g.textAlign = 'center';
  g.fillText('1971', x + 110, FY - 186);
  g.textAlign = 'left';
}

// A HUD panel as a little walnut plaque: a dark wooden slab with a lit top edge,
// a soft drop shadow and a few lines of grain, drawn once per size and kept.
function plaque(g, x, y, w, h, r, a = 0.45) {
  const W_ = Math.round(w);
  const H_ = Math.round(h);
  const op = Math.min(0.92, a + 0.38);
  stamp(g, `plaque|${W_}|${H_}|${r}|${op}`, x - 3, y - 3, W_ + 6, H_ + 9, (cg) => {
    cg.translate(3, 3);
    cg.fillStyle = 'rgba(12,5,2,0.38)';
    roundRect(cg, 1, 3, W_, H_, r);
    const gr = cg.createLinearGradient(0, 0, 0, H_);
    gr.addColorStop(0, `rgba(86,52,34,${op})`);
    gr.addColorStop(0.5, `rgba(62,36,24,${op})`);
    gr.addColorStop(1, `rgba(42,24,16,${Math.min(0.95, op + 0.04)})`);
    cg.fillStyle = gr;
    roundRect(cg, 0, 0, W_, H_, r);
    cg.save();
    cg.clip();
    cg.strokeStyle = 'rgba(20,8,4,0.22)';
    cg.lineWidth = 1;
    for (let k = 0; k < Math.max(2, H_ / 9); k++) {
      const yy = 5 + k * 9 + hash(W_ + k, H_) * 3;
      cg.beginPath();
      cg.moveTo(0, yy);
      cg.bezierCurveTo(W_ * 0.3, yy + 2, W_ * 0.6, yy - 2, W_, yy + 1);
      cg.stroke();
    }
    cg.restore();
    // lit top edge and a dark rim
    cg.strokeStyle = 'rgba(255,214,170,0.28)';
    cg.lineWidth = 1.2;
    cg.beginPath();
    cg.moveTo(r, 1);
    cg.lineTo(W_ - r, 1);
    cg.stroke();
    cg.strokeStyle = 'rgba(18,8,4,0.55)';
    cg.lineWidth = 1;
    cg.beginPath();
    cg.moveTo(r, 0.5);
    cg.arcTo(W_ - 0.5, 0.5, W_ - 0.5, H_ - 0.5, r);
    cg.arcTo(W_ - 0.5, H_ - 0.5, 0.5, H_ - 0.5, r);
    cg.arcTo(0.5, H_ - 0.5, 0.5, 0.5, r);
    cg.arcTo(0.5, 0.5, W_ - 0.5, 0.5, r);
    cg.closePath();
    cg.stroke();
  });
}

function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
  g.fill();
}

// Lettering that looks rolled out of clay: a dark under-layer, the fill, and
// a light ridge on top.
// Pictures of things that never change, kept at the sharpness they're drawn at.
// Drawing one is a single copy, where drawing the thing itself can take dozens
// of shapes, gradients and letters; on a phone that difference is the frame rate.
const STAMPS = new Map();
// kept by memory rather than by count: a few hundred small ones, or fewer big
// ones, up to about 40 MB; the oldest unused go first, and their canvases are
// kept to draw the next ones on (making a new canvas every frame or two kept a
// phone's memory busy)
const STAMP_BYTES = 40e6;
let stampBytes = 0;
const SPARE = [];
const sizeOf = (c) => c.width * c.height * 4;
// how many pictures had to be drawn fresh, for Behind the scenes and the tests
export const stampStats = { miss: 0, size: () => STAMPS.size, keys: () => [...STAMPS.keys()], bytes: () => stampBytes };
export function stamp(g, key, x, y, w, h, fn) {
  const t = g.getTransform();
  if (Math.abs(t.b) > Math.abs(t.a) * 0.05 || Math.abs(t.c) > Math.abs(t.d) * 0.05) {
    // turned at an angle: draw it as it is
    g.save();
    g.translate(x, y);
    fn(g);
    g.restore();
    return;
  }
  const sc = Math.ceil(Math.max(Math.abs(t.a), Math.abs(t.d)) * 4) / 4 || 1;
  const k = `${key}@${sc}`;
  let c = STAMPS.get(k);
  if (c) {
    // keep the ones in use at the back of the queue
    STAMPS.delete(k);
  } else {
    const cw = Math.max(1, Math.ceil(w * sc));
    const ch = Math.max(1, Math.ceil(h * sc));
    while (STAMPS.size && (stampBytes + cw * ch * 4 > STAMP_BYTES || STAMPS.size > 1200)) {
      const [ok, old] = STAMPS.entries().next().value;
      STAMPS.delete(ok);
      stampBytes -= sizeOf(old);
      if (SPARE.length < 16) SPARE.push(old);
    }
    stampStats.miss++;
    stampStats.last = k;
    c = SPARE.pop();
    let cg;
    if (c) {
      if (c.width !== cw || c.height !== ch) {
        c.width = cw;
        c.height = ch;
      }
      cg = c.getContext('2d');
      cg.setTransform(1, 0, 0, 1, 0, 0);
      cg.clearRect(0, 0, cw, ch);
      cg.globalAlpha = 1;
      cg.globalCompositeOperation = 'source-over';
    } else {
      c = makeCanvas(cw, ch);
      cg = c.getContext('2d');
    }
    cg.save();
    cg.scale(sc, sc);
    fn(cg);
    cg.restore();
    stampBytes += sizeOf(c);
  }
  STAMPS.set(k, c);
  g.drawImage(c, x, y, w, h);
}

const textWidths = new Map();
function clayText(g, text, x, y, size, color, alpha = 1, align) {
  if (size !== Math.round(size) || alpha <= 0) return clayTextLive(g, text, x, y, size, color, alpha, align);
  const font = `900 ${size}px ${ROUND}`;
  const wk = `${font}|${text}`;
  let tw = textWidths.get(wk);
  if (tw === undefined) {
    g.save();
    g.font = font;
    tw = g.measureText(text).width;
    g.restore();
    if (textWidths.size > 600) textWidths.clear();
    textWidths.set(wk, tw);
  }
  const a = align || g.textAlign;
  const pad = Math.ceil(size * 0.35) + 2;
  const left = (a === 'center' ? x - tw / 2 : a === 'right' || a === 'end' ? x - tw : x) - pad;
  const top = y - Math.ceil(size * 1.05);
  const bw = Math.ceil(tw) + pad * 2;
  const bh = Math.ceil(size * 1.45) + 4;
  const ga = g.globalAlpha;
  g.globalAlpha = alpha;
  stamp(g, `ct|${text}|${size}|${color}`, left, top, bw, bh, (cg) => clayTextLive(cg, text, pad, y - top, size, color, 1, 'left'));
  g.globalAlpha = ga;
}

function clayTextLive(g, text, x, y, size, color, alpha = 1, align) {
  g.save();
  if (align) g.textAlign = align;
  g.globalAlpha = alpha;
  g.font = `900 ${size}px ${ROUND}`;
  g.lineJoin = 'round';
  g.lineWidth = size * 0.22;
  g.strokeStyle = 'rgba(40,18,20,0.85)';
  g.strokeText(text, x + 1.5, y + 2.5);
  g.fillStyle = rgb(shade(color, -0.45));
  g.fillText(text, x + 1, y + 2);
  g.fillStyle = color;
  g.fillText(text, x, y);
  g.save();
  g.beginPath();
  g.rect(x - 2000, y - size, 4000, size * 0.45);
  g.clip();
  g.fillStyle = 'rgba(255,255,255,0.25)';
  g.fillText(text, x, y);
  g.restore();
  g.restore();
}
