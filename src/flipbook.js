// The flipbook: one small picture per shot of the take, kept so the take can
// be played back frame by frame afterwards and turned into a GIF.

import { makeCanvas } from './textures.js';
import { quantize, encodeGIF } from './gif.js';

export const FLIP_W = 240;
export const FLIP_H = 135;
export const FLIP_MAX = 120; // the last ten seconds of footage, at 12 frames a second

export class Flipbook {
  constructor() {
    this.frames = [];
    this.spare = [];
  }

  reset() {
    this.spare.push(...this.frames);
    this.frames = [];
  }

  get count() {
    return this.frames.length;
  }

  // copy the picture as it stands into a small frame of its own
  // `cut` is the shot this picture shows, for the director's cut
  // Where the browser can, the picture is shrunk off to one side
  // (createImageBitmap) and lands a moment later: copying the whole screen into
  // a small canvas straight away made phones stop for a beat after every shot.
  capture(src, cut) {
    const c = this.frames.length >= FLIP_MAX ? this.frames.shift() : this.spare.pop() || makeCanvas(FLIP_W, FLIP_H);
    c.cut = cut;
    const token = (c.token = (c.token || 0) + 1);
    this.frames.push(c);
    const shrink = globalThis.createImageBitmap;
    if (typeof shrink === 'function' && !this.plain) {
      shrink.call(globalThis, src, { resizeWidth: FLIP_W, resizeHeight: FLIP_H, resizeQuality: 'low' }).then(
        (b) => {
          if (c.token === token) {
            const g = c.getContext('2d');
            g.clearRect(0, 0, FLIP_W, FLIP_H);
            g.drawImage(b, 0, 0, FLIP_W, FLIP_H);
          }
          b.close?.();
        },
        () => {
          // this browser can't: copy it the plain way from now on
          this.plain = true;
          if (c.token === token) this.copy(c, src);
        },
      );
    } else this.copy(c, src);
  }

  copy(c, src) {
    const g = c.getContext('2d');
    g.imageSmoothingEnabled = true;
    g.drawImage(src, 0, 0, src.width, src.height, 0, 0, FLIP_W, FLIP_H);
  }

  // drop every frame shot after `cut` (the director's cut played on from it)
  trimTo(cut) {
    while (this.frames.length && this.frames[this.frames.length - 1].cut > cut) this.spare.push(this.frames.pop());
  }

  // the whole flipbook (or its last `max` frames) as an animated GIF
  gif(max = 96, delay = 8) {
    const frames = this.frames.slice(-max).map((c) => {
      const d = c.getContext('2d').getImageData(0, 0, FLIP_W, FLIP_H).data;
      return quantize(d, FLIP_W, FLIP_H);
    });
    return encodeGIF(frames, FLIP_W, FLIP_H, { delay });
  }
}
