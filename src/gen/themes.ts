// Course themes: one style shared by the first 18 holes of a day's course, so the round plays like
// one course and not a shuffle. A theme reshapes the player's tier profile, never replaces it:
// easy stays easy, pro stays pro, but a links day is open and windy on every tier.
import type { CourseTheme } from '../core/types';
import type { TierProfile } from './tuning';

const chance = (x: number): number => Math.min(1, Math.max(0, x));

/** Scales every par's length range, keeping whole yards. */
function scaleLengths(p: TierProfile, k: number): TierProfile['parLengthYd'] {
  const s = ([lo, hi]: readonly [number, number]): [number, number] => [Math.round(lo * k), Math.round(hi * k)];
  return { 3: s(p.parLengthYd[3]), 4: s(p.parLengthYd[4]), 5: s(p.parLengthYd[5]) };
}

/** Theme tuning, as changes to a tier profile (DESIGN 7, TUNING "Course themes"). */
const THEMES: Readonly<Record<CourseTheme, (p: TierProfile) => TierProfile>> = {
  // Seaside links: wide open, few trees, the wind up, pot bunkers, low rolling dunes.
  links: (p) => ({
    ...p,
    windScale: p.windScale * 1.5,
    fairwayScale: p.fairwayScale * 1.12,
    corridorScale: p.corridorScale * 1.15,
    greenScale: p.greenScale * 1.08,
    potBunkerChance: chance(p.potBunkerChance + 0.35),
    waterBonus: p.waterBonus - 0.2,
    lateralWaterChance: 0,
    treeScale: 0.15,
    treeBonus: 0,
    treeLineChance: 0,
    climbScale: 0.5,
    moundScale: 1.6,
  }),
  // Lakeside: water in play on most holes, ponds guarding par 3 greens, a little less sand.
  lakes: (p) => ({
    ...p,
    waterBonus: p.waterBonus + 0.4,
    lateralWaterChance: chance(p.lateralWaterChance + 0.35),
    frontPondShare: Math.max(p.frontPondShare, 0.75),
    extraPondChance: 0.5,
    lzBunkerBonus: p.lzBunkerBonus - 0.1,
  }),
  // Sandbelt: sand pinching the landing zones and wrapping the greens, dry (no water), few trees.
  sandbelt: (p) => ({
    ...p,
    lzBunkerBonus: p.lzBunkerBonus + 0.3,
    lzBunkerPairBonus: p.lzBunkerPairBonus + 0.3,
    greenBunkerBonus: p.greenBunkerBonus + 2,
    frontBunkerChance: chance(p.frontBunkerChance + 0.3),
    potBunkerChance: chance(p.potBunkerChance + 0.35),
    waterBonus: p.waterBonus - 0.3,
    lateralWaterChance: 0,
    treeScale: 0.6,
    treeLineChance: p.treeLineChance * 0.3,
  }),
  // Woodland: the tree-heavy holes of the Trees setting (tiers.ts adds them).
  woodland: (p) => p,
  // Highlands: big climbs and drops, rumpled ground, more doglegs, a stiffer breeze.
  highlands: (p) => ({
    ...p,
    climbScale: 1.6,
    moundScale: 1.25,
    doglegChanceBonus: p.doglegChanceBonus + 0.15,
    windScale: p.windScale * 1.2,
  }),
  // Target golf: short holes to small, contoured greens; precision over power.
  target: (p) => ({
    ...p,
    parLengthYd: scaleLengths(p, 0.86),
    greenScale: p.greenScale * 0.85,
    greenContourChance: chance(p.greenContourChance + 0.35),
    greenContourScale: p.greenContourScale * 1.15,
    fairwayScale: p.fairwayScale * 0.92,
    frontBunkerChance: chance(p.frontBunkerChance + 0.1),
  }),
};

/** The tier profile restyled by a course theme; unchanged when there is none. */
export function themeProfile(p: TierProfile, theme?: CourseTheme): TierProfile {
  return theme ? THEMES[theme](p) : p;
}
