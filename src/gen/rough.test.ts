import { beforeAll, describe, expect, it } from 'vitest';
import type { Hole } from '../core/types';
import { Surface } from '../core/types';
import { generateHole } from './index';
import { makeGrid } from './raster';
import { buildRough, cellDistance, roughCutAt, roughCutOf, roughDepthAt } from './rough';
import { ROUGH_APRON_YD, ROUGH_DEEP_WOBBLE_YD, ROUGH_DEEP_YD, ROUGH_FIRST_CUT_YD } from './tuning';

const SEEDS = [11, 2024, 77777];
const HOLES_PER_SEED = 8;
const holes: Hole[] = [];

beforeAll(() => {
  for (const seed of SEEDS) for (let i = 0; i < HOLES_PER_SEED; i++) holes.push(generateHole(seed, i));
});

/** A 60 x 80 grid of rough with a fairway strip down columns 10..19 and a green at the top of it. */
function stripGrid(): Hole['grid'] {
  const g = makeGrid(60, 80, 1);
  for (let r = 0; r < g.rows; r++) for (let c = 10; c < 20; c++) g.data[r * g.cols + c] = r < 6 ? Surface.Green : Surface.Fairway;
  return g;
}

describe('cellDistance', () => {
  it('is the straight-line distance to the nearest source cell', () => {
    const g = makeGrid(40, 30, 1);
    const at = (c: number, r: number): number => r * g.cols + c;
    g.data[at(5, 5)] = Surface.Fairway;
    g.data[at(30, 20)] = Surface.Green;
    const d = cellDistance(g, new Set([Surface.Fairway, Surface.Green]));
    expect(d[at(5, 5)]).toBe(0);
    expect(d[at(8, 9)]).toBeCloseTo(5, 5);
    expect(d[at(30, 12)]).toBeCloseTo(8, 5);
    let worst = 0;
    for (let r = 0; r < g.rows; r++)
      for (let c = 0; c < g.cols; c++)
        worst = Math.max(worst, Math.abs(d[at(c, r)] - Math.min(Math.hypot(c - 5, r - 5), Math.hypot(c - 30, r - 20))));
    expect(worst).toBeLessThan(1e-4);
  });

  it('is huge everywhere on a grid with no source', () => {
    const d = cellDistance(makeGrid(6, 4, 1), new Set([Surface.Fairway]));
    expect(Math.min(...d)).toBeGreaterThan(1000);
  });
});

