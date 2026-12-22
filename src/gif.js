// A small animated-GIF encoder for the flipbook: a fixed 256-colour palette
// with ordered dithering, and GIF's own LZW compression. No DOM, so it can be
// tested in Node.

// 6 reds x 7 greens x 6 blues (252 colours) plus 4 greys.
const RL = 6;
const GL = 7;
const BL = 6;
export function makePalette() {
  const p = new Uint8Array(256 * 3);
  let i = 0;
  for (let r = 0; r < RL; r++)
    for (let g = 0; g < GL; g++)
      for (let b = 0; b < BL; b++) {
        p[i++] = Math.round((r * 255) / (RL - 1));
        p[i++] = Math.round((g * 255) / (GL - 1));
        p[i++] = Math.round((b * 255) / (BL - 1));
      }
  for (const v of [32, 96, 160, 224]) {
    p[i++] = v;
    p[i++] = v;
    p[i++] = v;
  }
  return p;
}

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => v / 16 - 0.5);

// RGBA pixels -> palette indices, with a 4x4 ordered dither so gradients
// (the kiln glow, the window light) don't band.
export function quantize(rgba, w, h) {
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const d = BAYER[(y & 3) * 4 + (x & 3)];
      const r = Math.min(RL - 1, Math.max(0, Math.round((rgba[i * 4] / 255) * (RL - 1) + d)));
      const g = Math.min(GL - 1, Math.max(0, Math.round((rgba[i * 4 + 1] / 255) * (GL - 1) + d)));
      const b = Math.min(BL - 1, Math.max(0, Math.round((rgba[i * 4 + 2] / 255) * (BL - 1) + d)));
      out[i] = (r * GL + g) * BL + b;
    }
  }
  return out;
}

// GIF LZW: variable-width codes (minCode+1 up to 12 bits), packed least
// significant bit first, then cut into sub-blocks of up to 255 bytes.
export function lzw(indices, minCode = 8) {
  const clear = 1 << minCode;
  const eoi = clear + 1;
  const bytes = [];
  let cur = 0;
  let bits = 0;
  let size = minCode + 1;
  const put = (code) => {
    cur |= code << bits;
    bits += size;
    while (bits >= 8) {
      bytes.push(cur & 255);
      cur >>>= 8;
      bits -= 8;
    }
  };
  let dict = new Map();
  let next = eoi + 1;
  put(clear);
  let prefix = indices[0];
  for (let i = 1; i < indices.length; i++) {
    const k = indices[i];
    const key = prefix * 4096 + k;
    const hit = dict.get(key);
    if (hit !== undefined) {
      prefix = hit;
      continue;
    }
    put(prefix);
    if (next < 4096) {
      dict.set(key, next++);
      if (next > 1 << size && size < 12) size++;
    } else {
      // the table is full: start over
      put(clear);
      dict = new Map();
      next = eoi + 1;
      size = minCode + 1;
    }
    prefix = k;
  }
  put(prefix);
  put(eoi);
  if (bits > 0) bytes.push(cur & 255);
  const blocks = [];
  for (let i = 0; i < bytes.length; i += 255) {
    const chunk = bytes.slice(i, i + 255);
    blocks.push(chunk.length, ...chunk);
  }
  blocks.push(0);
  return blocks;
}

// frames: arrays of palette indices, all w x h. delay in hundredths of a second.
export function encodeGIF(frames, w, h, { delay = 8, palette = makePalette(), loop = 0 } = {}) {
  const out = [];
  const u16 = (v) => out.push(v & 255, (v >> 8) & 255);
  for (const c of 'GIF89a') out.push(c.charCodeAt(0));
  u16(w);
  u16(h);
  out.push(0xf7, 0, 0); // global colour table of 256 entries
  for (const v of palette) out.push(v);
  // loop forever (NETSCAPE2.0 extension)
  out.push(0x21, 0xff, 11);
  for (const c of 'NETSCAPE2.0') out.push(c.charCodeAt(0));
  out.push(3, 1);
  u16(loop);
  out.push(0);
  for (const f of frames) {
    out.push(0x21, 0xf9, 4, 0x04);
    u16(delay);
    out.push(0, 0);
    out.push(0x2c);
    u16(0);
    u16(0);
    u16(w);
    u16(h);
    out.push(0, 8);
    for (const b of lzw(f, 8)) out.push(b);
  }
  out.push(0x3b);
  return new Uint8Array(out);
}
