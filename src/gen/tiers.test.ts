import { beforeAll, describe, expect, it } from 'vitest';
import type { Hole, Tier, Vec2 } from '../core/types';
import { checkFairness, generateHole, generateHoleInfo } from './index';
import { MAX_ATTEMPTS, TIER_PROFILES } from './tuning';

const COURSES = [11, 2024, 77777, 42];
const HOLES = 18;
const TIERS: Tier[] = ['easy', 'medium', 'hard', 'proplus'];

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

  it('medium, hard and pro+ holes are fair, rarely fall back, and keep their tee lengths', () => {
    for (const tier of ['medium', 'hard', 'proplus'] as const) {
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

  it('pro+ trades hard wind for course management: guarded landing zones and greens, tree-lined, calm', () => {
    const near = (q: Vec2, poly: Vec2[], d: number): boolean => poly.some((v) => Math.hypot(v.x - q.x, v.y - q.y) < d);
    // Sand within 30 y of the tee shot's landing zone (par 4s and 5s).
    const lzGuarded = (h: Hole): number => (h.par === 3 ? 0 : +h.shapes.bunkers.some((b) => near(h.centerline[1], b, 30)));
    // Sand or water on the approach line within 15 y of the front of the green.
    const frontGuarded = (h: Hole): number => {
      const g = h.centerline[h.centerline.length - 1];
      const prev = h.centerline[h.centerline.length - 2];
      const d = Math.hypot(prev.x - g.x, prev.y - g.y);
      const r = Math.max(...h.shapes.green.map((v) => Math.hypot(v.x - g.x, v.y - g.y)));
      const spot = (k: number): Vec2 => ({ x: g.x + ((prev.x - g.x) / d) * k, y: g.y + ((prev.y - g.y) / d) * k });
      return +[...h.shapes.bunkers, ...h.shapes.water].some((p) => near(spot(r + 6), p, 10) || near(spot(r + 12), p, 10));
    };
    const share = (tier: Tier, f: (h: Hole) => number, only = (_h: Hole): boolean => true): number => {
      const list = holes(tier).filter(only);
      return list.reduce((s, h) => s + f(h), 0) / list.length;
    };
    const long = (h: Hole): boolean => h.par !== 3;
    expect(share('proplus', lzGuarded, long)).toBeGreaterThan(share('hard', lzGuarded, long));
    expect(share('proplus', frontGuarded)).toBeGreaterThan(share('hard', frontGuarded) + 0.1);
    expect(avg('proplus', (h) => h.trees.length)).toBeGreaterThan(avg('hard', (h) => h.trees.length) * 1.5);
    expect(avg('proplus', (h) => h.wind.speedMph)).toBeLessThan(avg('medium', (h) => h.wind.speedMph));
  });

  it('hard hole 1 is already a test: it does not start gentle', () => {
    const firsts = holes('hard').filter((h) => h.index === 0);
    expect(firsts.some((h) => h.shapes.bunkers.length >= 3 || h.shapes.water.length > 0)).toBe(true);
  });
});
