import { beforeAll, describe, expect, it } from 'vitest';
import type { Hole } from '../core/types';
import { Surface } from '../core/types';
import { add, dist, len, norm, perp, scale, sub } from '../core/vec';
import { distToPolygonEdge, offsetRadial } from './geom';
import { fillPolygon } from './raster';
import {
  checkFairness,
  difficultyAt,
  generateFallbackHole,
  generateHole,
  generateHoleInfo,
  greenSlopeAt,
  surfaceAt,
} from './index';
import { GREEN_MAX_SLOPE, MAX_ATTEMPTS, PAR_LENGTH_YD } from './tuning';

const COURSES = [11, 2024, 77777, 3, 990001, 42, 5150, 31337, 8, 123456];
const HOLES_PER_COURSE = 30;

interface Gen {
  seed: number;
  hole: Hole;
  attempts: number;
}
const gens: Gen[] = [];
let avgMs = 0;

beforeAll(() => {
  const t0 = performance.now();
  for (const seed of COURSES) {
    for (let i = 0; i < HOLES_PER_COURSE; i++) gens.push({ seed, ...generateHoleInfo(seed, i) });
  }
  avgMs = (performance.now() - t0) / gens.length;
});

/** Collects paths of numbers that are not finite. */
function badNumbers(value: unknown, path: string, out: string[]): void {
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) out.push(path);
  } else if (Array.isArray(value)) {
    value.forEach((v, i) => badNumbers(v, `${path}[${i}]`, out));
  } else if (value && typeof value === 'object' && !ArrayBuffer.isView(value)) {
    for (const [k, v] of Object.entries(value)) badNumbers(v, `${path}.${k}`, out);
  }
}

describe('generateHole determinism', () => {
  it('same seed and index gives a deeply equal hole', () => {
    for (const [seed, i] of [[1234, 0], [1234, 5], [99, 17], [7, 40]]) {
      expect(generateHole(seed, i)).toEqual(generateHole(seed, i));
    }
  });

  it('different index or seed gives a different hole', () => {
    expect(generateHole(1234, 6)).not.toEqual(generateHole(1234, 5));
    expect(generateHole(1235, 5)).not.toEqual(generateHole(1234, 5));
  });

  it('regenerates any hole alone, independent of call order', () => {
    const late = generateHole(555, 25);
    generateHole(556, 3);
    expect(generateHole(555, 25)).toEqual(late);
  });
});

describe('par and length over 300 holes', () => {
  it('matches the 25/50/25 mix and the length ranges', () => {
    const counts = { 3: 0, 4: 0, 5: 0 };
    for (const { hole } of gens) {
      counts[hole.par]++;
      const [lo, hi] = PAR_LENGTH_YD[hole.par];
      expect(hole.lengthYd).toBeGreaterThanOrEqual(lo);
      expect(hole.lengthYd).toBeLessThanOrEqual(hi);
      // lengthYd is tee to cup along the centreline.
      const line = [...hole.centerline.slice(0, -1), hole.cup];
      let along = 0;
      for (let k = 1; k < line.length; k++) along += dist(line[k - 1], line[k]);
      expect(Math.abs(along - hole.lengthYd)).toBeLessThan(1);
      // Par 3: tee and green only; par 4: one landing zone; par 5: two.
      expect(hole.centerline.length).toBe(hole.par - 1);
    }
    const n = gens.length;
    console.log(`par mix: 3=${counts[3]} 4=${counts[4]} 5=${counts[5]} of ${n}`);
    expect(counts[3] / n).toBeGreaterThan(0.18);
    expect(counts[3] / n).toBeLessThan(0.32);
    expect(counts[4] / n).toBeGreaterThan(0.42);
    expect(counts[4] / n).toBeLessThan(0.58);
    expect(counts[5] / n).toBeGreaterThan(0.18);
    expect(counts[5] / n).toBeLessThan(0.32);
  });

  it('never has three equal pars in a row', () => {
    for (let k = 2; k < gens.length; k++) {
      if (gens[k].seed !== gens[k - 2].seed) continue;
      const [a, b, c] = [gens[k - 2].hole.par, gens[k - 1].hole.par, gens[k].hole.par];
      expect(a === b && b === c, `course ${gens[k].seed} hole ${gens[k].hole.index}`).toBe(false);
    }
  });
});

