import { describe, expect, it } from 'vitest';
import type { GreenTier, Hole, Tier } from '../core/types';
import { len } from '../core/vec';
import { fieldSlope, onTierBank, tierField } from './green';
import { checkFairness, generateHole } from './index';
import { CUP_BANK_CLEAR_YD, GREEN_MAX_SLOPE } from './tuning';

const cache = new Map<Tier, Hole[]>();
const holes = (tier: Tier): Hole[] => {
  if (!cache.has(tier)) {
    const out: Hole[] = [];
    for (const seed of [11, 2024, 77777]) for (let i = 0; i < 18; i++) out.push(generateHole(seed, i, tier));
    cache.set(tier, out);
  }
  return cache.get(tier)!;
};

describe('green contours', () => {
  it('tier slope is the downhill gradient of tier height, and zero off the bank', () => {
    const tiers: GreenTier[] = [{ pos: { x: 10, y: 4 }, radius: 6, width: 3, height: 0.25 }];
    const at = (x: number, y: number) => tierField(tiers, x, y, { h: 0, x: 0, y: 0 });
    const e = 1e-4;
    for (const [x, y] of [[15.5, 4], [10, 9.2], [14, 8], [6, 1]]) {
      const s = at(x, y);
      expect(s.x).toBeCloseTo(-(at(x + e, y).h - at(x - e, y).h) / (2 * e), 6);
      expect(s.y).toBeCloseTo(-(at(x, y + e).h - at(x, y - e).h) / (2 * e), 6);
    }
    expect(at(10, 4).h).toBe(0.25); // on the shelf
    expect(at(30, 4).h).toBe(0); // below it
    expect(len(at(10, 5))).toBe(0);
    expect(onTierBank({ tiers }, { x: 16, y: 4 })).toBe(true);
    expect(onTierBank({ tiers }, { x: 10, y: 4 })).toBe(false);
  });

  it('easy greens stay plain; medium and hard greens often carry a feature, hard more often', () => {
    const share = (tier: Tier): number => holes(tier).filter((h) => h.green.tiers).length / 54;
    expect(holes('easy').some((h) => 'tiers' in h.green)).toBe(false);
    expect(share('medium')).toBeGreaterThan(0.3);
    expect(share('hard')).toBeGreaterThan(share('medium'));
  });

  it('contoured greens are fair: cups sit flat and clear of every bank', () => {
    for (const hole of holes('hard')) {
      if (!hole.green.tiers) continue;
      const where = `seed ${hole.courseSeed} hole ${hole.index}`;
      expect(checkFairness(hole), where).toEqual([]);
      expect(onTierBank(hole.green, hole.cup, CUP_BANK_CLEAR_YD - 0.01), where).toBe(false);
      expect(len(fieldSlope(hole.green, hole.cup)), where).toBeLessThanOrEqual(GREEN_MAX_SLOPE);
    }
  });

  it('a bank may be steeper than the green max, but only on the bank', () => {
    const hole = generateHole(2024, 3, 'hard');
    const steep = (tiers: GreenTier[]): string[] => checkFairness({ ...hole, green: { ...hole.green, tiers } });
    const c = hole.cup;
    // A shelf whose bank (10%) runs past the cup: fine. The same rise on a bank 4x narrower: too steep.
    expect(steep([{ pos: c, radius: 4, width: 3, height: 0.2 }])).not.toContain('green-too-steep');
    expect(steep([{ pos: c, radius: 4, width: 0.75, height: 0.2 }])).toContain('green-too-steep');
  });
});
