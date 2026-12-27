// Procedural textures and pre-rendered parallax layers. Built once at start-up
// so each frame only blits them. Nothing here is an image file: every pot,
// tool and fingerprint is drawn with canvas paths.

import { makeRng, TAU } from './rng.js';

let factory = (w, h) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
};
export const setCanvasFactory = (f) => (factory = f);
export const makeCanvas = (w, h) => factory(w, h);

// Patterns are made once per drawing context and texture, then reused:
// making one every frame copies the whole texture each time.
const patterns = new WeakMap();
export function patternOf(g, tex) {
  let m = patterns.get(g);
  if (!m) patterns.set(g, (m = new Map()));
  let p = m.get(tex);
  if (!p) m.set(tex, (p = g.createPattern(tex, 'repeat')));
  return p;
}

// ------------------------------------------------------------------ colour

export function hex(c) {
  const n = parseInt(c.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export function rgb([r, g, b], a = 1) {
  return a >= 1
    ? `rgb(${r | 0},${g | 0},${b | 0})`
    : `rgba(${r | 0},${g | 0},${b | 0},${a.toFixed(3)})`;
}
export function mix(a, b, t) {
  const A = typeof a === 'string' ? hex(a) : a;
  const B = typeof b === 'string' ? hex(b) : b;
  return [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t];
}
export function shade(c, k) {
  const A = typeof c === 'string' ? hex(c) : c;
  return k >= 0 ? mix(A, [255, 250, 240], k) : mix(A, [30, 18, 30], -k);
}
// sample a list of [stop, '#hex'] pairs
export function ramp(stops, v) {
  if (v <= stops[0][0]) return hex(stops[0][1]);
  for (let i = 1; i < stops.length; i++) {
    if (v <= stops[i][0]) {
      const [a, ca] = stops[i - 1];
      const [b, cb] = stops[i];
      return mix(ca, cb, (v - a) / (b - a));
    }
  }
  return hex(stops[stops.length - 1][1]);
}

// ------------------------------------------------------------------ fingerprints

// A tile of thumbprint whorls: dark grooves with a light ridge just above each,
// so it reads as pressed-in when laid over any clay colour.
export function fingerprintTile(size = 220, seed = 9) {
  const c = makeCanvas(size, size);
  const g = c.getContext('2d');
  const r = makeRng(seed);
  const prints = 5;
  for (let p = 0; p < prints; p++) {
    const cx = r() * size;
    const cy = r() * size;
    const rot = r() * TAU;
    const rings = 7 + r.int(6);
    for (const [dx, dy] of [[0, 0], [size, 0], [-size, 0], [0, size], [0, -size]]) {
      g.save();
      g.translate(cx + dx, cy + dy);
      g.rotate(rot);
      for (let i = 1; i <= rings; i++) {
        const rx = i * 4.2;
        const ry = i * 3.1;
        const start = r() * 0.8;
        const end = TAU - r() * 1.6;
        g.beginPath();
        for (let a = start; a < end; a += 0.12) {
          const wob = 1 + Math.sin(a * 3 + i) * 0.04;
          const x = Math.cos(a) * rx * wob;
          const y = Math.sin(a) * ry * wob;
          if (a === start) g.moveTo(x, y);
          else g.lineTo(x, y);
        }
        g.lineWidth = 1.3;
        g.strokeStyle = 'rgba(40,20,10,0.55)';
        g.stroke();
        g.translate(0, -1);
        g.strokeStyle = 'rgba(255,245,230,0.35)';
        g.lineWidth = 0.9;
        g.stroke();
        g.translate(0, 1);
      }
      g.restore();
    }
  }
  // tool scratches and grit
  for (let i = 0; i < 260; i++) {
    g.fillStyle = r() < 0.5 ? 'rgba(40,20,10,0.25)' : 'rgba(255,250,240,0.25)';
    g.fillRect(r() * size, r() * size, 1 + r() * 1.5, 1 + r() * 1.5);
  }
  // pores and speckle: the grog in hand-worked terracotta, round little pits
  // with a lit lower lip, as in a close-up of real clay
  for (let i = 0; i < 420; i++) {
    const x = r() * size;
    const y = r() * size;
    const rr = 0.5 + r() * r() * 1.8;
    g.fillStyle = `rgba(55,25,12,${(0.25 + r() * 0.3).toFixed(2)})`;
    g.beginPath();
    g.arc(x, y, rr, 0, TAU);
    g.fill();
    if (rr > 1) {
      g.fillStyle = 'rgba(255,235,210,0.3)';
      g.beginPath();
      g.arc(x + rr * 0.3, y + rr * 0.45, rr * 0.55, 0, Math.PI);
      g.fill();
    }
  }
  return c;
}

// Film grain: a few noisy tiles cycled per stop-motion frame.
export function grainTiles(n = 4, size = 160) {
  const out = [];
  for (let k = 0; k < n; k++) {
    const c = makeCanvas(size, size);
    const g = c.getContext('2d');
    const r = makeRng(100 + k);
    for (let i = 0; i < 900; i++) {
      const v = r() < 0.5 ? 0 : 255;
      g.fillStyle = `rgba(${v},${v},${v},${0.05 + r() * 0.08})`;
      g.fillRect(r() * size, r() * size, 1, 1 + (r() < 0.1 ? 2 : 0));
    }
    out.push(c);
  }
  return out;
}

// ------------------------------------------------------------------ clay helpers

// Lumpy closed outline around an ellipse. `seed` fixes the lumps; `boil`
// re-rolls them slightly per stop frame, the way hand-moved clay never quite
// sits the same twice.
export function lumpPath(g, cx, cy, rx, ry, seed, boil = 0, amt = 0.05) {
  const n = 22;
  const r = makeRng(seed * 977 + boil * 131);
  const k1 = r() * TAU;
  const k2 = r() * TAU;
  g.beginPath();
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    const w = 1 + amt * (Math.sin(a * 3 + k1) * 0.6 + Math.sin(a * 5 + k2) * 0.4 + (r() - 0.5) * 0.5);
    pts.push([cx + Math.cos(a) * rx * w, cy + Math.sin(a) * ry * w]);
  }
  for (let i = 0; i < n; i++) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[(i + 1) % n];
    const mx = (x0 + x1) / 2;
    const my = (y0 + y1) / 2;
    if (i === 0) g.moveTo(mx, my);
    else g.quadraticCurveTo(x0, y0, mx, my);
  }
  const [x0, y0] = pts[0];
  const [x1, y1] = pts[1];
  g.quadraticCurveTo(x0, y0, (x0 + x1) / 2, (y0 + y1) / 2);
  g.closePath();
}

