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

/**
 * A value-noise lattice precomputed over a world rect (yards): smooth noise in -1..1 with features
 * about `cell` yards apart, anchored to the world (two rects give the same value at the same
 * point). The lattice is turned by `turn` radians so its grain does not line up with the pixels.
 */
export class NoiseLattice {
  private readonly v: Float32Array;
  private readonly cols: number;
  private readonly u0: number;
  private readonly v0: number;
  private readonly cos: number;
  private readonly sin: number;
  constructor(seed: number, x0: number, y0: number, w: number, h: number, private readonly cell: number, turn = 0) {
    this.cos = Math.cos(turn);
    this.sin = Math.sin(turn);
    // The rect's corners in the turned frame bound the lattice.
    let uMin = Infinity, uMax = -Infinity, vMin = Infinity, vMax = -Infinity;
    for (let k = 0; k < 4; k++) {
      const x = x0 + (k & 1 ? w : 0);
      const y = y0 + (k & 2 ? h : 0);
      const u = x * this.cos + y * this.sin;
      const vv = y * this.cos - x * this.sin;
      uMin = Math.min(uMin, u);
      uMax = Math.max(uMax, u);
      vMin = Math.min(vMin, vv);
      vMax = Math.max(vMax, vv);
    }
    const ox = Math.floor(uMin / cell);
    const oy = Math.floor(vMin / cell);
    this.cols = Math.ceil(uMax / cell) - ox + 2;
    const rows = Math.ceil(vMax / cell) - oy + 2;
    this.v = new Float32Array(this.cols * rows);
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < this.cols; c++) this.v[r * this.cols + c] = hash2(seed, ox + c, oy + r) * 2 - 1;
    this.u0 = ox * cell;
    this.v0 = oy * cell;
  }
  /** Noise at a world point inside the rect. */
  sample(x: number, y: number): number {
    const fx = (x * this.cos + y * this.sin - this.u0) / this.cell;
    const fy = (y * this.cos - x * this.sin - this.v0) / this.cell;
    const c = fx | 0;
    const r = fy | 0;
    let u = fx - c;
    let v = fy - r;
    u = u * u * (3 - 2 * u);
    v = v * v * (3 - 2 * v);
    const i = r * this.cols + c;
    const a = this.v[i], b = this.v[i + 1], cc = this.v[i + this.cols], d = this.v[i + this.cols + 1];
    return a + (b - a) * u + (cc - a) * v + (a - b - cc + d) * u * v;
  }
}

/** Seed for a hole's textures. */
export function holeSeed(courseSeed: number, index: number): number {
  return hash(courseSeed, index * 7919 + 17);
}
