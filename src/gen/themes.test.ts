import { describe, expect, it } from 'vitest';
import { COURSE_THEMES } from '../core/types';
import type { CourseTheme, Hole, Tier } from '../core/types';
import { checkFairness, generateHole } from './index';

// Course themes (themes.ts): the day's opening holes share a style on top of the player's tier.
const COURSES = [11, 2024];
const HOLES = 6;
const TIERS: Tier[] = ['easy', 'hard'];

const holes = new Map<string, Hole[]>();
for (const theme of [undefined, ...COURSE_THEMES]) {
  for (const tier of TIERS) {
    const list: Hole[] = [];
    for (const seed of COURSES) for (let i = 0; i < HOLES; i++) list.push(generateHole(seed, i, tier, false, theme));
    holes.set(`${theme ?? 'none'}:${tier}`, list);
  }
}
const of = (theme: CourseTheme | undefined, tier: Tier): Hole[] => holes.get(`${theme ?? 'none'}:${tier}`)!;
const total = (list: Hole[], f: (h: Hole) => number): number => list.reduce((n, h) => n + f(h), 0);
const relief = (h: Hole): number => {
  const d = h.terrain!.data;
  let lo = Infinity, hi = -Infinity;
  for (const v of d) {
    lo = Math.min(lo, v);
    hi = Math.max(hi, v);
  }
  return hi - lo;
};
const greenArea = (h: Hole): number => {
  const p = h.shapes.green;
  let a = 0;
  for (let i = 0; i < p.length; i++) {
    const q = p[(i + 1) % p.length];
    a += p[i].x * q.y - q.x * p[i].y;
  }
  return Math.abs(a) / 2;
};

describe('course themes', () => {
  it('pass the fairness checks on every tier', () => {
    for (const theme of COURSE_THEMES) for (const tier of TIERS) for (const h of of(theme, tier)) expect(checkFairness(h)).toEqual([]);
  });

  it('keep the course: same pars, so a theme restyles the holes without reshuffling them', () => {
    for (const theme of COURSE_THEMES) {
      for (const tier of TIERS) expect(of(theme, tier).map((h) => h.par)).toEqual(of(undefined, tier).map((h) => h.par));
    }
  });

  it('play to their style', () => {
    for (const tier of TIERS) {
      const plain = of(undefined, tier);
      const trees = (l: Hole[]): number => total(l, (h) => h.trees.length);
      const water = (l: Hole[]): number => total(l, (h) => h.shapes.water.length);
      const sand = (l: Hole[]): number => total(l, (h) => h.shapes.bunkers.length);
      // Links: open and windy, hardly a tree, low ground. Wind is rounded, so compare the max.
      expect(trees(of('links', tier))).toBeLessThan(trees(plain) * 0.5);
      expect(total(of('links', tier), (h) => h.wind.speedMph)).toBeGreaterThan(total(plain, (h) => h.wind.speedMph));
      expect(total(of('links', tier), relief)).toBeLessThan(total(plain, relief));
      // Lakeside: more water. Sandbelt: more sand, no water.
      expect(water(of('lakes', tier))).toBeGreaterThan(water(plain));
      expect(sand(of('sandbelt', tier))).toBeGreaterThan(sand(plain) * 1.3);
      expect(water(of('sandbelt', tier))).toBeLessThanOrEqual(water(plain));
      // Woodland: the Trees setting's forest.
      expect(trees(of('woodland', tier))).toBeGreaterThan(trees(plain) * 1.5);
      // Highlands: bigger hills.
      expect(total(of('highlands', tier), relief)).toBeGreaterThan(total(plain, relief) * 1.2);
      // Target golf: shorter holes to smaller greens.
      expect(total(of('target', tier), (h) => h.lengthYd)).toBeLessThan(total(plain, (h) => h.lengthYd) * 0.9);
      expect(total(of('target', tier), greenArea)).toBeLessThan(total(plain, greenArea));
    }
  });

  it('no theme is the hole as it always was', () => {
    for (let i = 0; i < 3; i++) expect(generateHole(2024, i, 'hard', false, undefined)).toEqual(generateHole(2024, i, 'hard'));
  });
});