// Fill the current path as a lit lump of clay: base colour, key light from
// `light` (unit vector pointing at the light), soft core shadow, fingerprint
// texture, rim and an optional wet glint.
export function clayFill(g, tex, cx, cy, rx, ry, color, opts = {}) {
  const {
    light = [0.55, -0.75],
    wet = 0.4,
    texAlpha = 0.22,
    seed = 1,
    rim = null,
    bounce = null, // colour bouncing up off the bench
    dry = 0, // 0..1 crackle of bone-dry clay
    gloss = 0, // 0..1 glaze coat
    sss = 0, // 0..1 warm glow through soft, wet clay at the edges
  } = opts;
  const base = typeof color === 'string' ? hex(color) : color;
  g.save();
  g.fillStyle = rgb(base);
  g.fill();
  g.clip();
  // core shadow on the side away from the light
  const sx = cx - light[0] * rx * 0.9;
  const sy = cy - light[1] * ry * 0.9;
  let gr = g.createRadialGradient(sx, sy, 0, sx, sy, Math.max(rx, ry) * 1.6);
  gr.addColorStop(0, rgb(shade(base, -0.45), 0.85));
  gr.addColorStop(0.6, rgb(shade(base, -0.15), 0.25));
  gr.addColorStop(1, rgb(base, 0));
  g.fillStyle = gr;
  g.fillRect(cx - rx * 2, cy - ry * 2, rx * 4, ry * 4);
  // key light
  const lx = cx + light[0] * rx * 0.45;
  const ly = cy + light[1] * ry * 0.45;
  gr = g.createRadialGradient(lx, ly, 0, lx, ly, Math.max(rx, ry) * 1.1);
  gr.addColorStop(0, rgb(shade(base, 0.42), 0.9));
  gr.addColorStop(0.5, rgb(shade(base, 0.12), 0.35));
  gr.addColorStop(1, rgb(base, 0));
  g.fillStyle = gr;
  g.fillRect(cx - rx * 2, cy - ry * 2, rx * 4, ry * 4);
  // form shadow: the underside turns away from the light and darkens, and the
  // silhouette darkens a touch as it turns away from the camera, so every lump
  // reads round and solid rather than cut out of card
  const R = Math.max(rx, ry);
  gr = g.createLinearGradient(0, cy - ry * 0.1, 0, cy + ry * 1.05);
  gr.addColorStop(0, rgb(shade(base, -0.5), 0));
  gr.addColorStop(1, rgb(shade(base, -0.55), 0.42));
  g.fillStyle = gr;
  g.fillRect(cx - rx * 2, cy - ry * 0.1, rx * 4, ry * 1.2);
  if (R > 14) {
    gr = g.createRadialGradient(cx, cy, R * 0.78, cx, cy, R * 1.04);
    gr.addColorStop(0, rgb(shade(base, -0.5), 0));
    gr.addColorStop(1, rgb(shade(base, -0.5), 0.3));
    g.fillStyle = gr;
    g.fillRect(cx - rx * 2, cy - ry * 2, rx * 4, ry * 4);
  }
  // fingerprints
  if (tex && texAlpha > 0) {
    g.globalAlpha = texAlpha;
    const ox = ((seed * 53) % 200) - cx;
    const oy = ((seed * 31) % 200) - cy;
    g.translate(-ox, -oy);
    g.fillStyle = patternOf(g, tex);
    g.fillRect(cx + ox - rx * 1.2, cy + oy - ry * 1.2, rx * 2.4, ry * 2.4);
    g.translate(ox, oy);
    g.globalAlpha = 1;
  }
  // warm/cool rim from the second light
  if (rim) {
    const [rc, ra, rdir] = rim;
    const rxp = cx + rdir[0] * rx * 1.25;
    const ryp = cy + rdir[1] * ry * 1.25;
    gr = g.createRadialGradient(rxp, ryp, Math.max(rx, ry) * 0.6, rxp, ryp, Math.max(rx, ry) * 1.25);
    gr.addColorStop(0, rgb(rc, 0));
    gr.addColorStop(0.7, rgb(rc, ra));
    gr.addColorStop(1, rgb(rc, 0));
    g.globalCompositeOperation = 'lighter';
    g.fillStyle = gr;
    g.fillRect(cx - rx * 2, cy - ry * 2, rx * 4, ry * 4);
    g.globalCompositeOperation = 'source-over';
  }
  // light bouncing up off the bench into the underside
  if (bounce) {
    const by = cy + ry * 1.05;
    gr = g.createRadialGradient(cx, by, ry * 0.2, cx, by, Math.max(rx, ry) * 1.05);
    gr.addColorStop(0, rgb(bounce, 0.38));
    gr.addColorStop(1, rgb(bounce, 0));
    g.fillStyle = gr;
    g.fillRect(cx - rx * 2, cy - ry * 2, rx * 4, ry * 4);
    // occlusion right where it meets the bench
    gr = g.createLinearGradient(0, cy + ry * 0.55, 0, cy + ry * 1.05);
    gr.addColorStop(0, rgb(shade(base, -0.6), 0));
    gr.addColorStop(1, rgb(shade(base, -0.6), 0.5));
    g.fillStyle = gr;
    g.fillRect(cx - rx * 2, cy + ry * 0.55, rx * 4, ry * 0.6);
  }
  // soft clay glows warm where it's thin at the silhouette
  if (sss > 0.02) {
    gr = g.createRadialGradient(cx, cy, Math.max(rx, ry) * 0.72, cx, cy, Math.max(rx, ry) * 1.05);
    gr.addColorStop(0, 'rgba(255,120,70,0)');
    gr.addColorStop(1, `rgba(255,110,60,${(0.28 * sss).toFixed(3)})`);
    g.fillStyle = gr;
    g.globalCompositeOperation = 'lighter';
    g.fillRect(cx - rx * 2, cy - ry * 2, rx * 4, ry * 4);
    g.globalCompositeOperation = 'source-over';
  }
  // bone-dry crackle, darker grooves with a chalky lip
  if (dry > 0.02) {
    g.globalAlpha = dry;
    const t = crackleTile();
    const ox = (seed * 37) % 180;
    g.translate(-ox, 0);
    g.fillStyle = patternOf(g, t);
    g.fillRect(cx + ox - rx * 1.2, cy - ry * 1.2, rx * 2.4, ry * 2.4);
    g.translate(ox, 0);
    g.globalAlpha = 1;
  }
  // glaze: a glassy coat with the studio window reflected in it
  if (gloss > 0.02) {
    // tint with colour (not just alpha) so the coat reads as glassy teal, not grey
    g.globalCompositeOperation = 'color';
    g.fillStyle = `rgba(40,170,160,${(0.55 * gloss).toFixed(3)})`;
    g.fillRect(cx - rx * 2, cy - ry * 2, rx * 4, ry * 4);
    g.globalCompositeOperation = 'source-over';
    gr = g.createLinearGradient(cx, cy - ry, cx, cy + ry);
    gr.addColorStop(0, `rgba(160,245,235,${(0.22 * gloss).toFixed(3)})`);
    gr.addColorStop(1, `rgba(10,80,90,${(0.3 * gloss).toFixed(3)})`);
    g.fillStyle = gr;
    g.fillRect(cx - rx * 2, cy - ry * 2, rx * 4, ry * 4);
    const wx = cx + light[0] * rx * 0.35;
    const wy = cy + light[1] * ry * 0.5;
    if (ry > 12) {
      // the studio window caught in the glaze
      g.fillStyle = `rgba(255,255,255,${(0.7 * gloss).toFixed(3)})`;
      g.save();
      g.translate(wx, wy);
      g.rotate(-0.25);
      g.fillRect(-rx * 0.2, -ry * 0.16, rx * 0.17, ry * 0.3);
      g.fillRect(rx * 0.0, -ry * 0.16, rx * 0.17, ry * 0.3);
      g.restore();
    } else {
      g.fillStyle = `rgba(255,255,255,${(0.6 * gloss).toFixed(3)})`;
      g.beginPath();
      g.ellipse(wx, wy, rx * 0.25, ry * 0.18, -0.3, 0, TAU);
      g.fill();
    }
    gr = g.createRadialGradient(cx, cy, Math.max(rx, ry) * 0.8, cx, cy, Math.max(rx, ry) * 1.02);
    gr.addColorStop(0, 'rgba(255,255,255,0)');
    gr.addColorStop(1, `rgba(220,255,250,${(0.45 * gloss).toFixed(3)})`);
    g.fillStyle = gr;
    g.fillRect(cx - rx * 2, cy - ry * 2, rx * 4, ry * 4);
  }
  // wet glint: a broad soft sheen where the key light sits, then the sharp catch
  if (wet > 0.02) {
    if (R > 10) {
      const sx2 = cx + light[0] * rx * 0.38;
      const sy2 = cy + light[1] * ry * 0.48;
      gr = g.createRadialGradient(sx2, sy2, 0, sx2, sy2, R * 0.55);
      gr.addColorStop(0, `rgba(255,248,236,${(0.32 * wet).toFixed(3)})`);
      gr.addColorStop(1, 'rgba(255,248,236,0)');
      g.fillStyle = gr;
      g.fillRect(cx - rx * 2, cy - ry * 2, rx * 4, ry * 4);
    }
    g.fillStyle = `rgba(255,255,255,${(0.55 * wet).toFixed(3)})`;
    g.beginPath();
    g.ellipse(cx + light[0] * rx * 0.45, cy + light[1] * ry * 0.55, rx * 0.16, ry * 0.09, -0.5, 0, TAU);
    g.fill();
    g.beginPath();
    g.arc(cx + light[0] * rx * 0.2, cy + light[1] * ry * 0.7, Math.max(1.2, rx * 0.04), 0, TAU);
    g.fill();
  }
  g.restore();
  // soft edge line, never pure black
  g.lineWidth = 1.4;
  g.strokeStyle = rgb(shade(base, -0.55), 0.55);
  g.stroke();
}

