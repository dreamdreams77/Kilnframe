// Everything you see. The renderer never changes game state; it reads the run
// and the events from the latest shot, and animates them "on twos" so motion
// steps like hand-moved clay instead of gliding.

import { TAU, clamp, lerp, hash, makeRng } from './rng.js';
import { T, phaseAt, column, tierOf, HEAT_TIERS, comboMult, reelOf, reelInfo, MAX_MASS } from './rules.js';
import {
  makeCanvas,
  fingerprintTile,
  grainTiles,
  lumpPath,
  clayFill,
  lump,
  contact,
  wallLayer,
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
const FY = 396; // where things sit on the bench
const BENCH_BACK = FY - 22;
const BENCH_FRONT = FY + 8;
const BENCH_BOTTOM = 482;
const SHOT_DUR = 0.18;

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
];
const lightFor = (reel) => LIGHTS[Math.min(reel, LIGHTS.length) - 1];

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

const CLAY_RAMP = [
  [0, '#c4643e'],
  [40, '#a66a4a'],
  [75, '#c8a887'],
  [100, '#eee3d2'],
];

// How Slip's body is stretched for each shape, and the in-between poses a
// change of shape steps through (12 frames a second, with overshoot).
const BASE = { ball: [1, 1], flat: [1.8, 0.44], spring: [0.8, 1.25] };
const MORPHS = {
  'ball>flat': [[1.25, 0.72], [2.0, 0.36], [1.72, 0.48]],
  'flat>ball': [[1.35, 0.7], [0.82, 1.24], [1.06, 0.94]],
  'ball>ball': [[1.15, 0.86]],
  'flat>flat': [[1.9, 0.4]],
  land: [[1.45, 0.62], [0.9, 1.12]],
  takeoff: [[1.35, 0.6], [0.7, 1.4]],
  hurt: [[1.3, 0.7], [0.85, 1.15], [1.08, 0.94]],
};

