// Cuts of rough (DESIGN 6.2.10): a short first cut beside the mown grass, ordinary rough, and deep
// rough far from the fairway. Built from the finished surface grid as one depth value per cell:
// the distance from the nearest mown grass, bent by seeded noise further out so the long grass has
// a wandering edge. The grid itself keeps every cut as Surface.Rough; roughCutAt tells them apart.
import { hash } from '../core/rng';
import { Surface, type Hole, type HoleRough, type Vec2 } from '../core/types';
import * as T from './tuning';
import { atDiff } from './util';

type RoughHole = Pick<Hole, 'grid' | 'courseSeed' | 'index'>;

const FAR = 1e12; // squared distance of a cell with no source yet
const NOISE_SALT = 0x726f7567; // separates the rough noise from other uses of the hole seed
const INV32 = 1 / 4294967296;

function smoothstep(a: number, b: number, x: number): number {
  const t = x <= a ? 0 : x >= b ? 1 : (x - a) / (b - a);
  return t * t * (3 - 2 * t);
}

/** Hash of a lattice point to [0, 1). */
function latticeValue(seed: number, x: number, y: number): number {
  return hash(seed ^ Math.imul(y | 0, 0x2c1b3c6d), x | 0) * INV32;
}

/**
 * Smooth value noise in -1..1 with features about `step` yards apart. Neighbouring cells share a
 * lattice square, so the sampler keeps the last square's corner hashes instead of rehashing them.
 */
function noiseSampler(seed: number, step: number): (x: number, y: number) => number {
  let x0 = NaN, y0 = NaN, a = 0, b = 0, c = 0, d = 0;
  return (x, y) => {
    const fx = x / step;
    const fy = y / step;
    const nx = Math.floor(fx);
    const ny = Math.floor(fy);
    if (nx !== x0 || ny !== y0) {
      x0 = nx;
      y0 = ny;
      a = latticeValue(seed, x0, y0);
      b = latticeValue(seed, x0 + 1, y0);
      c = latticeValue(seed, x0, y0 + 1);
      d = latticeValue(seed, x0 + 1, y0 + 1);
    }
    let u = fx - x0;
    let v = fy - y0;
    u = u * u * (3 - 2 * u);
    v = v * v * (3 - 2 * v);
    return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 2 - 1;
  };
}

/** One pass of the exact squared distance transform along a line of n samples (lower envelope of parabolas). */
function pass(f: Float64Array, n: number, out: Float64Array, v: Int32Array, z: Float64Array): void {
  let k = 0;
  v[0] = 0;
  z[0] = -Infinity;
  z[1] = Infinity;
  for (let q = 1; q < n; q++) {
    let s = 0;
    for (;;) {
      const p = v[k];
      s = (f[q] + q * q - (f[p] + p * p)) / (2 * (q - p));
      if (s > z[k]) break;
      k--;
    }
    k++;
    v[k] = q;
    z[k] = s;
    z[k + 1] = Infinity;
  }
  k = 0;
  for (let q = 0; q < n; q++) {
    while (z[k + 1] < q) k++;
    const p = v[k];
    out[q] = (q - p) * (q - p) + f[p];
  }
}

/** Distance in cells from every cell to the nearest cell holding one of `sources` (0 on them; huge if there is none). */
export function cellDistance(grid: Hole['grid'], sources: ReadonlySet<Surface>): Float32Array {
  const { cols, rows, data } = grid;
  const n = Math.max(cols, rows);
  const f = new Float64Array(n);
  const o = new Float64Array(n);
  const v = new Int32Array(n);
  const z = new Float64Array(n + 1);
  const d2 = new Float64Array(cols * rows);
  for (let i = 0; i < d2.length; i++) d2[i] = sources.has(data[i] as Surface) ? 0 : FAR;
  for (let c = 0; c < cols; c++) {
    let any = false;
    for (let r = 0; r < rows; r++) {
      f[r] = d2[r * cols + c];
      if (f[r] === 0) any = true;
    }
    // A column with no source stays exactly FAR (the integer arithmetic is exact), so skip it.
    if (!any) continue;
    pass(f, rows, o, v, z);
    for (let r = 0; r < rows; r++) d2[r * cols + c] = o[r];
  }
  const out = new Float32Array(cols * rows);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) f[c] = d2[r * cols + c];
    pass(f, cols, o, v, z);
    for (let c = 0; c < cols; c++) out[r * cols + c] = Math.sqrt(o[c]);
  }
  return out;
}