export function lump(g, tex, cx, cy, rx, ry, color, seed, boil, opts = {}) {
  lumpPath(g, cx, cy, rx, ry, seed, boil, opts.amt ?? 0.05);
  clayFill(g, tex, cx, cy, rx, ry, color, { seed, ...opts });
}

// A tile of crackle for bone-dry clay: a net of fine fissures, each a dark
// groove with a pale, chalky lip. Built once, on first use.
let crackle = null;
export function crackleTile(size = 180) {
  if (crackle) return crackle;
  const c = makeCanvas(size, size);
  const g = c.getContext('2d');
  const r = makeRng(404);
  const seeds = Array.from({ length: 34 }, () => [r() * size, r() * size]);
  for (const [x0, y0] of seeds) {
    let x = x0;
    let y = y0;
    let a = r() * TAU;
    const n = 3 + r.int(4);
    const pts = [[x, y]];
    for (let k = 0; k < n; k++) {
      a += (r() - 0.5) * 1.4;
      x += Math.cos(a) * (6 + r() * 12);
      y += Math.sin(a) * (6 + r() * 12);
      pts.push([x, y]);
    }
    for (const [dx, dy] of [[0, 0], [size, 0], [-size, 0], [0, size], [0, -size]]) {
      g.beginPath();
      pts.forEach(([px, py], i) => (i ? g.lineTo(px + dx, py + dy) : g.moveTo(px + dx, py + dy)));
      g.strokeStyle = 'rgba(255,248,235,0.55)';
      g.lineWidth = 1.6;
      g.translate(0.6, 0.8);
      g.stroke();
      g.translate(-0.6, -0.8);
      g.strokeStyle = 'rgba(70,45,35,0.8)';
      g.lineWidth = 0.9;
      g.stroke();
    }
  }
  crackle = c;
  return c;
}

// A shadow cast across the bench, away from the key light. `h` is how tall
// the caster is; low key light makes long shadows.
export function castShadow(g, x, y, w, h, light, alpha = 0.3) {
  const len = h * (0.3 + Math.abs(light[0]) * 0.6);
  const dir = light[0] >= 0 ? -1 : 1;
  const rx = w * 0.9 + len * 0.5;
  g.save();
  g.translate(x + dir * len * 0.5, y);
  g.scale(1, 0.17);
  const gr = g.createRadialGradient(0, 0, 0, 0, 0, rx);
  gr.addColorStop(0, `rgba(45,25,35,${alpha})`);
  gr.addColorStop(0.55, `rgba(45,25,35,${(alpha * 0.55).toFixed(3)})`);
  gr.addColorStop(1, 'rgba(45,25,35,0)');
  g.fillStyle = gr;
  g.beginPath();
  g.arc(0, 0, rx, 0, TAU);
  g.fill();
  g.restore();
}

// One finished pot, for the ware board, the HUD shelf and the end slate.
export function firedPot(g, tex, x, base, h, w, color, glazed, seed) {
  const r = makeRng(seed);
  pot(g, tex, x, base, h, w, hex(color), r, glazed ? 'glazed' : 'bisque');
  if (glazed) {
    // a glaze run down the belly
    g.fillStyle = rgb(shade(hex(color), 0.35), 0.6);
    g.beginPath();
    g.ellipse(x - w * 0.12, base - h * 0.45, w * 0.06, h * 0.22, 0, 0, TAU);
    g.fill();
  }
}

// Soft contact shadow on the bench.
export function contact(g, cx, cy, rx, alpha = 0.35) {
  g.save();
  g.translate(cx, cy);
  g.scale(1, 0.22);
  const gr = g.createRadialGradient(0, 0, 0, 0, 0, rx);
  gr.addColorStop(0, `rgba(40,22,30,${alpha})`);
  gr.addColorStop(1, 'rgba(40,22,30,0)');
  g.fillStyle = gr;
  g.beginPath();
  g.arc(0, 0, rx, 0, TAU);
  g.fill();
  g.restore();
}

// One hand-made brick: a little uneven, its own shade, the top edge catching
// the light and the bottom edge in shadow, with a few grains in the fired clay.
function brick(g, x, y, w, h, color, r) {
  const dx = (r() - 0.5) * 1.2;
  const dy = (r() - 0.5) * 1;
  const bw = w + (r() - 0.5) * 1.5;
  const bh = h + (r() - 0.5) * 1;
  const c = shade(hex(color), (r() - 0.5) * 0.4);
  const gr = g.createLinearGradient(0, y + dy, 0, y + dy + bh);
  gr.addColorStop(0, rgb(shade(c, 0.12)));
  gr.addColorStop(1, rgb(shade(c, -0.18)));
  g.fillStyle = gr;
  g.beginPath();
  if (g.roundRect) g.roundRect(x + dx, y + dy, bw, bh, 2.2);
  else g.rect(x + dx, y + dy, bw, bh);
  g.fill();
  g.fillStyle = 'rgba(255,224,186,0.32)';
  g.fillRect(x + dx + 2, y + dy + 0.6, bw - 4, 1.4);
  g.fillStyle = 'rgba(40,12,6,0.35)';
  g.fillRect(x + dx + 2, y + dy + bh - 1.6, bw - 3, 1.6);
  g.fillRect(x + dx + bw - 1.4, y + dy + 2, 1.4, bh - 3);
  for (let i = 0; i < 4; i++) {
    g.fillStyle = r() < 0.5 ? 'rgba(60,20,10,0.3)' : 'rgba(255,210,170,0.25)';
    g.fillRect(x + dx + r() * bw, y + dy + r() * bh, 1.2, 1.2);
  }
}

