import { describe, expect, it } from 'vitest';
import type { Hole, Tier } from '../core/types';
import { Surface } from '../core/types';
import { checkFairness, generateHole, surfaceAt } from './index';
import { TREE_BASE_FRAC } from './tuning';

// The Trees setting: the same course with far more, bigger trees (woods), on any tier.
const COURSES = [11, 2024];
const HOLES = 9;
const TIERS: Tier[] = ['easy', 'hard', 'proplus'];

const pairs: { tier: Tier; open: Hole; woods: Hole }[] = [];
for (const tier of TIERS) {
  for (const seed of COURSES) {
    for (let i = 0; i < HOLES; i++) pairs.push({ tier, open: generateHole(seed, i, tier), woods: generateHole(seed, i, tier, true) });
  }
}
const trees = (pick: (p: (typeof pairs)[number]) => Hole, tier: Tier): number =>
  pairs.filter((p) => p.tier === tier).reduce((n, p) => n + pick(p).trees.length, 0);

describe('woods holes', () => {
  it('are the same holes: par, tee, cup and green do not move', () => {
    for (const { open, woods } of pairs) {
      expect(woods.par).toBe(open.par);
      expect(woods.tee).toEqual(open.tee);
      expect(woods.cup).toEqual(open.cup);
      expect(woods.shapes.green).toEqual(open.shapes.green);
    }
  });

  it('have many more trees on every tier', () => {
    // Pro+ is tree-lined already, so it gains least.
    for (const tier of TIERS) expect(trees((p) => p.woods, tier)).toBeGreaterThan(trees((p) => p.open, tier) * (tier === 'proplus' ? 1.3 : 2));
    expect(trees((p) => p.woods, 'easy') / (COURSES.length * HOLES)).toBeGreaterThan(40);
  });

  it('pass the fairness checks, so the tee shot is never blocked', () => {
    for (const { woods } of pairs) expect(checkFairness(woods)).toEqual([]);
  });

  it('stand some trees in or over the fairway, never over the green or the tee', () => {
    let overFairway = 0;
    for (const { woods } of pairs) {
      for (const t of woods.trees) {
        let fairway = false;
        for (let k = 0; k < 8; k++) {
          const a = (Math.PI * 2 * k) / 8;
          const s = surfaceAt(woods, { x: t.pos.x + Math.cos(a) * t.radius * 0.85, y: t.pos.y + Math.sin(a) * t.radius * 0.85 });
          expect(s === Surface.Green || s === Surface.Tee).toBe(false);
          if (s === Surface.Fairway) fairway = true;
        }
        if (fairway) overFairway++;
      }
    }
    expect(overFairway / pairs.length).toBeGreaterThan(3);
  });

  it('give every tree, woods or not, a canopy with clear air under it', () => {
    for (const { open, woods } of pairs) {
      for (const t of [...open.trees, ...woods.trees]) {
        expect(t.base).toBeGreaterThanOrEqual(t.height * TREE_BASE_FRAC[0] - 1e-9);
        expect(t.base).toBeLessThanOrEqual(t.height * TREE_BASE_FRAC[1] + 1e-9);
      }
    }
  });

  it('woods off is the hole as it always was', () => {
    for (let i = 0; i < 4; i++) expect(generateHole(2024, i, 'hard', false)).toEqual(generateHole(2024, i, 'hard'));
  });
});
