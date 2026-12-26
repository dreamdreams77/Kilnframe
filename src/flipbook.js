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
  capture(src, cut) {
    const c = this.frames.length >= FLIP_MAX ? this.frames.shift() : this.spare.pop() || makeCanvas(FLIP_W, FLIP_H);
    c.cut = cut;
    const g = c.getContext('2d');
    g.imageSmoothingEnabled = true;
    g.drawImage(src, 0, 0, src.width, src.height, 0, 0, FLIP_W, FLIP_H);
    this.frames.push(c);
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