describe('fairness over 300 holes', () => {
  it('passes every check in 6.3 with tee, cup and numbers sane', () => {
    for (const { seed, hole } of gens) {
      const where = `course ${seed} hole ${hole.index}`;
      expect(checkFairness(hole), where).toEqual([]);
      expect(surfaceAt(hole, hole.tee), where).toBe(Surface.Tee);
      expect(surfaceAt(hole, hole.cup), where).toBe(Surface.Green);
      expect(distToPolygonEdge(hole.cup, hole.shapes.green), where).toBeGreaterThanOrEqual(4);
      expect(len(greenSlopeAt(hole, hole.cup)), where).toBeLessThanOrEqual(GREEN_MAX_SLOPE);
      expect(hole.wind.speedMph).toBeGreaterThanOrEqual(0);
      expect(hole.wind.speedMph).toBeLessThanOrEqual(15);
      expect(hole.grid.data.length).toBe(hole.grid.cols * hole.grid.rows);
      const bad: string[] = [];
      badNumbers(hole, 'hole', bad);
      expect(bad, where).toEqual([]);
    }
    const hist = new Map<number, number>();
    for (const g of gens) hist.set(g.attempts, (hist.get(g.attempts) ?? 0) + 1);
    console.log('attempts histogram', [...hist.entries()].sort((a, b) => a[0] - b[0]));
  });

  it('greenSlopeAt is zero off the green and the outside of bounds is out of bounds', () => {
    const { hole } = gens[0];
    expect(greenSlopeAt(hole, hole.tee)).toEqual({ x: 0, y: 0 });
    expect(surfaceAt(hole, { x: -5, y: -5 })).toBe(Surface.OutOfBounds);
    expect(surfaceAt(hole, { x: 1, y: 1 })).toBe(Surface.OutOfBounds);
  });

  it('each check catches a broken hole', () => {
    const base = gens.find((g) => g.hole.par === 4)!.hole;
    const broken = (edit: (h: Hole) => void): string[] => {
      const h = structuredClone(base);
      edit(h);
      return checkFairness(h);
    };
    const tee = base.tee;
    const lz = base.centerline[1];
    const dir = norm(sub(lz, tee));
    const n = perp(dir);
    const band = (s0: number, s1: number, w: number) => [
      add(add(tee, scale(dir, s0)), scale(n, w)),
      add(add(tee, scale(dir, s1)), scale(n, w)),
      add(add(tee, scale(dir, s1)), scale(n, -w)),
      add(add(tee, scale(dir, s0)), scale(n, -w)),
    ];
    expect(broken((h) => h.trees.push({ pos: add(tee, scale(dir, 20)), radius: 3, height: 10 }))).toContain(
      'tree-on-tee-line',
    );
    expect(broken((h) => fillPolygon(h.grid, band(10, 200, 200), Surface.Water))).toContain('forced-carry');
    expect(broken((h) => fillPolygon(h.grid, band(10, 200, 200), Surface.Water))).not.toContain('landing-zone-wet');
    expect(broken((h) => fillPolygon(h.grid, band(dist(tee, lz) - 5, dist(tee, lz) + 5, 4), Surface.Water))).toContain(
      'landing-zone-wet',
    );
    expect(broken((h) => fillPolygon(h.grid, band(dist(tee, lz) - 5, dist(tee, lz) + 5, 30), Surface.Sand))).toContain(
      'narrow-landing-0',
    );
    expect(broken((h) => (h.cup = { ...h.shapes.green[0] }))).toContain('cup-near-edge');
    expect(
      broken((h) => {
        const c = h.centerline[h.centerline.length - 1];
        fillPolygon(h.grid, offsetRadial(h.shapes.green, c, 8), Surface.Sand);
        fillPolygon(h.grid, h.shapes.green, Surface.Green);
      }),
    ).toContain('green-closed');
    expect(broken((h) => (h.green.tilt = { x: 6, y: 0 }))).toContain('green-too-steep');
  });

  it('the plain fallback template is fair and hazard-light', () => {
    for (let i = 0; i < 6; i++) {
      const hole = generateFallbackHole(321, i);
      expect(checkFairness(hole)).toEqual([]);
      expect(hole.shapes.water).toEqual([]);
      expect(hole.shapes.bunkers).toEqual([]);
    }
  });

  it('rarely needs the fallback', () => {
    const fallbacks = gens.filter((g) => g.attempts > MAX_ATTEMPTS).length;
    expect(fallbacks).toBeLessThan(gens.length * 0.02);
  });
});

describe('difficulty (6.4)', () => {
  it('rises from 0 over 18 holes, then wobbles between 0.6 and 1', () => {
    expect(difficultyAt(9, 0)).toBe(0);
    expect(difficultyAt(9, 17)).toBeCloseTo(1);
    for (let i = 1; i < 18; i++) expect(difficultyAt(9, i)).toBeGreaterThan(difficultyAt(9, i - 1));
    for (let i = 18; i < 200; i++) {
      expect(difficultyAt(9, i)).toBeGreaterThanOrEqual(0.6 - 1e-9);
      expect(difficultyAt(9, i)).toBeLessThanOrEqual(1 + 1e-9);
    }
  });

  it('hole 1 is gentle: no water, light wind', () => {
    for (const { hole } of gens.filter((g) => g.hole.index === 0)) {
      expect(hole.shapes.water).toEqual([]);
      expect(hole.wind.speedMph).toBeLessThanOrEqual(5);
    }
  });
});

describe('performance', () => {
  it('generates holes in reasonable time', () => {
    console.log(`average generation time: ${avgMs.toFixed(1)} ms per hole`);
    expect(avgMs).toBeLessThan(200);
  });
});