// Rough fieldstone laid in courses between y0 and y1: uneven blocks in warm
// greys and buffs, each with a lit top edge, a shadowed underside and pale
// mortar between, the way the low walls in an old studio are built.
function stoneCourse(g, y0, y1, r) {
  g.fillStyle = '#8c7a66';
  g.fillRect(0, y0, WALL_W, y1 - y0);
  let y = y0 + 2;
  while (y < y1) {
    const rowH = 20 + r() * 12;
    let x = -r() * 30;
    while (x < WALL_W) {
      const w = 34 + r() * 46;
      const c = shade([176, 160, 138], (r() - 0.5) * 0.35);
      const warm = r() < 0.3 ? mix(c, [196, 150, 110], 0.4) : c;
      g.fillStyle = rgb(warm);
      g.beginPath();
      if (g.roundRect) g.roundRect(x + 1.5, y + 1.5, w - 3, rowH - 3, 5 + r() * 4);
      else g.rect(x + 1.5, y + 1.5, w - 3, rowH - 3);
      g.fill();
      const lit = g.createLinearGradient(0, y, 0, y + rowH);
      lit.addColorStop(0, 'rgba(255,240,215,0.35)');
      lit.addColorStop(0.35, 'rgba(255,240,215,0)');
      lit.addColorStop(1, 'rgba(40,24,14,0.38)');
      g.fillStyle = lit;
      g.fill();
      for (let i = 0; i < 5; i++) {
        g.fillStyle = r() < 0.5 ? 'rgba(60,40,24,0.25)' : 'rgba(255,250,235,0.2)';
        g.beginPath();
        g.arc(x + 4 + r() * (w - 8), y + 4 + r() * (rowH - 8), 0.8 + r() * 1.6, 0, TAU);
        g.fill();
      }
      x += w;
    }
    y += rowH;
  }
  // a shadow where the plaster wall meets the stone
  const sh = g.createLinearGradient(0, y0 - 6, 0, y0 + 8);
  sh.addColorStop(0, 'rgba(50,28,16,0)');
  sh.addColorStop(1, 'rgba(50,28,16,0.35)');
  g.fillStyle = sh;
  g.fillRect(0, y0 - 6, WALL_W, 14);
}

// A strand of ivy: a wandering stem with leaves in two greens. dir 1 hangs
// down from (x, y); dir -1 climbs up from it.
function ivy(g, x, y, len, r, dir) {
  let px = x;
  let py = y;
  g.lineCap = 'round';
  for (let t = 0; t < len; t += 8) {
    const nx = px + (r() - 0.5) * 7;
    const ny = py + dir * 8;
    g.strokeStyle = '#4a5a2c';
    g.lineWidth = 2.2;
    g.beginPath();
    g.moveTo(px, py);
    g.lineTo(nx, ny);
    g.stroke();
    px = nx;
    py = ny;
    // leaves in pairs more often than not, full and lit from above
    for (let lf = 0; lf < (r() < 0.6 ? 2 : 1); lf++) {
      const side = lf ? -1 : r() < 0.5 ? -1 : 1;
      const lx = px + side * (6 + r() * 5);
      const ly = py + (r() - 0.5) * 4;
      const sz = 6 + r() * 4.5 - (t / len) * 1.5;
      const lg = g.createLinearGradient(lx, ly - sz, lx, ly + sz);
      const base = r() < 0.5 ? [79, 122, 58] : [98, 143, 69];
      lg.addColorStop(0, rgb(shade(base, 0.25)));
      lg.addColorStop(1, rgb(shade(base, -0.3)));
      g.fillStyle = lg;
      g.beginPath();
      g.moveTo(px, py);
      g.quadraticCurveTo(lx - side * 1, ly - sz, lx + side * sz * 0.6, ly);
      g.quadraticCurveTo(lx, ly + sz * 0.9, px, py);
      g.fill();
      g.strokeStyle = 'rgba(200,230,150,0.35)';
      g.lineWidth = 0.8;
      g.beginPath();
      g.moveTo(px, py);
      g.lineTo(lx + side * sz * 0.4, ly);
      g.stroke();
    }
  }
}

// ------------------------------------------------------------------ layers

export const WALL_W = 1920;
export const WALL_H = 400;
// where the windows and kilns sit inside one repeat of the wall
export const WINDOWS = [{ x: 260, y: 40, w: 300, h: 210 }, { x: 1340, y: 40, w: 220, h: 210 }];
export const KILNS = [{ x: 760, y: 150, w: 210, h: 215 }];

// the studio's glazes: mostly blues, teals, sage and cream, with a warm one or two
const GLAZES = ['#3f6fa8', '#2f8f88', '#5b9a8b', '#e9dcc0', '#4b5fa0', '#7fae96', '#c8763c', '#e9b53c', '#c25b8a'];

function pot(g, tex, x, base, h, w, color, r, kind) {
  const neck = w * (0.35 + r() * 0.25);
  g.beginPath();
  g.moveTo(x - neck / 2, base - h);
  g.bezierCurveTo(x - w * 0.62, base - h * 0.75, x - w * 0.6, base - h * 0.1, x - w * 0.32, base);
  g.lineTo(x + w * 0.32, base);
  g.bezierCurveTo(x + w * 0.6, base - h * 0.1, x + w * 0.62, base - h * 0.75, x + neck / 2, base - h);
  g.closePath();
  const glazed = kind === 'glazed';
  g.save();
  clayFill(g, tex, x, base - h / 2, w / 2, h / 2, color, {
    wet: glazed ? 0.9 : 0.05,
    texAlpha: glazed ? 0.04 : 0.13,
    seed: (x | 0) + 3,
    light: [0.6, -0.6],
  });
  if (glazed && h > 14) {
    // the same outline again, to paint inside it
    g.beginPath();
    g.moveTo(x - neck / 2, base - h);
    g.bezierCurveTo(x - w * 0.62, base - h * 0.75, x - w * 0.6, base - h * 0.1, x - w * 0.32, base);
    g.lineTo(x + w * 0.32, base);
    g.bezierCurveTo(x + w * 0.6, base - h * 0.1, x + w * 0.62, base - h * 0.75, x + neck / 2, base - h);
    g.closePath();
    g.clip();
    // the glaze stops short of the foot: a strip of bare clay at the bottom
    const foot = base - h * (0.1 + r() * 0.06);
    g.fillStyle = 'rgb(196,140,96)';
    g.beginPath();
    g.moveTo(x - w, foot);
    for (let k = 0; k <= 8; k++) g.lineTo(x - w + (k * w * 2) / 8, foot + (k % 2 ? 1.5 : -0.5) + r() * 1.5);
    g.lineTo(x + w, base + 2);
    g.lineTo(x - w, base + 2);
    g.closePath();
    g.fill();
    // painted bands round the belly: a stripe, or a wave, in a contrasting colour
    const band = r();
    const bc = rgb(band < 0.5 ? shade(color, -0.45) : mix(color, [245, 232, 205], 0.7), 0.8);
    const by = base - h * (0.45 + r() * 0.15);
    g.strokeStyle = bc;
    g.lineWidth = Math.max(1.2, h * 0.05);
    g.beginPath();
    if (band < 0.4) {
      g.ellipse(x, by, w * 0.6, h * 0.04, 0, 0, Math.PI);
    } else {
      for (let k = 0; k <= 12; k++) {
        const xx = x - w * 0.55 + (k * w * 1.1) / 12;
        const yy = by + Math.sin(k * 1.3) * h * 0.04;
        k ? g.lineTo(xx, yy) : g.moveTo(xx, yy);
      }
    }
    g.stroke();
    if (r() < 0.5) {
      g.lineWidth = Math.max(0.8, h * 0.025);
      g.beginPath();
      g.ellipse(x, by - h * 0.1, w * 0.58, h * 0.035, 0, 0, Math.PI);
      g.stroke();
    }
    // a second glaze poured over the shoulder, running down in drips
    if (r() < 0.65) {
      const dc = r() < 0.5 ? [72, 120, 176] : r() < 0.5 ? [236, 228, 208] : [58, 150, 140];
      const top = base - h;
      const dg = g.createLinearGradient(0, top, 0, top + h * 0.5);
      dg.addColorStop(0, rgb(dc, 0.95));
      dg.addColorStop(1, rgb(shade(dc, -0.2), 0.9));
      g.fillStyle = dg;
      g.beginPath();
      g.moveTo(x - w, top);
      g.lineTo(x + w, top);
      const n = 5 + Math.floor(r() * 3);
      for (let k = n; k >= 0; k--) {
        const xx = x - w * 0.6 + (k * w * 1.2) / n;
        const len = h * (0.18 + r() * 0.22);
        g.lineTo(xx + (w * 0.6) / n, top + h * 0.16);
        g.quadraticCurveTo(xx + (w * 0.6) / n + 1.5, top + len, xx + (w * 0.3) / n, top + len + 2);
        g.quadraticCurveTo(xx - 1, top + len, xx, top + h * 0.16);
      }
      g.closePath();
      g.fill();
    }
    // the shine of wet glass, a long streak where the window catches it
    const sx = x + w * 0.18;
    const sg = g.createLinearGradient(sx - w * 0.06, 0, sx + w * 0.06, 0);
    sg.addColorStop(0, 'rgba(255,255,255,0)');
    sg.addColorStop(0.5, 'rgba(255,255,250,0.55)');
    sg.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = sg;
    g.fillRect(sx - w * 0.06, base - h * 0.85, w * 0.12, h * 0.5);
  }
  g.restore();
  // rim, with its open mouth dark inside and the lip catching the light
  g.fillStyle = rgb(shade(color, -0.5));
  g.beginPath();
  g.ellipse(x, base - h, neck / 2, 3, 0, 0, TAU);
  g.fill();
  g.fillStyle = 'rgba(20,10,6,0.7)';
  g.beginPath();
  g.ellipse(x, base - h + 0.6, neck / 2 - 1.5, 1.7, 0, 0, TAU);
  g.fill();
  g.strokeStyle = rgb(shade(color, 0.35), 0.8);
  g.lineWidth = 0.9;
  g.beginPath();
  g.ellipse(x, base - h, neck / 2, 3, 0, Math.PI * 0.05, Math.PI * 0.95);
  g.stroke();
}