export class View {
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
    this.wallH = wall.height;
    this.fore = foreLayer(this.tex);
    const mid = midLayer(this.tex);
    this.mid = makeCanvas(Math.round(mid.width * 0.7), Math.round(mid.height * 0.7));
    this.mid.getContext('2d').drawImage(mid, 0, 0, this.mid.width, this.mid.height);
    this.midH = mid.height;
    this.reset(0);
  }

  reset(now) {
    this.camFrom = 0;
    this.camTo = 0;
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
    this.lightFrom = LIGHTS[0];
    this.lightTo = LIGHTS[0];
    this.lightT0 = now - 10;
    this.sprocket = 0;
    this.overT = null;
    this.firedT = null;
    this.tier = undefined;
  }

  // ------------------------------------------------------------ events in

  onShot(s, ev, now) {
    this.camFrom = this.cam(now);
    this.camTo = s.pos;
    this.shotT0 = now;
    this.flashT = now;
    this.sprocket++;
    this.prevH = this.airH;
    this.airH = s.form === 'spring' ? (s.air === 1 ? 128 : 92) : 0;
    const wx = s.pos * CW;
    const clay = rgb(this.clayColor(s));
    const tier = tierOf(s.heat);
    if (this.tier !== undefined && tier !== this.tier && s.alive) {
      const T_ = HEAT_TIERS[tier];
      this.pop(wx, FY - 230, `${T_.name.toUpperCase()}  x${T_.mult}`, tier > this.tier ? '#ffb25a' : '#7fd3ff', now + 0.15);
    }
    this.tier = tier;
    for (const e of ev) {
      switch (e.k) {
        case 'morph':
          this.morph = { key: `${e.from === 'spring' ? 'ball' : e.from}>${e.to}`, t0: now, to: e.to };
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
          this.pop(wx, FY - 120, 'SLICED -1', '#ff5a4a', now);
          this.burst(wx, FY - (e.air ? 130 : 44), 12, 'crumb', clay, now);
          break;
        case 'fall':
          this.hurt(now);
          this.pop(wx, FY - 100, 'DROPPED -2', '#ff5a4a', now);
          this.burst(wx, FY, 14, 'crumb', clay, now);
          break;
        case 'squash':
          this.hurt(now);
          this.pop(wx, FY - 130, 'SQUASHED -2', '#ff5a4a', now);
          this.burst(wx, FY - 20, 16, 'crumb', clay, now);
          break;
        case 'crack':
          this.hurt(now);
          this.pop(wx, FY - 150, 'CRACK -1', '#ffd6a0', now);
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
        case 'reel': {
          const info = reelInfo(e.reel);
          this.banner = { text: `REEL ${e.reel}`, sub: info.name, t0: now };
          this.lightFrom = this.light(now);
          this.lightTo = lightFor(e.reel);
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
    this.pops.push({ wx, y, text, color, t0: now });
    if (this.pops.length > 12) this.pops.shift();
  }

  burst(wx, y, n, kind, color, now) {
    const r = makeRng((now * 1000) | 0);
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (r() - 0.5) * (kind === 'steam' || kind === 'ember' ? 0.9 : 2.6);
      const sp = kind === 'steam' ? 40 + r() * 50 : 90 + r() * 170;
      this.parts.push({
        wx: wx + (r() - 0.5) * 30,
        y,
        vx: Math.cos(a) * sp * (kind === 'steam' ? 0.4 : 1),
        vy: Math.sin(a) * sp,
        g: kind === 'steam' ? -30 : kind === 'ember' ? -60 : 520,
        life: kind === 'steam' ? 1.1 : 0.8 + r() * 0.4,
        size: kind === 'crumb' ? 3 + r() * 5 : kind === 'chip' ? 2 + r() * 4 : 3 + r() * 6,
        kind,
        color,
        seed: r() * 1000,
        t0: now,
      });
    }
    if (this.parts.length > 220) this.parts.splice(0, this.parts.length - 220);
  }

  // ------------------------------------------------------------ helpers

  cam(now) {
    const p = clamp((q24(now) - this.shotT0) / SHOT_DUR, 0, 1);
    const e = 1 - (1 - p) * (1 - p);
    return lerp(this.camFrom, this.camTo, e);
  }

  shotProgress(now) {
    return clamp((q24(now) - this.shotT0) / SHOT_DUR, 0, 1);
  }

  light(now) {
    return blendLight(this.lightFrom, this.lightTo, clamp((now - this.lightT0) / 1.6, 0, 1));
  }

  clayColor(s) {
    return ramp(CLAY_RAMP, s.heat);
  }

  sx(wx, cam) {
    return PX + wx - cam * CW;
  }

  // ------------------------------------------------------------ frame

  draw(s, now, ui) {
    const g = this.g;
    const dpr = this.canvas.width / W;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.imageSmoothingEnabled = true;
    const stop = Math.floor(now * 12);
    const cam = this.cam(now);
    const L = this.light(now);
    this.L = L;
    const heat = s.heat;

    // gate weave + impact shake, both stepped per stop frame
    const weave = ui.mode === 'play' ? 1.2 : 0.6;
    let ox = (hash(stop >> 1, 3) - 0.5) * weave;
    let oy = (hash(stop >> 1, 4) - 0.5) * weave;
    if (this.shake > 0.2) {
      ox += (hash(stop, 5) - 0.5) * this.shake * 2;
      oy += (hash(stop, 6) - 0.5) * this.shake * 2;
      this.shake *= 0.86;
    }
    g.save();
    g.translate(ox, oy);

    this.drawRoom(g, cam, now, stop, L, heat);
    this.drawBench(g, s, cam, stop);
    this.drawTrack(g, s, cam, now, stop, 'back');
    if (ui.mode !== 'title') this.drawPlayer(g, s, cam, now, stop, L);
    this.drawTrack(g, s, cam, now, stop, 'front');
    this.drawParticles(g, cam, now);
    this.drawGrade(g, L);
    this.drawPops(g, cam, now);
    this.drawFore(g, cam, L);
    this.drawPost(g, now, stop, L, heat);
    g.restore();

    this.drawStrips(g, s, now, stop);
    if (ui.mode === 'play' || ui.mode === 'paused') this.drawHud(g, s, now, stop, ui);
    if (this.banner) this.drawBanner(g, now);
    if (ui.mode === 'title') this.drawTitle(g, now, stop, ui);
    if (ui.mode === 'over') this.drawOver(g, s, now, stop, ui);
    if (ui.mode === 'paused') this.drawPaused(g);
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
      const cx = ((stop >> 3) * 3) % (W + 300) - 150;
      g.fillStyle = 'rgba(255,255,255,0.75)';
      for (let i = 0; i < 4; i++) {
        lumpPath(g, cx + i * 34, 120 + (i % 2) * 10, 34, 20, 40 + i, stop >> 3, 0.1);
        g.fill();
      }
    }

    // back wall, slow parallax
    const wallY = STRIP + 4;
    const wx = -((cam * CW * 0.32) % WALL_W);
    g.drawImage(this.wall, wx, wallY, WALL_W, this.wallH);
    g.drawImage(this.wall, wx + WALL_W, wallY, WALL_W, this.wallH);

    // kiln glow grows with Slip's heat: the room gets hotter as you do
    const glow = 0.12 + (heat / 100) * 0.6;
    for (const rep of [0, 1]) {
      for (const k of KILNS) {
        const kx = wx + rep * WALL_W + k.x + k.w / 2;
        if (kx < -300 || kx > W + 300) continue;
        const ky = wallY + k.y + 105;
        const flick = 0.85 + hash(stop, 9) * 0.3;
        g.save();
        g.globalCompositeOperation = 'lighter';
        gr = g.createRadialGradient(kx, ky, 2, kx, ky, 260);
        gr.addColorStop(0, `rgba(255,140,60,${(glow * flick).toFixed(3)})`);
        gr.addColorStop(0.25, `rgba(255,90,30,${(glow * 0.35).toFixed(3)})`);
        gr.addColorStop(1, 'rgba(255,60,20,0)');
        g.fillStyle = gr;
        g.fillRect(kx - 300, ky - 300, 600, 600);
        g.fillStyle = `rgba(255,${(200 - heat).toFixed(0)},80,${(0.6 + heat / 250).toFixed(2)})`;
        g.beginPath();
        g.arc(kx, ky, 9, 0, TAU);
        g.fill();
        g.restore();
        // controller readout tracks your heat
        g.fillStyle = heat > 75 ? '#ff6a4a' : '#ffb25a';
        g.font = `bold 11px ${MONO}`;
        g.fillText(String(Math.round(600 + heat * 6.5)).padStart(4, '0'), kx + 118, ky - 52);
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
          gr.addColorStop(0, rgb(hex(L.shaftCol), L.shaft * 0.9));
          gr.addColorStop(1, rgb(hex(L.shaftCol), L.shaft * 0.2));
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
            const yy = y0 - win.h + ((t * 260 + (stop >> 1) * (1 + (i % 3))) % 260);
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

  drawBench(g, s, cam, stop) {
    const first = Math.floor(cam) - 3;
    const last = Math.ceil(cam) + 9;
    // canvas-covered wedging bench: top face, then the wooden front
    for (let i = first; i <= last; i++) {
      const col = column(s, Math.max(0, i));
      const x = this.sx(i * CW - CW / 2, cam);
      if (col.tile === T.GAP) continue;
      let gr = g.createLinearGradient(0, BENCH_BACK, 0, BENCH_FRONT);
      gr.addColorStop(0, '#b9a58a');
      gr.addColorStop(1, '#ddc9a8');
      g.fillStyle = gr;
      g.fillRect(x - 0.5, BENCH_BACK, CW + 1, BENCH_FRONT - BENCH_BACK);
      // canvas weave
      g.fillStyle = 'rgba(120,95,70,0.12)';
      for (let k = 0; k < 6; k++) g.fillRect(x, BENCH_BACK + 3 + k * 5, CW, 1);
      // clay smears
      const h1 = hash(i, 1);
      if (h1 > 0.55) {
        g.fillStyle = `rgba(160,90,60,${(0.12 + h1 * 0.15).toFixed(2)})`;
        g.beginPath();
        g.ellipse(x + h1 * CW, BENCH_BACK + 14, 14 + h1 * 10, 4, 0, 0, TAU);
        g.fill();
      }
      // front face
      gr = g.createLinearGradient(0, BENCH_FRONT, 0, BENCH_BOTTOM);
      gr.addColorStop(0, '#8d5d3d');
      gr.addColorStop(1, '#5d3a28');
      g.fillStyle = gr;
      g.fillRect(x - 0.5, BENCH_FRONT, CW + 1, BENCH_BOTTOM - BENCH_FRONT);
      g.strokeStyle = 'rgba(40,20,10,0.22)';
      g.lineWidth = 1;
      for (let k = 0; k < 4; k++) {
        const yy = BENCH_FRONT + 14 + k * 17 + hash(i, k) * 4;
        g.beginPath();
        g.moveTo(x, yy);
        g.bezierCurveTo(x + 30, yy + 3, x + 60, yy - 3, x + CW, yy + hash(i + 1, k) * 3);
        g.stroke();
      }
      g.fillStyle = 'rgba(255,225,190,0.35)';
      g.fillRect(x, BENCH_FRONT, CW, 2);
    }
    // gaps: slots cut right through the bench
    for (let i = first; i <= last; i++) {
      const col = column(s, Math.max(0, i));
      if (col.tile !== T.GAP) continue;
      const x = this.sx(i * CW - CW / 2, cam);
      const gr = g.createLinearGradient(0, BENCH_BACK, 0, H);
      gr.addColorStop(0, '#2a1a1e');
      gr.addColorStop(1, '#0d080b');
      g.fillStyle = gr;
      g.fillRect(x, BENCH_BACK, CW, H - BENCH_BACK);
      // cut walls catch a little light
      g.fillStyle = 'rgba(141,93,61,0.9)';
      const prevGap = column(s, Math.max(0, i - 1)).tile === T.GAP;
      const nextGap = column(s, i + 1).tile === T.GAP;
      if (!prevGap) {
        g.fillRect(x, BENCH_FRONT, 7, BENCH_BOTTOM - BENCH_FRONT);
        g.fillStyle = 'rgba(221,201,168,0.8)';
        g.fillRect(x, BENCH_BACK, 7, BENCH_FRONT - BENCH_BACK);
      }
      if (!nextGap) {
        g.fillStyle = 'rgba(60,35,25,0.95)';
        g.fillRect(x + CW - 7, BENCH_BACK, 7, BENCH_BOTTOM - BENCH_BACK);
      }
      // crumbs at the lip
      for (let k = 0; k < 5; k++) {
        g.fillStyle = 'rgba(190,150,110,0.8)';
        g.fillRect(x + hash(i, k + 7) * CW, BENCH_BACK + hash(i, k) * 12, 2, 2);
      }
    }
    // the animator's chalk ticks on the bench edge: one per frame of travel
    g.font = `bold 12px ${CHALK}`;
    g.textAlign = 'center';
    for (let i = first; i <= last; i++) {
      if (i < 0 || column(s, i).tile === T.GAP) continue;
      const x = this.sx(i * CW - CW / 2, cam);
      g.strokeStyle = 'rgba(255,250,235,0.55)';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(x + 2, BENCH_FRONT + 4);
      g.lineTo(x + 2 + hash(i, 2) * 2, BENCH_FRONT + (i % 4 === 0 ? 22 : 12));
      g.stroke();
      if (i % 4 === 0) {
        g.fillStyle = 'rgba(255,250,235,0.6)';
        g.fillText(String(i).padStart(3, '0'), x + CW / 2, BENCH_FRONT + 24);
      }
    }
    g.textAlign = 'left';
    // under-bench shadow
    const gr = g.createLinearGradient(0, BENCH_BOTTOM, 0, H);
    gr.addColorStop(0, 'rgba(20,10,15,0.9)');
    gr.addColorStop(1, 'rgba(10,5,10,1)');
    g.fillStyle = gr;
    g.fillRect(0, BENCH_BOTTOM, W, H - BENCH_BOTTOM);
  }

  // ------------------------------------------------------------ hazards

  drawTrack(g, s, cam, now, stop, layer) {
    const first = Math.floor(cam) - 2;
    const last = Math.ceil(cam) + 9;
    const p = this.shotProgress(now);
    for (let i = Math.max(1, first); i <= last; i++) {
      const col = column(s, i);
      const cx = this.sx(i * CW, cam);
      const ph = phaseAt(col, s.step);
      const prevPh = phaseAt(col, s.step - 1);
      const nextPh = phaseAt(col, s.step + 1);
      const isNext = i === s.pos + 1;
      if (layer === 'back') {
        if (col.tile === T.PLATE) this.drawPlate(g, cx, i, stop);
        if (col.tile === T.VENT) this.drawVentBase(g, cx, i, ph, stop);
        if (col.tile === T.PRESS) this.drawPressRig(g, cx, i, ph, nextPh, stop);
        if (col.tile === T.WIRE) this.drawWirePosts(g, cx, i);
        if (col.item) this.drawItem(g, s, col, cx, i, stop);
        if (isNext && s.alive) this.drawNextMarker(g, cx, stop);
      } else {
        if (col.tile === T.PRESS) this.drawPress(g, cx, i, ph, prevPh, nextPh, p, stop);
        if (col.tile === T.WIRE) this.drawWire(g, cx, i, stop);
        if (col.tile === T.VENT) this.drawFlame(g, cx, i, ph, nextPh, stop);
      }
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
      contact(g, x, FY, 14, 0.35);
      g.beginPath();
      g.rect(x - 6, FY - 70, 12, 70);
      clayFill(g, this.tex, x, FY - 35, 6, 35, '#7a4b30', { wet: 0, texAlpha: 0.15, seed: i * 2 + side, light: this.L.key });
      // toggle handle on top
      lump(g, this.tex, x, FY - 76, 9, 7, '#b88a5a', i + side, 0, { wet: 0, light: this.L.key });
    }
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
      g.fillStyle = on ? (k === 2 ? '#ff5a4a' : '#ffe27a') : 'rgba(30,20,20,0.45)';
      g.beginPath();
      g.arc(cx - 40, STRIP + 70 + k * 14, on ? 5 : 3.5, 0, TAU);
      g.fill();
    }
    // warning chalk on the bench when it will be DOWN next frame
    if (nextPh === 2) {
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
    g.globalAlpha = 0.35;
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
    contact(g, cx, FY, 40 + near * 10, 0.15 + near * 0.35);
    if (ph === 2 && p < 1) {
      g.fillStyle = 'rgba(255,255,255,0.5)';
      for (let k = 0; k < 6; k++) g.fillRect(cx - 50 + k * 20, y - 2 - hash(stop, k) * 8, 8, 2);
    }
  }

  drawVentBase(g, cx, i, ph, stop) {
    const y = BENCH_BACK + 2;
    g.fillStyle = '#3b3236';
    g.fillRect(cx - 40, y, 80, BENCH_FRONT - y);
    g.fillStyle = ph === 2 ? '#ffb347' : ph === 1 ? '#c2552a' : '#1d1719';
    for (let k = 0; k < 7; k++) g.fillRect(cx - 34 + k * 10, y + 4, 5, BENCH_FRONT - y - 8);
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
    if (nextPh === 2 && ph !== 2) {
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
      g.fillStyle = g.createPattern(this.tex, 'repeat');
      g.fillRect(cx - 60, FY - 220, 120, 220);
      g.restore();
    });
  }

  drawItem(g, s, col, cx, i, stop) {
    const bob = (stop >> 1) % 2;
    if (col.item === 'drop') {
      const y = FY - 16 - bob * 2 + (col.tile === T.PLATE ? -8 : 0);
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
    } else if (col.item === 'scrap') {
      const y = FY - 10 - bob;
      contact(g, cx, FY - 1, 18, 0.3);
      const c = this.clayColor({ heat: 10 });
      for (let k = 0; k < 3; k++) {
        lump(g, this.tex, cx - 8 + k * 8, y - k * 4, 9, 7, c, i * 5 + k, stop >> 2, { wet: 0.5, light: this.L.key, amt: 0.12 });
      }
    }
  }

  // ------------------------------------------------------------ Slip

  drawPlayer(g, s, cam, now, stop, L) {
    const p = this.shotProgress(now);
    const e = p < 1 ? (p < 0.34 ? 0.3 : p < 0.67 ? 0.7 : 0.95) : 1;
    let h = lerp(this.prevH, this.airH, e);
    if (this.airH > 0 && this.prevH === 0) h = this.airH * [0.45, 0.85, 1][Math.min(2, Math.floor(p * 3))];
    const mass = Math.max(s.mass, 0.6);
    const R = 20 + mass * 3.6;
    const color = this.clayColor(s);
    const wet = clamp(1 - s.heat / 70, 0, 1);
    const dead = !s.alive;
    let form = s.form;
    let [bx, by] = BASE[form];

    // squash-and-stretch keyframes, 12 per second
    if (this.morph) {
      const k = Math.floor((q24(now) - this.morph.t0) * 12);
      const seq = MORPHS[this.morph.key];
      if (k >= 0 && seq && k < seq.length) {
        const [mx, my] = seq[k];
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
      const b = ((stop >> 2) % 2) * 0.03;
      bx *= 1 + b;
      by *= 1 - b;
    }

    const hurt = now - this.hurtT < 0.25 && (stop % 2 === 0);
    const x = PX;
    const groundY = FY - 2;
    const rx = R * bx;
    const ry = R * by;

    // a fall drops Slip into the slot for a beat, then the animator's hand puts it back
    let sink = 0;
    if (s.last && s.last.some((ev) => ev.k === 'fall')) {
      const k = Math.floor((q24(now) - this.shotT0) * 12);
      sink = [30, 60, 40, 10, 0][clamp(k, 0, 4)] || 0;
    }

    contact(g, x, groundY + 2, Math.max(rx * 1.15, 26) * (1 - Math.min(h, 160) / 300), 0.45 * (1 - h / 260));

    const rim = [hex(L.rim), 0.22 + s.heat / 300, [-0.9, -0.2]];
    const seed = 17;
    const boil = stop >> 1;

    if (dead && this.firedT !== null) {
      // fired solid: a glossy, glazed little statue
      this.drawFired(g, s, x, groundY, R, now);
      return;
    }
    if (dead) {
      // crumbled: a heap of crumbs
      for (let k = 0; k < 7; k++) {
        lump(g, this.tex, x - 30 + k * 10, groundY - 6 - (k % 3) * 5, 8, 6, color, k + 3, 0, { wet: 0, light: L.key });
      }
      return;
    }

    if (form === 'spring' || (this.morph && this.morph.key === 'takeoff')) {
      this.drawCoil(g, x, groundY - h + sink, R, by, color, wet, rim, boil, L, hurt);
    } else {
      const cy = groundY - ry + sink;
      lumpPath(g, x, cy, rx, ry, seed, boil, 0.045);
      clayFill(g, this.tex, x, cy, rx, ry, hurt ? mix(color, '#ff6a5a', 0.5) : color, {
        wet,
        rim,
        seed,
        light: L.key,
        texAlpha: 0.24,
      });
      this.drawMarks(g, s, x, cy, rx, ry);
      this.drawFace(g, s, x + rx * 0.42, cy - ry * (form === 'flat' ? 0.05 : 0.18), R, form, stop);
    }
  }

  drawCoil(g, x, baseY, R, stretch, color, wet, rim, boil, L, hurt) {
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
      g.strokeStyle = rgb(shade(c, -0.35));
      g.lineWidth = rope * 1.6;
      g.beginPath();
      g.ellipse(x, yy, w, rope * 0.9, 0, Math.PI, TAU);
      g.stroke();
      lumpPath(g, x, yy + rope * 0.25, w + rope * 0.4, rope * 0.95, 30 + k, boil, 0.06);
      clayFill(g, this.tex, x, yy + rope * 0.25, w + rope * 0.4, rope * 0.95, c, { wet, rim, seed: 30 + k, light: L.key });
    }
    const top = baseY - rope - rings * gap - R * 0.25;
    lumpPath(g, x, top, R * 0.62, R * 0.55, 61, boil, 0.05);
    clayFill(g, this.tex, x, top, R * 0.62, R * 0.55, c, { wet, rim, seed: 61, light: L.key });
    this.drawFace(g, { heat: 0 }, x + R * 0.28, top - 2, R * 0.75, 'spring', 0);
  }

  drawMarks(g, s, x, cy, rx, ry) {
    // stamps you've taken leave a spiral imprint; heat leaves cracks
    g.save();
    lumpPath(g, x, cy, rx, ry, 17, 0, 0.04);
    g.clip();
    if (s.stamps > 0) {
      g.strokeStyle = 'rgba(70,30,20,0.35)';
      g.lineWidth = 1.5;
      g.beginPath();
      for (let a = 0; a < TAU * 2; a += 0.25) {
        const r = 1 + a * 1.8;
        const xx = x - rx * 0.35 + Math.cos(a) * r;
        const yy = cy + ry * 0.1 + Math.sin(a) * r * 0.6;
        a === 0 ? g.moveTo(xx, yy) : g.lineTo(xx, yy);
      }
      g.stroke();
    }
    const cracks = Math.max(0, Math.floor((s.heat - 60) / 10)) + s.cracks;
    if (cracks > 0) {
      const r = makeRng(99);
      g.strokeStyle = 'rgba(70,45,35,0.7)';
      g.lineWidth = 1.4;
      for (let k = 0; k < Math.min(cracks, 9); k++) {
        let px = x + (r() - 0.5) * rx * 1.4;
        let py = cy - ry * 0.9 + r() * ry * 0.5;
        g.beginPath();
        g.moveTo(px, py);
        for (let j = 0; j < 4; j++) {
          px += (r() - 0.5) * 12;
          py += 5 + r() * 8;
          g.lineTo(px, py);
        }
        g.stroke();
      }
    }
    g.restore();
  }

  drawFace(g, s, x, y, R, form, stop) {
    const blink = hash(stop >> 2, 77) > 0.93;
    const worried = s.heat >= 75;
    const sz = R * 0.13;
    const gap = R * 0.32;
    for (const k of [-1, 1]) {
      const ex = x + k * gap * 0.55;
      const ey = y + (k === 1 ? -1 : 0);
      if (blink) {
        g.strokeStyle = '#2a1714';
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(ex - sz, ey);
        g.lineTo(ex + sz, ey);
        g.stroke();
      } else {
        g.fillStyle = '#fffaf0';
        g.beginPath();
        g.ellipse(ex, ey, sz * 1.25, sz * (form === 'flat' ? 1.0 : 1.45), 0, 0, TAU);
        g.fill();
        g.fillStyle = '#21130f';
        g.beginPath();
        g.arc(ex + sz * 0.35, ey + sz * 0.1, sz * 0.75, 0, TAU);
        g.fill();
        g.fillStyle = '#fff';
        g.fillRect(ex + sz * 0.5, ey - sz * 0.35, 2, 2);
      }
      if (worried) {
        g.strokeStyle = '#3a2018';
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(ex - sz * 1.2, ey - sz * 1.9 + (k === 1 ? 2 : -2));
        g.lineTo(ex + sz * 1.2, ey - sz * 1.9 + (k === 1 ? -2 : 2));
        g.stroke();
      }
    }
  }

  drawFired(g, s, x, groundY, R, now) {
    // glaze pours over Slip a stop at a time
    const k = clamp(Math.floor((now - this.firedT) * 8), 0, 6);
    const cy = groundY - R * BASE[s.form === 'flat' ? 'flat' : 'ball'][1];
    const rx = R * BASE[s.form === 'flat' ? 'flat' : 'ball'][0];
    const ry = R * BASE[s.form === 'flat' ? 'flat' : 'ball'][1];
    lumpPath(g, x, cy, rx, ry, 17, 0, 0.045);
    clayFill(g, this.tex, x, cy, rx, ry, mix('#eee3d2', '#2f8f88', k / 6), { wet: k / 6, light: this.L.key, texAlpha: 0.12 });
    this.drawFace(g, { heat: 100 }, x + rx * 0.42, cy - ry * 0.18, R, s.form, 0);
  }

  // ------------------------------------------------------------ fx

  drawParticles(g, cam, now) {
    const tq = q24(now);
    this.parts = this.parts.filter((pt) => tq - pt.t0 < pt.life);
    for (const pt of this.parts) {
      const t = Math.floor((tq - pt.t0) * 12) / 12; // stepped, like stop motion
      if (t < 0) continue;
      const x = this.sx(pt.wx + pt.vx * t, cam);
      const y = pt.y + pt.vy * t + 0.5 * pt.g * t * t;
      const life = 1 - t / pt.life;
      if (y > H) continue;
      if (pt.kind === 'steam') {
        g.fillStyle = `rgba(255,255,255,${(0.35 * life).toFixed(2)})`;
        lumpPath(g, x, y, pt.size * (1.5 + t * 3), pt.size * (1.2 + t * 2), pt.seed, 0, 0.15);
        g.fill();
      } else if (pt.kind === 'ember') {
        g.fillStyle = `rgba(255,${(160 + life * 80) | 0},60,${life.toFixed(2)})`;
        g.fillRect(x, y, pt.size * 0.6, pt.size * 0.6);
      } else if (pt.kind === 'splash') {
        g.fillStyle = `rgba(140,215,255,${life.toFixed(2)})`;
        g.beginPath();
        g.arc(x, y, pt.size * 0.6, 0, TAU);
        g.fill();
      } else {
        g.fillStyle = typeof pt.color === 'string' ? pt.color : rgb(pt.color);
        lumpPath(g, x, Math.min(y, FY), pt.size, pt.size * 0.8, pt.seed, 0, 0.2);
        g.fill();
      }
    }
  }

  drawPops(g, cam, now) {
    this.pops = this.pops.filter((p) => now - p.t0 < 1.2);
    g.textAlign = 'center';
    for (const p of this.pops) {
      const t = Math.floor((now - p.t0) * 12) / 12;
      const x = this.sx(p.wx, cam);
      const y = p.y - t * 40;
      const a = clamp(1.4 - t * 1.4, 0, 1);
      clayText(g, p.text, x, y, 18, p.color, a);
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
    const f = hash(stop, 31) - 0.5;
    g.fillStyle = f > 0 ? `rgba(255,250,235,${(f * 0.05).toFixed(3)})` : `rgba(0,0,0,${(-f * 0.06).toFixed(3)})`;
    g.fillRect(0, 0, W, H);
    // grain
    g.save();
    g.globalAlpha = 0.6;
    g.fillStyle = g.createPattern(this.grain[stop % this.grain.length], 'repeat');
    g.fillRect(0, 0, W, H);
    g.restore();
    // shutter: one dark frame, then a soft flash
    const dt = now - this.flashT;
    if (dt >= 0 && dt < 0.045) {
      g.fillStyle = 'rgba(10,5,10,0.35)';
      g.fillRect(0, 0, W, H);
    } else if (dt >= 0.045 && dt < 0.2) {
      g.fillStyle = `rgba(255,252,240,${(0.16 * (1 - (dt - 0.045) / 0.155)).toFixed(3)})`;
      g.fillRect(0, 0, W, H);
    }
    if (now - this.hurtT < 0.12) {
      g.fillStyle = 'rgba(255,60,40,0.12)';
      g.fillRect(0, 0, W, H);
    }
  }

  drawStrips(g, s, now, stop) {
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
    g.fillText(`KILNFRAME  ◆  REEL ${reel}  ◆  FRAME ${String(s.step).padStart(4, '0')}`, W / 2, 16);
    g.fillText(`${(s.step / 12).toFixed(1)}s OF FOOTAGE AT 12 FPS`, W / 2, H - 8);
    g.textAlign = 'left';
  }

  // ------------------------------------------------------------ hud

  drawHud(g, s, now, stop, ui) {
    g.fillStyle = 'rgba(20,12,16,0.45)';
    roundRect(g, 16, 32, 190, s.clean > 0 ? 100 : 74, 10);
    // score in chunky clay numerals
    clayText(g, String(s.score).padStart(6, '0'), 30, 66, 34, '#fff1d6', 1, 'left');
    // mass: little pellets of clay
    for (let k = 0; k < MAX_MASS; k++) {
      const x = 42 + k * 22;
      const filled = k < s.mass;
      if (filled) lump(g, this.tex, x, 88, 8, 7, this.clayColor(s), 200 + k, stop >> 2, { wet: 0.3, light: [0.5, -0.8] });
      else {
        g.strokeStyle = 'rgba(255,240,220,0.4)';
        g.lineWidth = 1.5;
        g.beginPath();
        g.ellipse(x, 88, 7, 6, 0, 0, TAU);
        g.stroke();
      }
    }
    const cm = comboMult(s.clean);
    if (cm > 1) {
      const pulse = (stop >> 1) % 2 ? 1 : 0.85;
      clayText(g, `STREAK x${cm}`, 30, 120, 17, '#9fe8d8', pulse, 'left');
    } else if (s.clean > 0) {
      g.fillStyle = 'rgba(255,240,220,0.55)';
      g.font = `bold 12px ${ROUND}`;
      g.fillText(`clean frames ${s.clean % 8}/8`, 32, 118);
    }

    this.drawCones(g, s, stop);
    this.drawShutter(g, ui.shutter, ui.waiting, stop);

    if (s.step < 24 && ui.hints) {
      g.textAlign = 'center';
      g.font = `bold 14px ${ROUND}`;
      g.fillStyle = 'rgba(255,245,225,0.85)';
      g.fillText(ui.hints, W / 2, H - 36);
      g.textAlign = 'left';
    }
  }

  drawCones(g, s, stop) {
    // pyrometric witness cones, the way potters read a kiln: each one slumps
    // over when the heat passes its mark (leather-hard, bone-dry, fired)
    const x0 = W - 150;
    const y0 = 100;
    g.fillStyle = 'rgba(20,12,16,0.45)';
    roundRect(g, x0 - 16, 32, 146, 96, 10);
    g.beginPath();
    g.ellipse(x0 + 50, y0 + 4, 58, 9, 0, 0, TAU);
    clayFill(g, this.tex, x0 + 50, y0 + 4, 58, 9, '#b49274', { wet: 0, texAlpha: 0.2, seed: 3 });
    const marks = [40, 75, 100];
    marks.forEach((m, k) => {
      const bend = clamp((s.heat - (m - 22)) / 22, 0, 1);
      const cx = x0 + 14 + k * 36;
      g.save();
      g.translate(cx, y0);
      g.rotate(bend * 1.25);
      g.beginPath();
      g.moveTo(-8, 0);
      g.quadraticCurveTo(-4 + bend * 6, -24, 2 + bend * 8, -42 + bend * 6);
      g.lineTo(8, 0);
      g.closePath();
      const col = ['#e9d38c', '#f0a860', '#e2604a'][k];
      clayFill(g, this.tex, 0, -20, 8, 20, col, { wet: 0.1, seed: k + 1, light: [0.5, -0.8], texAlpha: 0.15 });
      g.restore();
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

  drawShutter(g, frac, waiting, stop) {
    const cx = W / 2;
    const cy = 64;
    const R = 24;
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
    if (t > 2.2) {
      this.banner = null;
      return;
    }
    const k = Math.floor(t * 12);
    const y = 190 + (k < 3 ? (3 - k) * -20 : 0);
    g.save();
    g.translate(W / 2, y);
    g.rotate(-0.03);
    g.fillStyle = 'rgba(20,14,16,0.85)';
    roundRect(g, -170, -38, 340, 76, 8);
    g.textAlign = 'center';
    clayText(g, this.banner.text, 0, 4, 32, '#f0b44a', 1, 'center');
    g.font = `16px ${CHALK}`;
    g.fillStyle = '#efe6d6';
    g.fillText(this.banner.sub, 0, 28);
    g.restore();
    g.textAlign = 'left';
  }

  // ------------------------------------------------------------ slates

  slate(g, now, stop, x, y, w, h, clapT) {
    // a clay clapperboard. The clapper stick snaps shut in three stop frames.
    g.save();
    g.translate(x, y);
    g.rotate(-0.012);
    g.fillStyle = 'rgba(0,0,0,0.35)';
    roundRect(g, 8, 12, w, h, 10);
    g.beginPath();
    g.rect(0, 0, w, h);
    clayFill(g, this.tex, w / 2, h / 2, w / 2, h / 2, '#2c3230', { wet: 0, texAlpha: 0.12, seed: 5, light: [0.5, -0.8] });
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

  drawTitle(g, now, stop, ui) {
    g.fillStyle = 'rgba(15,10,14,0.35)';
    g.fillRect(0, STRIP, W, H - STRIP * 2);
    const x = 140;
    const y = 74;
    const w = 680;
    const h = 380;
    this.slate(g, now, stop, x, y, w, h, ui.clapT ?? -10);
    g.save();
    g.translate(x, y);
    g.rotate(-0.012);
    g.textAlign = 'center';
    clayText(g, 'KILNFRAME', w / 2, 76, 58, '#f0a860', 1, 'center');
    g.font = `18px ${CHALK}`;
    g.fillStyle = '#efe6d6';
    g.fillText('a stop-motion clay runner', w / 2, 106);
    g.textAlign = 'left';
    g.font = `15px ${CHALK}`;
    g.fillStyle = 'rgba(239,230,214,0.92)';
    const lines = [
      'The world moves one frame each time you pick a shape.',
      'Dawdle and the shutter fires anyway.',
      '',
      '●  BALL     roll on and grab water drops',
      '▼  FLAT     slide under wires, bridge a gap, get stamped by a press',
      '▲  SPRING   leap two frames over gaps, plates and flames',
      '',
      'The kiln is on. Heat hardens Slip and multiplies your score,',
      'but bone-dry clay cracks when it changes shape. At 100, you are fired.',
    ];
    lines.forEach((l, i) => g.fillText(l, 44, 146 + i * 21));
    g.strokeStyle = 'rgba(239,230,214,0.35)';
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(30, h - 62);
    g.lineTo(w - 30, h - 62);
    g.stroke();
    g.font = `bold 14px ${MONO}`;
    g.fillStyle = '#f0b44a';
    g.fillText(`SCENE 1    TAKE ${ui.take}    BEST ${String(ui.best).padStart(6, '0')}`, 44, h - 36);
    g.textAlign = 'right';
    const blink = (stop >> 3) % 2 === 0;
    g.fillStyle = blink ? '#ffffff' : 'rgba(255,255,255,0.55)';
    g.font = `bold 15px ${ROUND}`;
    g.fillText(ui.touch ? 'tap a shape to roll' : 'press a shape key to roll', w - 44, h - 36);
    g.restore();
    g.textAlign = 'left';
  }

  drawOver(g, s, now, stop, ui) {
    const t = now - (this.overT ?? now);
    if (t < 0.7) return;
    g.fillStyle = 'rgba(15,10,14,0.45)';
    g.fillRect(0, STRIP, W, H - STRIP * 2);
    const x = 200;
    const y = 96;
    const w = 560;
    const h = 330;
    this.slate(g, now, stop, x, y, w, h, (this.overT ?? now) + 0.7);
    g.save();
    g.translate(x, y);
    g.rotate(-0.012);
    g.textAlign = 'center';
    clayText(g, 'CUT!', w / 2, 66, 54, '#ff7a5a', 1, 'center');
    g.font = `18px ${CHALK}`;
    g.fillStyle = '#efe6d6';
    g.fillText(
      s.cause === 'fired' ? 'Slip was fired solid in the kiln.' : 'Slip crumbled. Not enough clay left.',
      w / 2,
      98,
    );
    clayText(g, String(s.score).padStart(6, '0'), w / 2, 156, 44, '#fff1d6', 1, 'center');
    g.font = `bold 14px ${MONO}`;
    g.fillStyle = ui.newBest ? '#9fe8d8' : '#f0b44a';
    g.fillText(ui.newBest ? '★ NEW BEST TAKE ★' : `BEST ${String(ui.best).padStart(6, '0')}`, w / 2, 184);
    g.font = `15px ${CHALK}`;
    g.fillStyle = 'rgba(239,230,214,0.9)';
    g.fillText(
      `${s.step} frames  ·  ${(s.step / 12).toFixed(1)}s of footage  ·  reel ${reelOf(s.step)}`,
      w / 2,
      222,
    );
    g.fillText(`stamps ${s.stamps}  ·  best streak x${s.bestCombo}  ·  cracks ${s.cracks}`, w / 2, 246);
    if (t > 1.3) {
      const blink = (stop >> 3) % 2 === 0;
      g.fillStyle = blink ? '#ffffff' : 'rgba(255,255,255,0.55)';
      g.font = `bold 15px ${ROUND}`;
      g.fillText(`Take ${ui.take + 1}: ${ui.touch ? 'tap a shape' : 'press a shape key'}`, w / 2, h - 34);
    }
    g.restore();
    g.textAlign = 'left';
  }

  drawPaused(g) {
    g.fillStyle = 'rgba(15,10,14,0.55)';
    g.fillRect(0, STRIP, W, H - STRIP * 2);
    g.textAlign = 'center';
    clayText(g, 'PAUSED', W / 2, H / 2, 44, '#f0b44a', 1, 'center');
    g.font = `16px ${CHALK}`;
    g.fillStyle = '#efe6d6';
    g.fillText('pick a shape to keep shooting', W / 2, H / 2 + 34);
    g.textAlign = 'left';
  }
}

// ------------------------------------------------------------------ utils

function q24(t) {
  return Math.floor(t * 24) / 24;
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
function clayText(g, text, x, y, size, color, alpha = 1, align) {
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