const MOWN: ReadonlySet<Surface> = new Set([Surface.Fairway, Surface.Green, Surface.Tee]);
const KEPT: ReadonlySet<Surface> = new Set([Surface.Green, Surface.Tee]);

/** The hole's cuts of rough. `diff` is its difficulty 0..1: harder holes have a narrower first cut and nearer deep rough. */
export function buildRough(hole: RoughHole, diff: number): HoleRough {
  const g = hole.grid;
  const unit = T.ROUGH_DEPTH_UNIT_YD;
  const firstCutYd = atDiff(T.ROUGH_FIRST_CUT_YD, diff);
  const deepYd = atDiff(T.ROUGH_DEEP_YD, diff);
  const mown = cellDistance(g, MOWN);
  const kept = cellDistance(g, KEPT);
  const seed = hash(hash(hole.courseSeed, hole.index), NOISE_SALT);
  const broad = noiseSampler(seed, T.ROUGH_WOBBLE_BROAD_YD);
  const fine = noiseSampler(seed + 1, T.ROUGH_WOBBLE_FINE_YD);
  const data = new Uint8Array(g.cols * g.rows);
  for (let r = 0; r < g.rows; r++) {
    const y = (r + 0.5) * g.cell;
    for (let c = 0; c < g.cols; c++) {
      const i = r * g.cols + c;
      const d = mown[i] * g.cell;
      let depth = d;
      // The first cut is an even band; the wander only comes in past it.
      const ramp = smoothstep(firstCutYd, deepYd, d);
      if (ramp > 0) {
        const x = (c + 0.5) * g.cell;
        const w =
          T.ROUGH_DEEP_WOBBLE_YD *
          ((1 - T.ROUGH_WOBBLE_FINE_MIX) * broad(x, y) +
            T.ROUGH_WOBBLE_FINE_MIX * fine(x, y));
        depth += w * ramp;
        // Kept surrounds: no deep rough near the green or the tee.
        const inside = T.ROUGH_APRON_YD - (kept[i] * g.cell + w);
        if (inside > -T.ROUGH_APRON_MARGIN_YD) depth = Math.min(depth, deepYd - Math.min(inside, T.ROUGH_APRON_MARGIN_YD));
      }
      data[i] = Math.max(0, Math.min(255, Math.round(depth / unit)));
    }
  }
  return { data, unit, firstCutYd, deepYd };
}

/** The cut for a depth in yards. */
export function roughCutOf(rough: HoleRough, depthYd: number): Surface {
  if (depthYd < rough.firstCutYd) return Surface.FirstCut;
  return depthYd >= rough.deepYd ? Surface.DeepRough : Surface.Rough;
}

/** The cut of rough in grid cell `index` (only meaningful where the grid says Rough). */
export function roughCutAt(rough: HoleRough, index: number): Surface {
  return roughCutOf(rough, rough.data[index] * rough.unit);
}

/**
 * Depth into the rough at (x, y) in yards, bilinear between cell centres (clamped at the grid's
 * edge), so the lines between cuts are smooth for drawing. 0 on a hole without cuts.
 */
export function roughDepthAt(hole: Pick<Hole, 'grid' | 'rough'>, x: number, y: number): number {
  const ro = hole.rough;
  if (!ro) return 0;
  const g = hole.grid;
  if (g.cols < 2 || g.rows < 2) return g.cols && g.rows ? ro.data[0] * ro.unit : 0;
  const fx = Math.min(g.cols - 1, Math.max(0, x / g.cell - 0.5));
  const fy = Math.min(g.rows - 1, Math.max(0, y / g.cell - 0.5));
  const c = Math.min(g.cols - 2, Math.floor(fx));
  const r = Math.min(g.rows - 2, Math.floor(fy));
  const u = fx - c;
  const v = fy - r;
  const i = r * g.cols + c;
  const a = ro.data[i], b = ro.data[i + 1], cc = ro.data[i + g.cols], d = ro.data[i + g.cols + 1];
  return (a + (b - a) * u + (cc - a) * v + (a - b - cc + d) * u * v) * ro.unit;
}