// Acts IV and V dress the same wall as a different room: the glaze room
// (tiled walls, buckets of glaze, test tiles strung up to dry) and the
// gallery (whitewashed, framed work, plinths and picture lights).
export function themedWall(base, tex, theme) {
  const c = makeCanvas(base.width, base.height);
  const g = c.getContext('2d');
  g.drawImage(base, 0, 0);
  const r = makeRng(theme === 'glaze' ? 301 : 503);
  const k = KILNS[0];
  const inKiln = (x, w) => x + w > k.x - 10 && x < k.x + k.w + 10;
  if (theme === 'glaze') {
    // a wash of cool tile-green over the plaster (not the windows)
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = 'rgba(120,170,160,0.22)';
    g.fillRect(0, 0, WALL_W, WALL_H);
    g.globalCompositeOperation = 'source-over';
    // glazed wall tiles below the sills
    for (let y = 290; y < WALL_H; y += 22) {
      for (let x = (y / 22) % 2 ? 0 : 11; x < WALL_W; x += 22) {
        if (inKiln(x, 22)) continue;
        g.fillStyle = r() < 0.5 ? '#bfd9d2' : '#a8cbc2';
        g.fillRect(x + 1, y + 1, 20, 20);
        g.fillStyle = 'rgba(255,255,255,0.35)';
        g.fillRect(x + 3, y + 3, 7, 3);
      }
    }
    // buckets of glaze along the bottom, each with its colour slopped over the rim
    for (let x = 30; x < WALL_W - 60; x += 70 + r() * 50) {
      if (inKiln(x, 60)) continue;
      const col = hex(r.pick(GLAZES));
      const bw = 44;
      const by = WALL_H - 64;
      g.fillStyle = '#d7d2c8';
      g.beginPath();
      g.moveTo(x, by);
      g.lineTo(x + bw, by);
      g.lineTo(x + bw - 5, by + 58);
      g.lineTo(x + 5, by + 58);
      g.closePath();
      g.fill();
      g.fillStyle = rgb(shade(col, 0));
      g.fillRect(x - 2, by - 4, bw + 4, 8);
      for (let d = 0; d < 3; d++) {
        const dx = x + 6 + r() * (bw - 12);
        g.fillRect(dx, by, 4, 8 + r() * 18);
      }
      g.fillStyle = 'rgba(60,50,40,0.5)';
      g.font = 'bold 9px monospace';
      g.fillText('G' + (1 + Math.floor(r() * 40)), x + 12, by + 34);
    }
    // a line of test tiles strung up to dry across the top
    g.strokeStyle = 'rgba(80,60,40,0.6)';
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(0, 14);
    for (let x = 0; x <= WALL_W; x += 60) g.quadraticCurveTo(x + 30, 26, x + 60, 14);
    g.stroke();
    for (let x = 18; x < WALL_W; x += 34) {
      const col = hex(GLAZES[Math.floor(r() * GLAZES.length)]);
      g.fillStyle = '#e8dcc8';
      g.fillRect(x - 9, 20, 18, 22);
      g.fillStyle = rgb(col);
      g.fillRect(x - 9, 20, 18, 14);
      g.fillStyle = 'rgba(255,255,255,0.4)';
      g.fillRect(x - 6, 22, 5, 2);
    }
  } else {
    // gallery paint over everything but the windows: a deep warm oxblood, the
    // way a gallery dresses its walls so the lit work on them glows
    g.globalCompositeOperation = 'source-atop';
    const paint = g.createLinearGradient(0, 0, 0, WALL_H);
    paint.addColorStop(0, 'rgba(92,40,36,0.62)');
    paint.addColorStop(1, 'rgba(128,62,46,0.58)');
    g.fillStyle = paint;
    g.fillRect(0, 0, WALL_W, WALL_H);
    g.globalCompositeOperation = 'source-over';
    // framed work hung in a line, each lit from above
    const frames = [
      { x: 40, y: 30, w: 170, h: 110 },
      { x: 620, y: 26, w: 110, h: 80 },
      { x: 1040, y: 24, w: 240, h: 70 },
      { x: 1620, y: 30, w: 250, h: 80 },
    ];
    for (const f of frames) {
      const gl = g.createRadialGradient(f.x + f.w / 2, f.y - 10, 4, f.x + f.w / 2, f.y + f.h / 2, f.w);
      gl.addColorStop(0, 'rgba(255,236,190,0.55)');
      gl.addColorStop(1, 'rgba(255,236,190,0)');
      g.fillStyle = gl;
      g.fillRect(f.x - f.w / 2, f.y - 20, f.w * 2, f.h + 60);
      g.fillStyle = '#2b2422';
      g.fillRect(f.x - 6, f.y - 6, f.w + 12, f.h + 12);
      g.fillStyle = '#f1ebe0';
      g.fillRect(f.x, f.y, f.w, f.h);
      // the work: a few clay-coloured shapes
      for (let i = 0; i < 4; i++) {
        g.fillStyle = rgb(hex(r.pick(['#c4643e', '#2f8f88', '#e9b53c', '#4b6cb7', '#7a4b30'])), 0.85);
        lumpPath(g, f.x + 12 + r() * (f.w - 24), f.y + 12 + r() * (f.h - 24), 8 + r() * f.w * 0.15, 6 + r() * f.h * 0.2, i + f.x, 0, 0.2);
        g.fill();
      }
      // the little lamp over it
      g.fillStyle = '#3a3330';
      g.fillRect(f.x + f.w / 2 - 14, f.y - 16, 28, 6);
    }
    // a banner over the kiln, now a plinth for the show
    g.fillStyle = '#7a1f2a';
    g.fillRect(k.x - 20, k.y - 70, k.w + 40, 40);
    g.fillStyle = '#f3e7d3';
    g.font = 'bold 22px sans-serif';
    g.textAlign = 'center';
    g.fillText('OPENING NIGHT', k.x + k.w / 2, k.y - 42);
    g.textAlign = 'left';
    g.fillStyle = '#efe9df';
    g.fillRect(k.x - 8, k.y - 16, k.w + 16, k.h + 16);
    g.fillStyle = 'rgba(0,0,0,0.08)';
    g.fillRect(k.x + k.w - 20, k.y - 16, 28, k.h + 16);
    // white plinths along the bottom, each with one piece on it
    for (let x = 60; x < WALL_W - 80; x += 150 + r() * 70) {
      if (inKiln(x, 70)) continue;
      const pw = 54;
      const ph = 70 + r() * 30;
      g.fillStyle = '#f4f0e8';
      g.fillRect(x, WALL_H - ph, pw, ph);
      g.fillStyle = 'rgba(0,0,0,0.1)';
      g.fillRect(x + pw - 10, WALL_H - ph, 10, ph);
      pot(g, tex, x + pw / 2, WALL_H - ph, 30 + r() * 28, 22 + r() * 18, hex(r.pick(GLAZES)), r, 'glazed');
    }
  }
  return c;
}

