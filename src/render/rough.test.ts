import { describe, expect, it } from 'vitest';
import { Surface } from '../core/types';
import type { Hole } from '../core/types';
import { makeHole } from '../sim/testing';
import { NoiseLattice } from './noise';
import * as P from './palette';
import { roughPixels } from './rough';

const SIZE = 80; // yards, square fixture
const PPY = 4; // pixels per yard
const N = SIZE * PPY;
const FIRST_YD = 4;
const DEEP_YD = 18;

/** All rough, with depth set per cell from its centre (x, y) in yards. */
function hole(depthAt: (x: number, y: number) => number): Hole {
  const h = makeHole({ width: SIZE, height: SIZE, base: Surface.Rough });
  const unit = 0.25;
  const data = new Uint8Array(SIZE * SIZE);
  for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) data[r * SIZE + c] = Math.min(255, Math.max(0, depthAt(c + 0.5, r + 0.5) / unit));
  h.rough = { data, unit, firstCutYd: FIRST_YD, deepYd: DEEP_YD };
  return h;
}

const bake = (h: Hole, sunX = 1, sunY = 0): Uint8ClampedArray => roughPixels(h, 99, 0, 0, SIZE, SIZE, N, N, sunX, sunY)!;

/** Mean [r, g, b] over the pixel rect [x0, x1) x [y0, y1), given in yards. */
function meanRgb(px: Uint8ClampedArray, x0: number, y0: number, x1: number, y1: number): [number, number, number] {
  const sum = [0, 0, 0];
  let n = 0;
  for (let y = y0 * PPY; y < y1 * PPY; y++)
    for (let x = x0 * PPY; x < x1 * PPY; x++) {
      for (let k = 0; k < 3; k++) sum[k] += px[(y * N + x) * 4 + k];
      n++;
    }
  return [sum[0] / n, sum[1] / n, sum[2] / n];
}
const light = (c: readonly number[]): number => (c[0] + c[1] + c[2]) / 3;
const hex = (c: string): number[] => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));

/** Spread of brightness over the same kind of rect. */
function roughness(px: Uint8ClampedArray, x0: number, y0: number, x1: number, y1: number): number {
  const m = light(meanRgb(px, x0, y0, x1, y1));
  let s = 0;
  let n = 0;
  for (let y = y0 * PPY; y < y1 * PPY; y++)
    for (let x = x0 * PPY; x < x1 * PPY; x++) {
      const i = (y * N + x) * 4;
      s += ((px[i] + px[i + 1] + px[i + 2]) / 3 - m) ** 2;
      n++;
    }
  return Math.sqrt(s / n);
}

describe('rough cuts in the bake', () => {
  it('is null on a hole without cuts', () => {
    expect(roughPixels(makeHole({ width: SIZE, height: SIZE, base: Surface.Rough }), 1, 0, 0, SIZE, SIZE, 16, 16)).toBeNull();
  });

  it('is opaque everywhere and the same every time', () => {
    const h = hole((x) => x / 2);
    const a = bake(h);
    const b = bake(h);
    let same = true;
    let opaque = true;
    for (let i = 0; i < a.length; i++) {
      if (a[i] !== b[i]) same = false;
      if (i % 4 === 3 && a[i] !== 255) opaque = false;
    }
    expect(same).toBe(true);
    expect(opaque).toBe(true);
  });

  it('gives each cut its own colour', () => {
    // Depth grows to the right: first cut under 4 yd, deep rough from 18 yd.
    const px = bake(hole((x) => x / 2));
    const first = meanRgb(px, 1, 10, 6, 70); // depth 0.5..3
    const mid = meanRgb(px, 16, 10, 28, 70); // depth 8..14
    const deep = meanRgb(px, 50, 10, 76, 70); // depth 25..38
    const near = (got: number[], want: number[], tol: number): void => want.forEach((v, k) => expect(Math.abs(got[k] - v)).toBeLessThan(tol));
    near(first, hex(P.ROUGH_FIRST_CUT), 5);
    near(mid, hex(P.ROUGH), 5);
    // Deep rough: its own colour pulled a little toward the straw tips, a little darker for its own shade.
    near(deep, hex(P.ROUGH_DEEP), 12);
    expect(light(first)).toBeGreaterThan(light(mid));
  });

  it('longer cuts are tuftier', () => {
    const px = bake(hole((x) => x / 2));
    const first = roughness(px, 1, 10, 6, 70);
    const mid = roughness(px, 16, 10, 28, 70);
    const deep = roughness(px, 50, 10, 76, 70);
    expect(mid).toBeGreaterThan(first * 1.5);
    expect(deep).toBeGreaterThan(mid * 1.5);
  });

  it('taller grass lights its sun side and shades the shorter cut in its lee', () => {
    // A block of deep rough in columns 30..49, ordinary rough either side. Shadows fall toward +x.
    const px = bake(hole((x) => (x > 30 && x < 50 ? 30 : 10)));
    const open = light(meanRgb(px, 4, 10, 20, 70)); // ordinary rough well away from the block
    const lee = light(meanRgb(px, 50, 10, 51, 70)); // the yard just past the block, down-sun
    const sunSide = light(meanRgb(px, 29.75, 10, 30.25, 70)); // the block's edge toward the sun
    expect(lee).toBeLessThan(open * 0.93);
    expect(sunSide).toBeGreaterThan(open * 1.05);
    // Turn the sun round and the shadow moves to the other side.
    const back = bake(hole((x) => (x > 30 && x < 50 ? 30 : 10)), -1, 0);
    expect(light(meanRgb(back, 29, 10, 30, 70))).toBeLessThan(open * 0.93);
    expect(light(meanRgb(back, 49.75, 10, 50.25, 70))).toBeGreaterThan(open * 1.05);
  });

  it('flat first cut next to mown grass throws no shadow', () => {
    // Depth 0 (mown) left of x = 40, first cut right of it: both stand at the same height.
    const px = bake(hole((x) => (x < 40 ? 0 : 2)));
    const edge = light(meanRgb(px, 41, 10, 43, 70));
    const open = light(meanRgb(px, 50, 10, 70, 70));
    expect(Math.abs(edge - open)).toBeLessThan(open * 0.03);
  });
});

