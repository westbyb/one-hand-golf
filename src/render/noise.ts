// Seeded texture noise for the bake. Stateless hashes, so the same hole always bakes the same.
import { hash } from '../core/rng';

const INV = 1 / 4294967296;

/** Hash of an integer lattice point to [0, 1). */
export function hash2(seed: number, x: number, y: number): number {
  return hash(seed ^ Math.imul(y | 0, 0x2c1b3c6d), x | 0) * INV;
}

/** Smooth value noise in [0, 1) at (x, y) measured in lattice cells. */
export function valueNoise(seed: number, x: number, y: number): number {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  const a = hash2(seed, x0, y0);
  const b = hash2(seed, x0 + 1, y0);
  const c = hash2(seed, x0, y0 + 1);
  const d = hash2(seed, x0 + 1, y0 + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

/** Seed for a hole's textures. */
export function holeSeed(courseSeed: number, index: number): number {
  return hash(courseSeed, index * 7919 + 17);
}