// The studio's back wall, one long repeating strip. Windows are left
// transparent so the sky (which changes with each reel) shows through.
export function wallLayer(tex) {
  const c = makeCanvas(WALL_W, WALL_H);
  const g = c.getContext('2d');
  const r = makeRng(77);
  // warm, old lime plaster
  g.fillStyle = '#d6b08a';
  g.fillRect(0, 0, WALL_W, WALL_H);
  const shadeUp = g.createLinearGradient(0, 0, 0, WALL_H);
  shadeUp.addColorStop(0, 'rgba(90,50,30,0.28)');
  shadeUp.addColorStop(0.5, 'rgba(90,50,30,0)');
  shadeUp.addColorStop(1, 'rgba(90,50,30,0.12)');
  g.fillStyle = shadeUp;
  g.fillRect(0, 0, WALL_W, WALL_H);
  // where the plaster has fallen away, the old brick shows through
  for (const [bx, by, bw, bh] of [[40, 30, 170, 90], [600, 300, 130, 80], [1010, 20, 250, 70], [1600, 300, 220, 90], [1180, 280, 120, 70]]) {
    g.save();
    g.beginPath();
    g.ellipse(bx + bw / 2, by + bh / 2, bw / 2, bh / 2, 0, 0, TAU);
    g.clip();
    g.fillStyle = '#b89a7c';
    g.fillRect(bx, by, bw, bh);
    for (let y = by; y < by + bh; y += 15) {
      const row = Math.round((y - by) / 15);
      for (let x = bx + (row % 2 ? 0 : 16); x < bx + bw; x += 32) brick(g, x + 1.5, y + 1.5, 29, 12, '#a65e3a', r);
    }
    g.restore();
    g.strokeStyle = 'rgba(240,220,190,0.5)';
    g.lineWidth = 3;
    g.beginPath();
    g.ellipse(bx + bw / 2, by + bh / 2, bw / 2, bh / 2, 0, 0, TAU);
    g.stroke();
  }
  for (let i = 0; i < 1400; i++) {
    g.fillStyle = r() < 0.5 ? 'rgba(120,90,60,0.06)' : 'rgba(255,255,255,0.08)';
    g.beginPath();
    g.arc(r() * WALL_W, r() * WALL_H, 1 + r() * 6, 0, TAU);
    g.fill();
  }
  g.globalAlpha = 0.08;
  g.fillStyle = patternOf(g, tex);
  g.fillRect(0, 0, WALL_W, WALL_H);
  g.globalAlpha = 1;
  // a low wall of rough fieldstone along the bottom, each stone lit along its top
  stoneCourse(g, WALL_H - 64, WALL_H, r);
  // clay splatters by the wheel area
  for (let i = 0; i < 40; i++) {
    g.fillStyle = `rgba(150,85,55,${0.08 + r() * 0.15})`;
    g.beginPath();
    g.ellipse(r() * WALL_W, 250 + r() * 140, 2 + r() * 8, 1 + r() * 5, r() * 3, 0, TAU);
    g.fill();
  }
  // windows: frame + cut-out
  for (const w of WINDOWS) {
    g.fillStyle = '#7a5640';
    g.fillRect(w.x - 14, w.y - 14, w.w + 28, w.h + 34);
    g.clearRect(w.x, w.y, w.w, w.h);
    g.fillStyle = '#8c6448';
    g.fillRect(w.x + w.w / 2 - 5, w.y, 10, w.h);
    g.fillRect(w.x, w.y + w.h / 2 - 5, w.w, 10);
    // sill with drying pots
    g.fillStyle = '#9b7154';
    g.fillRect(w.x - 26, w.y + w.h + 12, w.w + 52, 14);
    let px = w.x + 10;
    while (px < w.x + w.w - 10) {
      const h = 22 + r() * 26;
      pot(g, tex, px + 16, w.y + w.h + 12, h, 22 + r() * 16, hex(r() < 0.5 ? '#d9c3a5' : '#c88a63'), r, 'raw');
      px += 40 + r() * 30;
    }
  }
  // shelves of pots: greenware, bisque, glazed
  const shelves = [
    { x: 600, w: 140, y: 120 },
    { x: 600, w: 140, y: 230 },
    { x: 1010, w: 300, y: 110 },
    { x: 1010, w: 300, y: 220 },
    { x: 1600, w: 290, y: 130 },
    { x: 1600, w: 290, y: 240 },
    { x: 20, w: 210, y: 150 },
  ];
  for (const s of shelves) {
    let px = s.x + 12;
    while (px < s.x + s.w - 16) {
      const roll = r();
      const kind = roll < 0.5 ? 'glazed' : roll < 0.8 ? 'bisque' : 'green';
      const col = kind === 'glazed' ? hex(r.pick(GLAZES)) : kind === 'bisque' ? hex('#e6b996') : hex('#a99b8c');
      const h = 26 + r() * 46;
      const w = 22 + r() * 28;
      pot(g, tex, px + w / 2, s.y, h, w, col, r, kind);
      px += w + 6 + r() * 12;
    }
    // shelf plank with shadow
    g.fillStyle = 'rgba(60,35,25,0.25)';
    g.fillRect(s.x, s.y + 10, s.w, 10);
    g.fillStyle = '#8b5e3f';
    g.fillRect(s.x - 6, s.y, s.w + 12, 10);
    g.fillStyle = 'rgba(255,230,200,0.35)';
    g.fillRect(s.x - 6, s.y, s.w + 12, 2);
  }
  // pegboard with hanging tools
  const pb = { x: 14, y: 262, w: 230, h: 110 };
  g.fillStyle = '#c9a77f';
  g.fillRect(pb.x, pb.y, pb.w, pb.h);
  g.fillStyle = 'rgba(70,45,30,0.55)';
  for (let y = pb.y + 8; y < pb.y + pb.h; y += 14) for (let x = pb.x + 8; x < pb.x + pb.w; x += 14) g.fillRect(x, y, 2.5, 2.5);
  const tools = ['rib', 'loop', 'needle', 'sponge', 'loop', 'rib'];
  tools.forEach((t, i) => {
    const x = pb.x + 25 + i * 38;
    const y = pb.y + 16;
    g.strokeStyle = '#5b4636';
    g.lineWidth = 3;
    if (t === 'loop') {
      g.fillStyle = '#9c6b44';
      g.fillRect(x - 3, y, 6, 50);
      g.beginPath();
      g.ellipse(x, y + 62, 9, 13, 0, 0, TAU);
      g.strokeStyle = '#8c8c95';
      g.stroke();
    } else if (t === 'rib') {
      g.fillStyle = '#c0703f';
      g.beginPath();
      g.ellipse(x, y + 35, 14, 30, 0.2, 0, TAU);
      g.fill();
    } else if (t === 'needle') {
      g.fillStyle = '#7c5a3c';
      g.fillRect(x - 3, y, 6, 34);
      g.fillStyle = '#b8b8c2';
      g.fillRect(x - 1, y + 34, 2, 36);
    } else {
      g.fillStyle = '#e8c35a';
      lumpPath(g, x, y + 40, 16, 13, i + 50, 0, 0.12);
      g.fill();
    }
  });
  // kiln: an arched brick kiln, the bricks laid by hand, its mouth full of
  // embers (the glow that grows with Slip's heat is added live)
  for (const k of KILNS) {
    const cx = k.x + k.w / 2;
    const top = k.y - 30;
    const bot = k.y + k.h;
    const body = () => {
      g.beginPath();
      g.moveTo(k.x - 6, bot);
      g.lineTo(k.x - 6, top + k.w / 2);
      g.arc(cx, top + k.w / 2 + 6, k.w / 2 + 6, Math.PI, 0);
      g.lineTo(k.x + k.w + 6, bot);
      g.closePath();
    };
    // a chimney stack behind the dome
    g.fillStyle = '#8a4429';
    g.fillRect(cx + 34, top - 60, 36, 90);
    g.fillStyle = '#6e3420';
    g.fillRect(cx + 30, top - 66, 44, 10);
    g.save();
    body();
    g.clip();
    g.fillStyle = '#8f4a2c';
    g.fillRect(k.x - 10, top - 10, k.w + 20, bot - top + 10);
    // bricks, each its own shade, with pale mortar between
    for (let y = top; y < bot; y += 17) {
      const row = Math.round((y - top) / 17);
      for (let x = k.x - 10 + (row % 2 ? 0 : 18); x < k.x + k.w + 10; x += 36) brick(g, x + 1.5, y + 1.5, 33, 14, '#a3532f', r);
    }
    // the dome's shading: lit from the window side, dark under the curve
    let gr = g.createLinearGradient(k.x, 0, k.x + k.w, 0);
    gr.addColorStop(0, 'rgba(255,220,170,0.12)');
    gr.addColorStop(1, 'rgba(40,10,5,0.35)');
    g.fillStyle = gr;
    g.fillRect(k.x - 10, top - 10, k.w + 20, bot - top + 10);
    g.restore();
    // the arched mouth, voussoir bricks round it, embers inside
    const mw = 92;
    const mt = k.y + 70;
    const mouth = () => {
      g.beginPath();
      g.moveTo(cx - mw / 2, bot);
      g.lineTo(cx - mw / 2, mt + mw / 2);
      g.arc(cx, mt + mw / 2, mw / 2, Math.PI, 0);
      g.lineTo(cx + mw / 2, bot);
      g.closePath();
    };
    mouth();
    g.strokeStyle = '#6a2f1b';
    g.lineWidth = 14;
    g.stroke();
    g.strokeStyle = 'rgba(255,200,150,0.25)';
    g.lineWidth = 1.5;
    for (let a = Math.PI; a <= TAU + 0.01; a += Math.PI / 7) {
      g.beginPath();
      g.moveTo(cx + Math.cos(a) * (mw / 2 - 6), mt + mw / 2 + Math.sin(a) * (mw / 2 - 6));
      g.lineTo(cx + Math.cos(a) * (mw / 2 + 7), mt + mw / 2 + Math.sin(a) * (mw / 2 + 7));
      g.stroke();
    }
    gr = g.createRadialGradient(cx, bot - 20, 4, cx, bot - 30, mw * 0.9);
    gr.addColorStop(0, '#fff0b0');
    gr.addColorStop(0.25, '#ffb43c');
    gr.addColorStop(0.6, '#d8501c');
    gr.addColorStop(1, '#3a0e06');
    g.fillStyle = gr;
    mouth();
    g.fill();
    // the fire lights the bricks round its mouth and the floor in front of it
    g.save();
    g.globalCompositeOperation = 'lighter';
    gr = g.createRadialGradient(cx, bot - 30, mw * 0.4, cx, bot - 30, mw * 1.5);
    gr.addColorStop(0, 'rgba(255,150,60,0.35)');
    gr.addColorStop(1, 'rgba(255,110,40,0)');
    g.fillStyle = gr;
    g.fillRect(cx - mw * 1.6, bot - mw * 1.8, mw * 3.2, mw * 1.8 + 30);
    g.restore();
    // a few logs and coals at the bottom of the fire
    for (let i = 0; i < 5; i++) {
      g.fillStyle = i % 2 ? '#3a1a10' : '#552414';
      g.beginPath();
      g.ellipse(cx - 30 + i * 15, bot - 8 - (i % 2) * 5, 14, 5, (i - 2) * 0.2, 0, TAU);
      g.fill();
    }
    // controller box + cable
    g.fillStyle = '#d6d1c7';
    g.fillRect(k.x + k.w + 18, k.y + 40, 44, 58);
    g.fillStyle = '#2b2b2b';
    g.fillRect(k.x + k.w + 25, k.y + 48, 30, 14);
    g.strokeStyle = '#2b2b2b';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(k.x + k.w + 40, k.y + 98);
    g.quadraticCurveTo(k.x + k.w + 30, k.y + 190, k.x + k.w - 4, k.y + 170);
    g.stroke();
  }
  // ivy that has found its way in: strands hanging from the top of the wall,
  // and one climbing the kiln's shoulder
  for (const [x0, len] of [[120, 150], [610, 90], [1000, 130], [1250, 70], [1590, 120], [1880, 100]]) ivy(g, x0, 0, len, r, 1);
  ivy(g, KILNS[0].x - 4, KILNS[0].y + KILNS[0].h - 10, 150, r, -1);
  // wainscot at the bottom where the wall meets the bench
  g.fillStyle = 'rgba(80,50,35,0.25)';
  g.fillRect(0, WALL_H - 26, WALL_W, 26);
  return c;
}

