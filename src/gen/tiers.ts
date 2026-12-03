// Difficulty tiers (player setting): the profile for a tier, and the hazards only medium, hard
// and pro holes get. Easy profiles have zero chances, so easy holes never reach these.
import type { CourseTheme, Rng, Tier, Vec2 } from '../core/types';
import { add, angleOf, fromAngle, perp, scale } from '../core/vec';
import { distToPolygonEdge, pathAt, pointInPolygon, polygonsTouch, rayToPolygon, resample } from './geom';
import type { Layout } from './layout';
import { blob, ribbon } from './shapes';
import * as T from './tuning';
import type { TierProfile } from './tuning';
import { themeProfile } from './themes';
import { intRange, range, side } from './util';

/**
 * Tuning profile of a tier; easy when none is given. A course theme reshapes it (themes.ts), and
 * `woods` (the player's Trees setting, or a woodland theme) adds the tree-heavy set-up on top.
 */
export const tierProfile = (tier: Tier = 'easy', woods = false, theme?: CourseTheme): TierProfile => {
  const p = themeProfile(T.TIER_PROFILES[tier] ?? T.TIER_PROFILES.easy, theme);
  if (!woods && theme !== 'woodland') return p;
  return { ...p, woods: true, treeBonus: p.treeBonus + T.WOODS_TREE_BONUS, treeLineChance: Math.max(p.treeLineChance, T.WOODS_TREE_LINE_CHANCE) };
};

/** The course difficulty curve (0..1) squeezed into [floor, 1]; easy (floor 0) leaves it unchanged. */
export const tierDifficulty = (base: number, prof: TierProfile): number =>
  prof.diffFloor === 0 ? base : prof.diffFloor + (1 - prof.diffFloor) * base;

/** Adds the tier-only hazards to the hole's bunkers and water, keeping clear of what is there. */
export function tierHazards(rng: Rng, lay: Layout, bunkers: Vec2[][], ponds: Vec2[][]): void {
  ponds.push(...lateralWater(rng.fork('lateral'), lay, ponds));
  bunkers.push(...potBunkers(rng.fork('pots'), lay, ponds));
  bunkers.push(...frontBunker(rng.fork('front'), lay, bunkers, ponds));
}

const touchesAny = (poly: Vec2[], others: readonly Vec2[][]): boolean => others.some((o) => polygonsTouch(poly, o));

/** True when p keeps clear of every landing zone by at least d. */
const clearOfLz = (poly: Vec2[], lay: Layout, d: number): boolean =>
  lay.lz.every((p) => !pointInPolygon(p, poly) && distToPolygonEdge(p, poly) >= d);

/**
 * Small round pot bunkers in the fairway (St Andrews' Hell Bunker, Oakmont's Church Pews): a group
 * past each landing zone to catch long drives, and one short of the green on par 4s and 5s.
 */
export function potBunkers(rng: Rng, lay: Layout, water: readonly Vec2[][]): Vec2[][] {
  const chance = lay.tier.potBunkerChance;
  if (lay.plain || chance <= 0) return [];
  const spots = lay.lzS.map((s) => s + range(rng, T.POT_PAST_LZ_YD));
  if (lay.par !== 3) spots.push(lay.path.length - lay.greenRadius - range(rng, T.POT_SHORT_OF_GREEN_YD));
  const out: Vec2[][] = [];
  for (const s0 of spots) {
    if (rng.float() >= chance) continue;
    const count = intRange(rng, T.POT_COUNT);
    for (let i = 0; i < count; i++) {
      const s = Math.min(lay.path.length, Math.max(0, s0 + range(rng, T.POT_STAGGER_YD)));
      const { p, t } = pathAt(lay.path, s);
      const [hl, hr] = lay.halfAt(s);
      const sd = side(rng);
      const off = rng.range(0, (sd > 0 ? hl : hr) * T.POT_LATERAL_FRAC);
      const c = add(p, scale(perp(t), sd * off));
      const poly = blob(rng, c, range(rng, T.POT_RADIUS_YD), range(rng, T.POT_ASPECT), angleOf(t), T.POT_IRREGULARITY, T.BUNKER_POINTS);
      if (touchesAny(poly, [lay.fringe, lay.teePoly, ...water, ...out])) continue;
      if (!clearOfLz(poly, lay, T.POT_LZ_CLEAR_YD)) continue;
      out.push(poly);
    }
  }
  return out;
}

