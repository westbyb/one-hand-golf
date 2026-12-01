// Green: blob outline, smooth height field (tilted plane plus bumps plus tiers), cup choice, slope lookup.
import type { GreenBump, GreenSlopeAt, GreenTier, Hole, Rng, Vec2 } from '../core/types';
import { Surface } from '../core/types';
import { fromAngle, len, scale } from '../core/vec';
import { distToPolygonEdge, pointInPolygon } from './geom';
import { surfaceIn } from './raster';
import { buildContours } from './contours';
import { blob } from './shapes';
import * as T from './tuning';
import { blend, range, side } from './util';

/**
 * Max of |d/dt (1 - t^2)^2| = 4t(1 - t^2) on [0, 1], at t = 1/sqrt(3): 8 / (3 sqrt 3).
 * A bump of height h and radius r therefore has a max slope of this * |h| / r.
 */
const BUMP_MAX_GRAD = 8 / (3 * Math.sqrt(3));

/** Height and downhill slope the tiers add at one point. */
export interface TierSample {
  h: number; // yards
  x: number; // downhill slope, yards of fall per yard
  y: number;
}

/**
 * Height and downhill slope of tiers at (x, y), written into out. A tier adds height * S(u) with
 * S the smoothstep and u = (radius - distance from its centre) / width + 1/2, clamped to [0, 1].
 */
export function tierField(tiers: readonly GreenTier[], x: number, y: number, out: TierSample): TierSample {
  out.h = 0;
  out.x = 0;
  out.y = 0;
  for (const t of tiers) {
    const dx = x - t.pos.x;
    const dy = y - t.pos.y;
    const d = Math.hypot(dx, dy);
    const u = (t.radius - d) / t.width + 0.5;
    if (u <= 0) continue;
    if (u >= 1) {
      out.h += t.height;
      continue;
    }
    out.h += t.height * u * u * (3 - 2 * u);
    if (d < 1e-9) continue;
    const k = (6 * u * (1 - u) * t.height) / (t.width * d);
    out.x += dx * k;
    out.y += dy * k;
  }
  return out;
}

/** True when p lies on a tier bank, or within margin yards of one. */
export function onTierBank(tiers: readonly GreenTier[] | undefined, p: Vec2, margin = 0): boolean {
  if (!tiers) return false;
  for (const t of tiers) {
    if (Math.abs(Math.hypot(p.x - t.pos.x, p.y - t.pos.y) - t.radius) < t.width / 2 + margin) return true;
  }
  return false;
}

const tierTmp: TierSample = { h: 0, x: 0, y: 0 };

/**
 * Downhill slope (yards of fall per yard) of the green height field at p.
 * Height is -tilt.(p - c)/100 plus, per bump, h * (1 - t^2)^2 with t = |p - pos| / radius, plus
 * the tiers (tierField).
 */
export function fieldSlope(green: Hole['green'], p: Vec2): Vec2 {
  let x = green.tilt.x / 100;
  let y = green.tilt.y / 100;
  for (const b of green.bumps) {
    const dx = p.x - b.pos.x;
    const dy = p.y - b.pos.y;
    const r2 = b.radius * b.radius;
    const t2 = (dx * dx + dy * dy) / r2;
    if (t2 >= 1) continue;
    const k = (4 * b.height * (1 - t2)) / r2;
    x += dx * k;
    y += dy * k;
  }
  if (green.tiers && green.tiers.length > 0) {
    tierField(green.tiers, p.x, p.y, tierTmp);
    x += tierTmp.x;
    y += tierTmp.y;
  }
  return { x, y };
}

/** Ground slope on the green at p (zero anywhere that is not Green on the grid). */
export const greenSlopeAt: GreenSlopeAt = (hole, p) =>
  surfaceIn(hole.grid, p) === Surface.Green ? fieldSlope(hole.green, p) : { x: 0, y: 0 };

/** A green in its own frame: centre at origin, +x is the direction of approach. */
export interface LocalGreen {
  poly: Vec2[];
  radius: number; // yards, nominal
  cup: Vec2;
  tilt: Vec2; // yards per 100 yards
  bumps: GreenBump[];
  tiers: GreenTier[]; // contour features, empty on easy holes
}

