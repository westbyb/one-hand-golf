// Green contour features for medium and hard holes (tuning.ts "Green contours"): a two-tier shelf,
// a raised corner plateau, a false front, a crowned turtleback, a swale or a spine, each made of
// GreenTier circles. Works in the green's own frame: centre at the origin, +x away from the approach.
import type { GreenTier, Rng, Vec2 } from '../core/types';
import { fromAngle, scale } from '../core/vec';
import { pointInPolygon } from './geom';
import * as T from './tuning';
import { range } from './util';

type Feature = keyof typeof T.GREEN_FEATURE_WEIGHTS;

/** Max of d/du of smoothstep u^2 (3 - 2u) on [0, 1], at u = 1/2: a bank's max slope is this * height / width. */
const TIER_MAX_GRAD = 1.5;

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

/** A nearly straight tier line: ground on the n side of the line p.n = offset rises by height. */
function line(n: Vec2, offset: number, width: number, height: number): GreenTier {
  const r = T.GREEN_TIER_LINE_RADIUS_YD;
  return { pos: scale(n, offset + r), radius: r, width, height };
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

  switch (feature) {
    case 'shelf':
      return [line(fromAngle(shelfAngle(rng)), off(T.GREEN_SHELF_OFFSET_FRAC), w, h)];
    case 'plateau': {
      const a = rng.range(-T.GREEN_PLATEAU_SPREAD, T.GREEN_PLATEAU_SPREAD);
      const pos = scale(fromAngle(a), edgeDist(poly, a, radius) * range(rng, T.GREEN_PLATEAU_POS_FRAC));
      return [{ pos, radius: radius * range(rng, T.GREEN_PLATEAU_RADIUS_FRAC), width: w, height: h }];
    }
    case 'falseFront': {
      // The bank sits just in from the front edge; everything behind it is the raised green.
      const r = radius * T.GREEN_FALSE_FRONT_RADIUS_FRAC;
      const bankX = -edgeDist(poly, Math.PI, radius) + range(rng, T.GREEN_FALSE_FRONT_DEPTH_YD);
      return [{ pos: { x: bankX + r, y: 0 }, radius: r, width: w, height: h }];
    }
    case 'crown': {
      const pos = { x: off(T.GREEN_CROWN_OFFSET_FRAC), y: off(T.GREEN_CROWN_OFFSET_FRAC) };
      return [{ pos, radius: radius * range(rng, T.GREEN_CROWN_RADIUS_FRAC), width: w, height: h }];
    }
    case 'swale': {
      // Raised front and back with a hollow running across the green between them.
      const n = fromAngle(rng.range(-T.GREEN_BAND_SPREAD, T.GREEN_BAND_SPREAD));
      const mid = off(T.GREEN_SHELF_OFFSET_FRAC / 2);
      const gap = w + range(rng, T.GREEN_BAND_GAP_YD);
      const hFront = Math.min(range(rng, T.GREEN_FEATURE_HEIGHT_YD.swale) * scaleRise, maxRise(w));
      return [line(n, mid + gap / 2, w, h), line(scale(n, -1), -(mid - gap / 2), w, hFront)];
    }
    case 'spine': {
      // A raised band running along the approach: a rise then a fall of the same height.
      const n = fromAngle(Math.PI / 2 + rng.range(-T.GREEN_BAND_SPREAD, T.GREEN_BAND_SPREAD));
      const mid = off(T.GREEN_SHELF_OFFSET_FRAC);
      const gap = w + range(rng, T.GREEN_BAND_GAP_YD);
      return [line(n, mid - gap / 2, w, h), line(n, mid + gap / 2, w, -h)];
    }
  }
}
