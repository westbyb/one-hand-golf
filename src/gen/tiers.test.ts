import { beforeAll, describe, expect, it } from 'vitest';
import type { Hole, Tier } from '../core/types';
import { checkFairness, generateHole, generateHoleInfo } from './index';
import { MAX_ATTEMPTS, TIER_PROFILES } from './tuning';

const COURSES = [11, 2024, 77777, 42];
const HOLES = 18;
const TIERS: Tier[] = ['easy', 'medium', 'hard'];

const gens = new Map<Tier, { hole: Hole; attempts: number }[]>();

beforeAll(() => {
  for (const tier of TIERS) {
    const list: { hole: Hole; attempts: number }[] = [];
    for (const seed of COURSES) for (let i = 0; i < HOLES; i++) list.push(generateHoleInfo(seed, i, tier));
    gens.set(tier, list);
  }
});

const holes = (tier: Tier): Hole[] => gens.get(tier)!.map((g) => g.hole);
const avg = (tier: Tier, f: (h: Hole) => number): number => holes(tier).reduce((s, h) => s + f(h), 0) / holes(tier).length;
const greenArea = (h: Hole): number => {
  const p = h.shapes.green;
  let a = 0;
  for (let i = 0; i < p.length; i++) {
    const q = p[(i + 1) % p.length];
    a += p[i].x * q.y - q.x * p[i].y;
  }
  return Math.abs(a) / 2;
};

describe('difficulty tiers', () => {
  it('easy is the original course, unchanged', () => {
    for (let i = 0; i < 6; i++) expect(generateHole(2024, i, 'easy')).toEqual(generateHole(2024, i));
  });

  it('medium and hard holes are fair, rarely fall back, and keep their tee lengths', () => {
    for (const tier of ['medium', 'hard'] as const) {
      const list = gens.get(tier)!;
      const fallbacks = list.filter((g) => g.attempts > MAX_ATTEMPTS).length;
      expect(fallbacks).toBeLessThan(list.length * 0.05);
      for (const { hole } of list) {
        expect(checkFairness(hole)).toEqual([]);
        const [lo, hi] = TIER_PROFILES[tier].parLengthYd[hole.par];
        expect(hole.lengthYd).toBeGreaterThanOrEqual(lo);
        expect(hole.lengthYd).toBeLessThanOrEqual(hi);
      }
    }
  });

  it('each tier is longer, smaller on the greens and more hazardous than the one below', () => {
    const hazards = (h: Hole): number => h.shapes.bunkers.length + 2 * h.shapes.water.length;
    for (const [lower, upper] of [['easy', 'medium'], ['medium', 'hard']] as const) {
      expect(avg(upper, (h) => h.lengthYd)).toBeGreaterThan(avg(lower, (h) => h.lengthYd));
      expect(avg(upper, greenArea)).toBeLessThan(avg(lower, greenArea));
      expect(avg(upper, hazards)).toBeGreaterThan(avg(lower, hazards));
      expect(avg(upper, (h) => h.wind.speedMph)).toBeGreaterThan(avg(lower, (h) => h.wind.speedMph));
    }
  });

  it('hard hole 1 is already a test: it does not start gentle', () => {
    const firsts = holes('hard').filter((h) => h.index === 0);
    expect(firsts.some((h) => h.shapes.bunkers.length >= 3 || h.shapes.water.length > 0)).toBe(true);
  });
});
