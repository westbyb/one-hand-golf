import type { Rng } from './types';

/** Integer mixing hash (murmur3 finaliser style). Returns uint32. */
function mix(h: number): number {
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

/** Stateless hash of (seed, n) to a uint32. Same inputs always give the same output. */
export function hash(seed: number, n: number): number {
  return mix(mix((seed | 0) ^ 0x9e3779b9) ^ Math.imul(n | 0, 0x27d4eb2d));
}

/** Stateless hash of (seed, n) to a float in [0, 1). */
export function hashFloat(seed: number, n: number): number {
  return hash(seed, n) / 4294967296;
}

/** Hash a string label to a uint32 (FNV-1a). */
function hashString(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Seeded PRNG (mulberry32). */
export function createRng(seed: number): Rng {
  const base = seed >>> 0;
  let a = base;
  const float = (): number => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    float,
    int: (min, max) => min + Math.floor(float() * (max - min + 1)),
    range: (min, max) => min + float() * (max - min),
    pick: (items) => items[Math.floor(float() * items.length)],
    fork: (label) => createRng(hash(base, hashString(label))),
  };
}