// Out-of-focus things right in front of the lens. Drawn small, scaled up, so
// they come out soft: cheap depth of field that works on every browser.
export const FORE_W = 2400;
export function foreLayer() {
  const k = 6;
  const c = makeCanvas(FORE_W / k, 150 / k);
  const g = c.getContext('2d');
  g.scale(1 / k, 1 / k);
  const r = makeRng(5);
  let x = 120;
  // rounded things only: they read best once they are out of focus
  while (x < FORE_W - 260) {
    const kind = r.pick(['pin', 'sponge', 'pot', 'lump', 'lump']);
    if (kind === 'pin') {
      g.fillStyle = '#9a6a42';
      g.beginPath();
      g.ellipse(x + 170, 118, 170, 30, -0.04, 0, TAU);
      g.fill();
      g.beginPath();
      g.ellipse(x - 10, 122, 34, 14, 0, 0, TAU);
      g.ellipse(x + 350, 112, 34, 14, 0, 0, TAU);
      g.fill();
      x += 420;
    } else if (kind === 'sponge') {
      g.fillStyle = '#d9b24e';
      g.beginPath();
      g.ellipse(x + 60, 118, 72, 46, 0.1, 0, TAU);
      g.fill();
      x += 200;
    } else if (kind === 'pot') {
      // the rim and shoulder of a big pot right against the lens
      g.fillStyle = '#7d4a33';
      g.beginPath();
      g.ellipse(x + 110, 150, 130, 110, 0, Math.PI, TAU);
      g.fill();
      g.fillStyle = '#4b2c22';
      g.beginPath();
      g.ellipse(x + 110, 52, 70, 16, 0, 0, TAU);
      g.fill();
      x += 280;
    } else {
      g.fillStyle = r() < 0.5 ? '#a9583a' : '#8f6a52';
      lumpPath(g, x + 70, 120, 80, 50, x | 0, 0, 0.12);
      g.fill();
      x += 220;
    }
    x += 80 + r() * 200;
  }
  return c;
}

