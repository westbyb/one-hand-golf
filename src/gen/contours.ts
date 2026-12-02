// Green contour features for medium and hard holes (tuning.ts "Green contours"): a two-tier shelf,
// a raised corner plateau, a false front, a crowned turtleback, a swale or a spine, each made of
// GreenTier arcs and ovals, which the green's warp (green.ts) then bends so none reads as a circle
// or a ruled line. Works in the green's own frame: centre at the origin, +x away from the approach.
import type { GreenTier, Rng, Vec2 } from '../core/types';
import { fromAngle, scale } from '../core/vec';
import { pointInPolygon } from './geom';
import * as T from './tuning';
import { range } from './util';

type Feature = keyof typeof T.GREEN_FEATURE_WEIGHTS;

/** Max of d/du of the bank profile u^3 (6u^2 - 15u + 10) on [0, 1], at u = 1/2: a bank's max slope is this * height / width. */
const TIER_MAX_GRAD = 1.875;

/** Highest rise a bank of width w may have so the tilt and bumps on top keep it under the bank max. */
const maxRise = (w: number): number =>
  ((T.GREEN_BANK_MAX_SLOPE * T.GREEN_SLOPE_SAFETY - T.GREEN_MAX_SLOPE) * w) / TIER_MAX_GRAD;

/** Distance from the green centre to its edge along angle a. */
function edgeDist(poly: Vec2[], a: number, radius: number): number {
  const d = fromAngle(a);
  let t = 0;
  while (t < radius * T.GREEN_EDGE_SEARCH_FRAC && pointInPolygon(scale(d, t + T.GREEN_EDGE_STEP_YD), poly)) {
    t += T.GREEN_EDGE_STEP_YD;
  }
  return t;
}

/**
 * A gently curved tier line: an arc centred at n * centre that crosses the n axis at offset, with
 * the ground on its n side `height` higher. centre may lie on either side, so the line bows either way.
 */
function line(n: Vec2, centre: number, offset: number, width: number, height: number): GreenTier {
  return { pos: scale(n, centre), radius: Math.abs(centre - offset), width, height: centre > offset ? height : -height };
}

function pickFeature(rng: Rng): Feature {
  const entries = Object.entries(T.GREEN_FEATURE_WEIGHTS) as [Feature, number][];
  let x = rng.float() * entries.reduce((s, [, w]) => s + w, 0);
  for (const [f, w] of entries) {
    x -= w;
    if (x < 0) return f;
  }
  return entries[entries.length - 1][0];
}

/** Direction the upper side of a two-tier green faces: mostly back, sometimes a side, rarely front. */
function shelfAngle(rng: Rng): number {
  const { weight: back, spread: backSpread } = T.GREEN_SHELF_BACK;
  const { weight: sideW, spread: sideSpread } = T.GREEN_SHELF_SIDE;
  const x = rng.float() * (back + sideW + T.GREEN_SHELF_FRONT.weight);
  if (x < back) return rng.range(-backSpread, backSpread);
  if (x < back + sideW) return (rng.float() < 0.5 ? 1 : -1) * (Math.PI / 2) + rng.range(-sideSpread, sideSpread);
  return Math.PI + rng.range(-T.GREEN_SHELF_FRONT.spread, T.GREEN_SHELF_FRONT.spread);
}

/**
 * The contour tiers of one green (empty when the chance roll fails). poly and radius: the green
 * outline and nominal radius; scale multiplies every rise.
 */
export function buildContours(rng: Rng, poly: Vec2[], radius: number, chance: number, scaleRise: number): GreenTier[] {
  if (rng.float() >= chance) return [];
  const feature = pickFeature(rng);
  const w = range(rng, T.GREEN_BANK_WIDTH_YD);
  const h = Math.min(range(rng, T.GREEN_FEATURE_HEIGHT_YD[feature]) * scaleRise, maxRise(w));
  const off = (frac: number): number => rng.range(-frac, frac) * radius;
  /** Centre of a tier line's arc, measured along its normal from a line at `at`. */
  const bow = (at: number): number => at + (rng.float() < 0.5 ? -1 : 1) * radius * range(rng, T.GREEN_TIER_BOW_FRAC);

  switch (feature) {
    case 'shelf': {
      const at = off(T.GREEN_SHELF_OFFSET_FRAC);
      return [line(fromAngle(shelfAngle(rng)), bow(at), at, w, h)];
    }
    case 'plateau': {
      const a = rng.range(-T.GREEN_PLATEAU_SPREAD, T.GREEN_PLATEAU_SPREAD);
      const pos = scale(fromAngle(a), edgeDist(poly, a, radius) * range(rng, T.GREEN_PLATEAU_POS_FRAC));
      // An oval lying along the edge it sits against, so it reads as a shelf in a corner, not a disc.
      const axis = fromAngle(a + Math.PI / 2 + rng.range(-T.GREEN_PLATEAU_AXIS_SPREAD, T.GREEN_PLATEAU_AXIS_SPREAD));
      const stretch = range(rng, T.GREEN_PLATEAU_STRETCH);
      return [{ pos, radius: radius * range(rng, T.GREEN_PLATEAU_RADIUS_FRAC), width: w, height: h, stretch, axis }];
    }
    case 'falseFront': {
      // The bank sits just in from the front edge; everything behind it is the raised green.
      const r = radius * T.GREEN_FALSE_FRONT_RADIUS_FRAC;
      const bankX = -edgeDist(poly, Math.PI, radius) + range(rng, T.GREEN_FALSE_FRONT_DEPTH_YD);
      return [{ pos: { x: bankX + r, y: 0 }, radius: r, width: w, height: h }];
    }
    case 'crown': {
      const pos = { x: off(T.GREEN_CROWN_OFFSET_FRAC), y: off(T.GREEN_CROWN_OFFSET_FRAC) };
      // An oval longer than the green: its banks fall off two sides and run out through the edge at the ends.
      const axis = fromAngle(rng.range(0, Math.PI));
      const stretch = range(rng, T.GREEN_CROWN_STRETCH);
      return [{ pos, radius: radius * range(rng, T.GREEN_CROWN_RADIUS_FRAC), width: w, height: h, stretch, axis }];
    }
    case 'swale': {
      // Raised front and back with a hollow running across the green between them.
      const n = fromAngle(rng.range(-T.GREEN_BAND_SPREAD, T.GREEN_BAND_SPREAD));
      const mid = off(T.GREEN_SHELF_OFFSET_FRAC / 2);
      const gap = w + range(rng, T.GREEN_BAND_GAP_YD);
      const hFront = Math.min(range(rng, T.GREEN_FEATURE_HEIGHT_YD.swale) * scaleRise, maxRise(w));
      const c = bow(mid);
      return [line(n, c, mid + gap / 2, w, h), line(scale(n, -1), -c, -(mid - gap / 2), w, hFront)];
    }
    case 'spine': {
      // A raised band running along the approach: a rise then a fall of the same height.
      const n = fromAngle(Math.PI / 2 + rng.range(-T.GREEN_BAND_SPREAD, T.GREEN_BAND_SPREAD));
      const mid = off(T.GREEN_SHELF_OFFSET_FRAC);
      const gap = w + range(rng, T.GREEN_BAND_GAP_YD);
      const c = bow(mid);
      return [line(n, c, mid - gap / 2, w, h), line(n, c, mid + gap / 2, w, -h)];
    }
  }
}