describe('rough cuts: ground that is painted over', () => {
  it('is left plain rough well inside other surfaces, and worked out up to a cell from any rough', () => {
    // Fairway everywhere but a strip of deep rough in columns 40..49.
    const h = makeHole({ width: SIZE, height: SIZE, base: Surface.Fairway, paints: [{ rect: [40, 0, 50, SIZE], surface: Surface.Rough }] });
    h.rough = { data: new Uint8Array(SIZE * SIZE).fill(120), unit: 0.25, firstCutYd: FIRST_YD, deepYd: DEEP_YD };
    const out = new Uint8ClampedArray(N * N * 4);
    expect(roughPixels(h, 99, 0, 0, SIZE, SIZE, N, N, 1, 0, out)).toBe(out);
    const plain = hex(P.ROUGH);
    const isPlain = (x: number, y: number): boolean => plain.every((v, k) => out[(y * PPY * N + x * PPY) * 4 + k] === v);
    expect(isPlain(10, 40)).toBe(true);
    expect(isPlain(70, 40)).toBe(true);
    // The strip itself is deep rough, tufted, so no long run of it is one flat colour.
    let flat = 0;
    for (let x = 41; x < 49; x++) if (isPlain(x, 40)) flat++;
    expect(flat).toBeLessThan(2);
    const deep = meanRgb(out, 42, 10, 48, 70);
    hex(P.ROUGH_DEEP).forEach((v, k) => expect(Math.abs(deep[k] - v)).toBeLessThan(12));
    // The fairway cell touching the strip is worked out too (the fairway's smooth edge may not cover it).
    expect(isPlain(39.5, 40)).toBe(false);
  });
});

describe('NoiseLattice', () => {
  it('stays in -1..1 and gives the same value at the same world point from any rect', () => {
    const a = new NoiseLattice(7, 0, 0, 100, 60, 1.7, 1.2);
    const b = new NoiseLattice(7, 30, 20, 25, 25, 1.7, 1.2);
    let worst = 0;
    let lo = Infinity;
    let hi = -Infinity;
    for (let y = 21; y < 44; y += 0.37)
      for (let x = 31; x < 54; x += 0.41) {
        const v = a.sample(x, y);
        worst = Math.max(worst, Math.abs(v - b.sample(x, y)));
        lo = Math.min(lo, v);
        hi = Math.max(hi, v);
      }
    expect(worst).toBeLessThan(1e-5);
    expect(lo).toBeGreaterThanOrEqual(-1);
    expect(hi).toBeLessThanOrEqual(1);
    expect(hi - lo).toBeGreaterThan(1);
  });

  it('covers every corner of its rect when turned', () => {
    for (const turn of [0, 0.5, 1.2, 2.1, -0.8]) {
      const n = new NoiseLattice(3, -12, 40, 90, 33, 0.55, turn);
      for (const [x, y] of [[-12, 40], [78, 40], [-12, 73], [78, 73], [33, 56]]) expect(Number.isFinite(n.sample(x, y))).toBe(true);
    }
  });
});