// The studio floor behind the bench: clay sacks, a potter's wheel, ware boards
// of drying pots. It sits between the wall and the bench, so it moves at its
// own speed and gives the room a middle distance.
export const MID_W = 2400;
export const MID_H = 210;
export function midLayer(tex) {
  const c = makeCanvas(MID_W, MID_H);
  const g = c.getContext('2d');
  const r = makeRng(31);
  const base = MID_H;
  let x = 60;
  while (x < MID_W - 260) {
    const kind = r.pick(['sacks', 'wheel', 'board', 'bucket', 'sacks', 'board']);
    if (kind === 'sacks') {
      for (let k = 0; k < 3; k++) {
        const sx = x + k * 52;
        const sy = base - 30 - (k === 1 ? 40 : 0);
        lumpPath(g, sx + 30, sy, 40, 26, (x | 0) + k, 0, 0.08);
        clayFill(g, tex, sx + 30, sy, 40, 26, hex(k === 1 ? '#b8905e' : '#a47c4e'), { wet: 0, texAlpha: 0.16, seed: k + (x | 0) });
        g.fillStyle = 'rgba(80,50,40,0.6)';
        g.font = 'bold 11px monospace';
        g.fillText('CLAY', sx + 16, sy + 4);
      }
      x += 210;
    } else if (kind === 'wheel') {
      g.fillStyle = '#5b5f66';
      g.fillRect(x + 20, base - 70, 150, 70);
      g.beginPath();
      g.ellipse(x + 95, base - 70, 80, 16, 0, 0, TAU);
      clayFill(g, tex, x + 95, base - 70, 80, 16, hex('#7b8088'), { wet: 0.3, texAlpha: 0.05, seed: 4 });
      g.beginPath();
      g.ellipse(x + 95, base - 76, 52, 10, 0, 0, TAU);
      clayFill(g, tex, x + 95, base - 76, 52, 10, hex('#9b5a3d'), { wet: 0.8, texAlpha: 0.2, seed: 5 });
      // a pot half thrown on the wheel
      g.beginPath();
      g.moveTo(x + 75, base - 76);
      g.bezierCurveTo(x + 62, base - 110, x + 85, base - 128, x + 82, base - 140);
      g.lineTo(x + 108, base - 140);
      g.bezierCurveTo(x + 105, base - 128, x + 128, base - 110, x + 115, base - 76);
      g.closePath();
      clayFill(g, tex, x + 95, base - 108, 26, 32, hex('#b0623f'), { wet: 0.9, texAlpha: 0.15, seed: 6 });
      x += 250;
    } else if (kind === 'board') {
      // a ware board on a stand, lined with drying cups
      g.fillStyle = '#6e4a34';
      g.fillRect(x, base - 90, 8, 90);
      g.fillRect(x + 180, base - 90, 8, 90);
      g.fillStyle = '#9c7656';
      g.fillRect(x - 10, base - 96, 210, 10);
      for (let k = 0; k < 6; k++) {
        const cx = x + 10 + k * 32;
        g.beginPath();
        g.moveTo(cx, base - 96);
        g.lineTo(cx + 2, base - 124);
        g.lineTo(cx + 22, base - 124);
        g.lineTo(cx + 24, base - 96);
        g.closePath();
        clayFill(g, tex, cx + 12, base - 110, 12, 14, hex(r() < 0.5 ? '#cdb79a' : '#b98a68'), { wet: 0, texAlpha: 0.12, seed: k });
      }
      x += 240;
    } else {
      g.beginPath();
      g.moveTo(x, base - 80);
      g.lineTo(x + 80, base - 80);
      g.lineTo(x + 72, base);
      g.lineTo(x + 8, base);
      g.closePath();
      clayFill(g, tex, x + 40, base - 40, 40, 40, hex('#4f6f8f'), { wet: 0.2, texAlpha: 0.05, seed: 9 });
      g.fillStyle = '#c9a98a';
      g.beginPath();
      g.ellipse(x + 40, base - 80, 40, 7, 0, 0, TAU);
      g.fill();
      x += 140;
    }
    x += 40 + r() * 120;
  }
  return c;
}

// A colour grade baked into a picture once, when it's made: more contrast,
// richer colour, deeper shadows and a warm push, the way a lit miniature set
// photographs. Done to the background layers so it costs nothing per frame.
export function gradeCanvas(c, { contrast = 1.2, sat = 1.25, bright = 0.92, warm = 0.04, lift = 0 } = {}) {
  const g = c.getContext('2d');
  // where the pixels can't be read back, the picture just goes ungraded
  let img;
  try {
    img = g.getImageData?.(0, 0, c.width, c.height);
  } catch {
    img = null;
  }
  const d = img?.data;
  if (!d) return c;
  // one lookup per channel value for the tone curve
  const curve = new Float32Array(256);
  for (let v = 0; v < 256; v++) {
    const x = v / 255;
    // an S curve: shadows down, highlights up, around the middle grey
    const s = x < 0.5 ? 0.5 * Math.pow(2 * x, contrast) : 1 - 0.5 * Math.pow(2 * (1 - x), contrast);
    curve[v] = lift + s * (1 - lift);
  }
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    let r = curve[d[i]];
    let gg = curve[d[i + 1]];
    let b = curve[d[i + 2]];
    const l = 0.3 * r + 0.59 * gg + 0.11 * b;
    r = (l + (r - l) * sat) * bright * (1 + warm);
    gg = (l + (gg - l) * sat) * bright;
    b = (l + (b - l) * sat) * bright * (1 - warm * 1.5);
    d[i] = r * 255;
    d[i + 1] = gg * 255;
    d[i + 2] = b * 255;
  }
  g.putImageData(img, 0, 0);
  return c;
}