describe('buildRough', () => {
  it('lays an even first cut beside the fairway, then rough, then deep rough far out', () => {
    const grid = stripGrid();
    const rough = buildRough({ grid, courseSeed: 5, index: 2 }, 0.5);
    const cut = (c: number, r: number): Surface => roughCutAt(rough, r * grid.cols + c);
    expect(rough.firstCutYd).toBeCloseTo((ROUGH_FIRST_CUT_YD[0] + ROUGH_FIRST_CUT_YD[1]) / 2, 9);
    expect(rough.deepYd).toBeCloseTo((ROUGH_DEEP_YD[0] + ROUGH_DEEP_YD[1]) / 2, 9);
    for (let r = 0; r < grid.rows; r++) {
      // Column 20 is the first rough cell right of the strip: depth 1, 2, 3...
      expect(rough.data[r * grid.cols + 20] * rough.unit).toBeCloseTo(1, 9);
      for (let k = 0; k < Math.ceil(rough.firstCutYd) - 1; k++) expect(cut(20 + k, r)).toBe(Surface.FirstCut);
      expect(cut(20 + Math.ceil(rough.firstCutYd), r)).toBe(Surface.Rough);
    }
    // Far from the fairway and outside the green's apron it is deep, whatever the wander does.
    const far = Math.ceil(rough.deepYd + ROUGH_DEEP_WOBBLE_YD) + 20;
    expect(far).toBeLessThan(grid.cols);
    for (let r = Math.ceil(ROUGH_APRON_YD + ROUGH_DEEP_WOBBLE_YD) + 8; r < grid.rows; r++) expect(cut(far, r)).toBe(Surface.DeepRough);
  });

  it('keeps deep rough away from the green', () => {
    const grid = stripGrid();
    const rough = buildRough({ grid, courseSeed: 5, index: 2 }, 1);
    const near = ROUGH_APRON_YD - ROUGH_DEEP_WOBBLE_YD - 1;
    let deepNear = 0;
    for (let r = 0; r < grid.rows; r++)
      for (let c = 0; c < grid.cols; c++) {
        const toGreen = Math.hypot(Math.max(10 - c, 0, c - 19), Math.max(0, r - 5));
        if (toGreen < near && roughCutAt(rough, r * grid.cols + c) === Surface.DeepRough) deepNear++;
      }
    expect(deepNear).toBe(0);
  });

  it('harder holes have a narrower first cut and nearer deep rough', () => {
    const grid = stripGrid();
    const easy = buildRough({ grid, courseSeed: 1, index: 0 }, 0);
    const hard = buildRough({ grid, courseSeed: 1, index: 0 }, 1);
    expect(hard.firstCutYd).toBeLessThan(easy.firstCutYd);
    expect(hard.deepYd).toBeLessThan(easy.deepYd);
    const count = (ro: typeof easy, s: Surface): number => {
      let n = 0;
      for (let i = 0; i < grid.data.length; i++) if (grid.data[i] === Surface.Rough && roughCutAt(ro, i) === s) n++;
      return n;
    };
    expect(count(hard, Surface.DeepRough)).toBeGreaterThan(count(easy, Surface.DeepRough));
    expect(count(hard, Surface.FirstCut)).toBeLessThan(count(easy, Surface.FirstCut));
  });

  it('is the same for the same hole and differs between holes', () => {
    const grid = stripGrid();
    const a = buildRough({ grid, courseSeed: 9, index: 3 }, 0.5);
    const b = buildRough({ grid, courseSeed: 9, index: 3 }, 0.5);
    const c = buildRough({ grid, courseSeed: 9, index: 4 }, 0.5);
    expect(Array.from(a.data)).toEqual(Array.from(b.data));
    expect(Array.from(a.data)).not.toEqual(Array.from(c.data));
  });

  it('roughCutOf splits depth at the two lines', () => {
    const ro = { data: new Uint8Array(1), unit: 0.25, firstCutYd: 4, deepYd: 18 };
    expect(roughCutOf(ro, 0)).toBe(Surface.FirstCut);
    expect(roughCutOf(ro, 3.99)).toBe(Surface.FirstCut);
    expect(roughCutOf(ro, 4)).toBe(Surface.Rough);
    expect(roughCutOf(ro, 17.99)).toBe(Surface.Rough);
    expect(roughCutOf(ro, 18)).toBe(Surface.DeepRough);
  });

  it('roughDepthAt is smooth between cell centres and 0 without cuts', () => {
    const grid = stripGrid();
    const hole = { grid, rough: buildRough({ grid, courseSeed: 5, index: 2 }, 0.5) };
    expect(roughDepthAt(hole, 20.5, 40.5)).toBeCloseTo(1, 9);
    expect(roughDepthAt(hole, 21, 40.5)).toBeCloseTo(1.5, 9);
    expect(roughDepthAt(hole, 15.5, 40.5)).toBe(0);
    expect(roughDepthAt(hole, -50, -50)).toBe(hole.rough.data[0] * hole.rough.unit);
    expect(roughDepthAt({ grid }, 30, 40)).toBe(0);
  });
});

describe('generated holes', () => {
  it('every hole has cuts covering its grid', () => {
    for (const h of holes) {
      expect(h.rough).toBeDefined();
      expect(h.rough!.data.length).toBe(h.grid.data.length);
      expect(h.rough!.firstCutYd).toBeLessThan(h.rough!.deepYd);
    }
  });

  it('every hole has all three cuts, with ordinary rough always between the other two', () => {
    for (const h of holes) {
      const g = h.grid;
      const ro = h.rough!;
      const n = [0, 0, 0];
      let jumps = 0; // first cut touching deep rough
      const kind = (i: number): number => {
        const s = roughCutAt(ro, i);
        return s === Surface.FirstCut ? 0 : s === Surface.Rough ? 1 : 2;
      };
      for (let r = 0; r < g.rows; r++)
        for (let c = 0; c < g.cols; c++) {
          const i = r * g.cols + c;
          if (g.data[i] !== Surface.Rough) continue;
          const k = kind(i);
          n[k]++;
          if (c + 1 < g.cols && g.data[i + 1] === Surface.Rough && Math.abs(kind(i + 1) - k) > 1) jumps++;
          if (r + 1 < g.rows && g.data[i + g.cols] === Surface.Rough && Math.abs(kind(i + g.cols) - k) > 1) jumps++;
        }
      expect(jumps).toBe(0);
      const total = n[0] + n[1] + n[2];
      expect(n[0] / total).toBeGreaterThan(0.02);
      expect(n[1] / total).toBeGreaterThan(0.1);
      expect(n[2] / total).toBeGreaterThan(0.1);
    }
  });

  it('the grid itself still stores every cut as plain rough', () => {
    for (const h of holes) expect(h.grid.data.reduce((m, v) => Math.max(m, v), 0)).toBeLessThanOrEqual(Surface.OutOfBounds);
  });
});