/**
 * A wide bunker squarely in front of the green (Augusta 12, Riviera 6): the run-up is shut, so the
 * approach has to carry onto the green. The sides stay open for the fairness check.
 */
export function frontBunker(rng: Rng, lay: Layout, bunkers: readonly Vec2[][], water: readonly Vec2[][]): Vec2[][] {
  const chance = lay.tier.frontBunkerChance;
  if (lay.plain || chance <= 0 || rng.float() >= chance) return [];
  for (let tries = 0; tries < T.FRONT_BUNKER_TRIES; tries++) {
    // Straight back down the approach from the green centre, give or take the arc.
    const dirAngle = lay.approach + Math.PI + rng.range(-T.FRONT_BUNKER_ARC, T.FRONT_BUNKER_ARC);
    const dir = fromAngle(dirAngle);
    const edge = rayToPolygon(lay.greenCentre, dir, lay.greenPoly);
    const r = range(rng, T.FRONT_BUNKER_RADIUS_YD);
    const aspect = range(rng, T.FRONT_BUNKER_ASPECT);
    const c = add(lay.greenCentre, scale(dir, edge + T.FRINGE_YD + (r / aspect) * T.GREEN_BUNKER_OFFSET));
    const poly = blob(rng, c, r, aspect, dirAngle + Math.PI / 2, T.BUNKER_IRREGULARITY, T.BUNKER_POINTS);
    if (touchesAny(poly, [lay.greenPoly, lay.teePoly, ...bunkers, ...water])) continue;
    if (!clearOfLz(poly, lay, T.POT_LZ_CLEAR_YD)) continue;
    return [poly];
  }
  return [];
}

/**
 * A long water hazard hugging one side of the fairway into the green (TPC Sawgrass 18, Doral 18).
 * It follows the fairway edge, so the safe line is always there but the miss on that side is wet.
 */
export function lateralWater(rng: Rng, lay: Layout, water: readonly Vec2[][]): Vec2[][] {
  const chance = lay.tier.lateralWaterChance;
  if (lay.plain || chance <= 0 || rng.float() >= chance) return [];
  for (let tries = 0; tries < T.LATERAL_TRIES; tries++) {
    const sd = side(rng);
    const s0 = range(rng, T.LATERAL_START_FRAC) * lay.path.length;
    const s1 = Math.min(lay.path.length, lay.path.length - range(rng, T.LATERAL_END_SHORT_YD));
    if (s1 <= s0) continue;
    const gap = range(rng, T.LATERAL_GAP_YD);
    const width = range(rng, T.LATERAL_WIDTH_YD);
    // The water's own centre line, offset off the fairway edge on side sd.
    const pts: Vec2[] = [];
    for (let s = s0; s <= s1; s += T.PATH_STEP_YD) {
      const { p, t } = pathAt(lay.path, s);
      const [hl, hr] = lay.halfAt(s);
      pts.push(add(p, scale(perp(t), sd * ((sd > 0 ? hl : hr) + gap + width / 2))));
    }
    if (pts.length < 2) continue;
    const mid = resample(pts, T.PATH_STEP_YD);
    const poly = ribbon(mid, 0, mid.length, () => [width / 2, width / 2]);
    const greenGap = Math.min(...poly.map((q) => distToPolygonEdge(q, lay.fringe)));
    if (polygonsTouch(poly, lay.fringe) || greenGap < T.LATERAL_GREEN_CLEAR_YD) continue;
    if (touchesAny(poly, [lay.teePoly, ...water]) || !clearOfLz(poly, lay, T.LATERAL_LZ_CLEAR_YD)) continue;
    return [poly];
  }
  return [];
}