/**
 * sizeScale: difficulty tier shrink of the diameter (1 = none). contourChance and contourScale: the
 * chance of a contour feature (contours.ts) and the scale of its rise; easy holes pass 0 and get none.
 */
export function buildGreen(
  rng: Rng,
  diff: number,
  plain: boolean,
  sizeScale = 1,
  contourChance = 0,
  contourScale = 1,
): LocalGreen {
  const diameter = plain
    ? T.FALLBACK_GREEN_DIAMETER_YD
    : range(rng, blend(T.GREEN_DIAMETER_EASY_YD, T.GREEN_DIAMETER_HARD_YD, diff)) * sizeScale;
  const radius = diameter / 2;
  const aspect = plain ? 1 : range(rng, T.GREEN_ASPECT);
  const irregularity = T.GREEN_IRREGULARITY * (plain ? T.FALLBACK_WOBBLE_FRAC : 1);
  const poly = blob(rng, { x: 0, y: 0 }, radius, aspect, rng.range(0, Math.PI), irregularity, T.GREEN_POINTS);

  // Tilt mostly back to front (toward -x, where the approach comes from).
  const tiltPct = plain
    ? T.FALLBACK_TILT_PCT
    : range(rng, blend(T.GREEN_TILT_EASY_PCT, T.GREEN_TILT_HARD_PCT, diff));
  const tilt = scale(fromAngle(Math.PI + rng.range(-T.GREEN_TILT_DIR_SPREAD, T.GREEN_TILT_DIR_SPREAD)), tiltPct);

  // Bumps share what is left of the slope budget, so the max slope holds everywhere.
  const budget = T.GREEN_MAX_SLOPE * T.GREEN_SLOPE_SAFETY - tiltPct / 100;
  const count = plain ? 1 : rng.int(T.GREEN_BUMPS[0], T.GREEN_BUMPS[1]);
  const heightFrac = plain ? T.GREEN_BUMP_HEIGHT_EASY : blend(T.GREEN_BUMP_HEIGHT_EASY, T.GREEN_BUMP_HEIGHT_HARD, diff);
  const bumps: GreenBump[] = [];
  for (let i = 0; i < count; i++) {
    const pos = scale(fromAngle(rng.range(0, Math.PI * 2)), radius * rng.range(0, T.GREEN_BUMP_POS_FRAC));
    const r = radius * range(rng, T.GREEN_BUMP_RADIUS_FRAC);
    const maxH = (Math.max(0, budget) / count) * (r / BUMP_MAX_GRAD);
    bumps.push({ pos, radius: r, height: side(rng) * maxH * range(rng, heightFrac) });
  }

  let tiers = plain || contourChance <= 0 ? [] : buildContours(rng.fork('contour'), poly, radius, contourChance, contourScale);
  let pick = pickCup(rng, poly, { tilt, bumps, tiers });
  if (pick.found === 0 && tiers.length > 0) {
    // No room for a cup clear of the banks: this green keeps its plain surface.
    tiers = [];
    pick = pickCup(rng, poly, { tilt, bumps, tiers });
  }
  return { poly, radius, cup: pick.cup, tilt, bumps, tiers };
}

/** The flattest of a few random spots far enough from the edge and from any tier bank. */
function pickCup(rng: Rng, poly: Vec2[], field: Hole['green'] & { tiers: GreenTier[] }): { cup: Vec2; found: number } {
  let cup = { x: 0, y: 0 };
  let bestScore = Infinity;
  let found = 0;
  const xs = poly.map((p) => p.x);
  const ys = poly.map((p) => p.y);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  for (let i = 0; i < T.CUP_SAMPLE_TRIES && found < T.CUP_CANDIDATES; i++) {
    const q = { x: rng.range(x0, x1), y: rng.range(y0, y1) };
    if (!pointInPolygon(q, poly) || distToPolygonEdge(q, poly) < T.CUP_EDGE_MIN_YD) continue;
    if (field.tiers.length > 0 && onTierBank(field.tiers, q, T.CUP_BANK_CLEAR_YD)) continue;
    found++;
    const score = len(fieldSlope(field, q)) + rng.range(0, T.CUP_SCORE_JITTER);
    if (score < bestScore) {
      bestScore = score;
      cup = q;
    }
  }
  return { cup, found };
}
