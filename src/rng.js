// Small deterministic helpers shared by the rules and the renderer.

export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;

// mulberry32: tiny seeded PRNG, so a run (and a test) can be replayed exactly.
export function makeRng(seed) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  next.int = (n) => Math.floor(next() * n);
  next.pick = (arr) => arr[Math.floor(next() * arr.length)];
  next.chance = (p) => next() < p;
  return next;
}

// Stateless hash -> [0,1). Used so every shape "boils" the same way each time
// a given stop-motion frame comes round, instead of flickering randomly.
export function hash(...n) {
  let h = 2166136261;
  for (const v of n) {
    h ^= (v * 2654435761) >>> 0;
    h = Math.imul(h, 16777619);
    h ^= h >>> 13;
  }
  h = Math.imul(h ^ (h >>> 15), 2246822507);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
