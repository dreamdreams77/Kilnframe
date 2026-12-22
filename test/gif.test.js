import { test } from 'node:test';
import assert from 'node:assert/strict';
import { encodeGIF, lzw, quantize, makePalette } from '../src/gif.js';
import { makeRng } from '../src/rng.js';

// A plain GIF LZW decoder, written separately from the encoder, to check it.
function unlzw(blocks, minCode) {
  const bytes = [];
  for (let i = 0; blocks[i] !== 0; i += blocks[i] + 1) bytes.push(...blocks.slice(i + 1, i + 1 + blocks[i]));
  const clear = 1 << minCode;
  const eoi = clear + 1;
  let size = minCode + 1;
  let pos = 0;
  const read = () => {
    let v = 0;
    for (let b = 0; b < size; b++, pos++) v |= ((bytes[pos >> 3] >> (pos & 7)) & 1) << b;
    return v;
  };
  let dict;
  const reset = () => {
    dict = [];
    for (let i = 0; i < clear; i++) dict[i] = [i];
    dict[clear] = dict[eoi] = null;
    size = minCode + 1;
  };
  reset();
  const out = [];
  let prev = null;
  for (;;) {
    const code = read();
    if (code === clear) {
      reset();
      prev = null;
      continue;
    }
    if (code === eoi) break;
    let entry;
    if (dict[code]) entry = dict[code];
    else if (prev) entry = [...prev, prev[0]];
    else throw new Error('bad code ' + code);
    out.push(...entry);
    if (prev) {
      dict.push([...prev, entry[0]]);
      if (dict.length === 1 << size && size < 12) size++;
    }
    prev = entry;
  }
  return out;
}

test('LZW round-trips, including past a full code table', () => {
  const r = makeRng(3);
  for (const n of [1, 2, 50, 4000, 30000]) {
    const data = Array.from({ length: n }, () => (r() < 0.7 ? 7 : r.int(256)));
    assert.deepEqual(unlzw(lzw(data, 8), 8), data, `length ${n}`);
  }
});

test('a GIF has the right header, size, frames and trailer', () => {
  const w = 8;
  const h = 4;
  const rgba = new Uint8Array(w * h * 4).map((_, i) => (i * 37) & 255);
  const f = quantize(rgba, w, h);
  assert.equal(f.length, w * h);
  assert.ok(f.every((v) => v < 256));
  const gif = encodeGIF([f, f, f], w, h, { delay: 8 });
  assert.equal(String.fromCharCode(...gif.slice(0, 6)), 'GIF89a');
  assert.equal(gif[6] | (gif[7] << 8), w);
  assert.equal(gif[8] | (gif[9] << 8), h);
  assert.equal(gif[gif.length - 1], 0x3b);
  let frames = 0;
  for (let i = 0; i < gif.length - 1; i++) if (gif[i] === 0x21 && gif[i + 1] === 0xf9) frames++;
  assert.equal(frames, 3);
  assert.equal(makePalette().length, 768);
});

test('quantize keeps pure colours close', () => {
  const p = makePalette();
  const px = new Uint8Array([255, 0, 0, 255, 0, 0, 0, 255, 255, 255, 255, 255]);
  const q = quantize(px, 3, 1);
  const col = (i) => [p[q[i] * 3], p[q[i] * 3 + 1], p[q[i] * 3 + 2]];
  assert.deepEqual(col(0), [255, 0, 0]);
  assert.deepEqual(col(1), [0, 0, 0]);
  assert.deepEqual(col(2), [255, 255, 255]);
});
