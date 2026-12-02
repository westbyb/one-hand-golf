// Green: blob outline, smooth height field (tilted plane plus rolls and tiers, bent by a warp), cup choice, slope lookup.
import type { GreenBump, GreenSlopeAt, GreenTier, GreenWarp, Hole, Rng, Vec2 } from '../core/types';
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
 * S(u) = u^3 (6u^2 - 15u + 10) and u = (radius - distance from its centre) / width + 1/2, clamped
 * to [0, 1]: the bank eases in and out with no crease, so it reads as a soft fold, not a stripe.
 * A stretched tier measures that distance with its long axis squashed by its stretch.
 */
export function tierField(tiers: readonly GreenTier[], x: number, y: number, out: TierSample): TierSample {
  out.h = 0;
  out.x = 0;
  out.y = 0;
  for (const t of tiers) {
    let dx = x - t.pos.x;
    let dy = y - t.pos.y;
    let d = Math.hypot(dx, dy);
    if (t.axis && t.stretch) {
      // An oval: distance is measured with the long axis squashed back to a circle; (dx, dy) / d
      // becomes the gradient of that distance.
      const along = (dx * t.axis.x + dy * t.axis.y) / t.stretch;
      const across = dy * t.axis.x - dx * t.axis.y;
      d = Math.hypot(along, across);
      dx = (along / t.stretch) * t.axis.x - across * t.axis.y;
      dy = (along / t.stretch) * t.axis.y + across * t.axis.x;
    }
    const u = (t.radius - d) / t.width + 0.5;
    if (u <= 0) continue;
    if (u >= 1) {
      out.h += t.height;
      continue;
    }
    out.h += t.height * u * u * u * (u * (6 * u - 15) + 10);
    if (d < 1e-9) continue;
    const k = (30 * u * u * (1 - u) * (1 - u) * t.height) / (t.width * d);
    out.x += dx * k;
    out.y += dy * k;
  }
  return out;
}

/** Most the warp can stretch a distance: |q(a) - q(b)| <= warpStretch * |a - b|. */
function warpStretch(warp: GreenWarp | undefined): number {
  let s = 1;
  if (warp) for (const w of warp.waves) s += Math.hypot(w.shift.x, w.shift.y) * w.k;
  return s;
}

// The warped point q of the last warpPoint call and its Jacobian (xy = d q.x / d y).
const W = { x: 0, y: 0, xx: 1, xy: 0, yx: 0, yy: 1 };

/** q = p + the sum over waves of shift * sin(k * dir.(p - origin) + phase), into W. */
function warpPoint(warp: GreenWarp | undefined, x: number, y: number): void {
  W.x = x;
  W.y = y;
  W.xx = 1;
  W.xy = 0;
  W.yx = 0;
  W.yy = 1;
  if (!warp) return;
  const ox = x - warp.origin.x;
  const oy = y - warp.origin.y;
  for (const w of warp.waves) {
    const a = w.k * (w.dir.x * ox + w.dir.y * oy) + w.phase;
    const s = Math.sin(a);
    const c = w.k * Math.cos(a);
    W.x += w.shift.x * s;
    W.y += w.shift.y * s;
    W.xx += c * w.shift.x * w.dir.x;
    W.xy += c * w.shift.x * w.dir.y;
    W.yx += c * w.shift.y * w.dir.x;
    W.yy += c * w.shift.y * w.dir.y;
  }
}

/** True when p lies on a tier bank of the green, or within margin yards of one. */
export function onTierBank(green: Pick<Hole['green'], 'tiers' | 'warp'>, p: Vec2, margin = 0): boolean {
  if (!green.tiers || green.tiers.length === 0) return false;
  warpPoint(green.warp, p.x, p.y);
  const m = margin * warpStretch(green.warp);
  for (const t of green.tiers) {
    const dx = W.x - t.pos.x;
    const dy = W.y - t.pos.y;
    const d = t.axis && t.stretch
      ? Math.hypot((dx * t.axis.x + dy * t.axis.y) / t.stretch, dy * t.axis.x - dx * t.axis.y)
      : Math.hypot(dx, dy);
    if (Math.abs(d - t.radius) < t.width / 2 + m) return true;
  }
  return false;
}

const tierTmp: TierSample = { h: 0, x: 0, y: 0 };

/**
 * Height and downhill slope of the green's relief (everything but the tilt) at (x, y), into out.
 * Per bump, h * (1 - t^2)^2 with t the distance from its centre over its radius (measured along
 * and across its axis when it is stretched), plus the tiers (tierField), all looked up at the
 * warped point q (GreenWarp), so the slope is the Jacobian of q applied to the slope there.
 */
export function reliefField(green: Hole['green'], x: number, y: number, out: TierSample): TierSample {
  warpPoint(green.warp, x, y);
  let h = 0;
  let sx = 0;
  let sy = 0;
  for (const b of green.bumps) {
    const dx = W.x - b.pos.x;
    const dy = W.y - b.pos.y;
    const r2 = b.radius * b.radius;
    if (b.axis && b.stretch) {
      const along = dx * b.axis.x + dy * b.axis.y;
      const across = dy * b.axis.x - dx * b.axis.y;
      const l2 = r2 * b.stretch * b.stretch;
      const t2 = (along * along) / l2 + (across * across) / r2;
      if (t2 >= 1) continue;
      const k = 4 * b.height * (1 - t2);
      const ka = (k * along) / l2;
      const kc = (k * across) / r2;
      sx += ka * b.axis.x - kc * b.axis.y;
      sy += ka * b.axis.y + kc * b.axis.x;
      h += b.height * (1 - t2) * (1 - t2);
      continue;
    }
    const t2 = (dx * dx + dy * dy) / r2;
    if (t2 >= 1) continue;
    const k = (4 * b.height * (1 - t2)) / r2;
    sx += dx * k;
    sy += dy * k;
    h += b.height * (1 - t2) * (1 - t2);
  }
  if (green.tiers && green.tiers.length > 0) {
    tierField(green.tiers, W.x, W.y, tierTmp);
    h += tierTmp.h;
    sx += tierTmp.x;
    sy += tierTmp.y;
  }
  out.h = h;
  out.x = W.xx * sx + W.yx * sy;
  out.y = W.xy * sx + W.yy * sy;
  return out;
}

const reliefTmp: TierSample = { h: 0, x: 0, y: 0 };

/**
 * Downhill slope (yards of fall per yard) of the green height field at p.
 * Height is -tilt.(p - c)/100 plus the relief (reliefField).
 */
export function fieldSlope(green: Hole['green'], p: Vec2): Vec2 {
  reliefField(green, p.x, p.y, reliefTmp);
  return { x: green.tilt.x / 100 + reliefTmp.x, y: green.tilt.y / 100 + reliefTmp.y };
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
  warp?: GreenWarp; // absent on the fallback green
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

  const budget = Math.max(0, T.GREEN_MAX_SLOPE * T.GREEN_SLOPE_SAFETY - tiltPct / 100);
  if (plain) {
    // The fallback green: one round bump, no warp, no contours.
    const pos = scale(fromAngle(rng.range(0, Math.PI * 2)), radius * rng.range(0, T.GREEN_BUMP_POS_FRAC));
    const r = radius * range(rng, T.GREEN_BUMP_RADIUS_FRAC);
    const height = side(rng) * budget * (r / BUMP_MAX_GRAD) * range(rng, T.GREEN_BUMP_HEIGHT_EASY);
    const bumps = [{ pos, radius: r, height }];
    return { poly, radius, cup: pickCup(rng, poly, { tilt, bumps }).cup, tilt, bumps, tiers: [] };
  }

  const warp = buildWarp(rng.fork('warp'), radius);
  const pts = fieldPoints(poly);
  const flat = { x: 0, y: 0 };

  // Rolls: a few broad, stretched swells and hollows that overlap and run off the edges. Their
  // steepest spot on the green takes a share of the slope the tilt leaves, so the max holds everywhere.
  const rollRng = rng.fork('rolls');
  const bumps: GreenBump[] = [];
  const count = Math.round(range(rollRng, blend(T.GREEN_ROLLS_EASY, T.GREEN_ROLLS_HARD, diff)));
  for (let i = 0; i < count; i++) {
    bumps.push({
      pos: scale(fromAngle(rollRng.range(0, Math.PI * 2)), radius * rollRng.range(0, T.GREEN_ROLL_POS_FRAC)),
      radius: radius * range(rollRng, T.GREEN_ROLL_RADIUS_FRAC),
      height: side(rollRng) * range(rollRng, T.GREEN_ROLL_WEIGHT),
      stretch: range(rollRng, T.GREEN_ROLL_STRETCH),
      axis: fromAngle(rollRng.range(0, Math.PI)),
    });
  }
  const rollMax = maxRelief(pts, { tilt: flat, bumps, warp });
  const rollSlope = budget * range(rollRng, blend(T.GREEN_ROLL_SLOPE_EASY, T.GREEN_ROLL_SLOPE_HARD, diff));
  for (const b of bumps) b.height *= rollMax > 0 ? rollSlope / rollMax : 0;

  const contours = (): GreenTier[] => {
    if (contourChance <= 0) return [];
    const out = buildContours(rng.fork('contour'), poly, radius, contourChance, contourScale);
    // The warp squeezes a bank in places: lower the rise until its steepest spot fits the bank max.
    const max = maxRelief(pts, { tilt: flat, bumps: [], tiers: out, warp });
    const room = (T.GREEN_BANK_MAX_SLOPE - T.GREEN_MAX_SLOPE) * T.GREEN_SLOPE_SAFETY;
    if (max > room) for (const t of out) t.height *= room / max;
    return out;
  };
  let tiers = contours();
  let pick = pickCup(rng, poly, { tilt, bumps, tiers, warp });
  if (pick.found === 0 && tiers.length > 0) {
    // No room for a cup clear of the banks: this green keeps its plain surface.
    tiers = [];
    pick = pickCup(rng, poly, { tilt, bumps, tiers, warp });
  }
  return { poly, radius, cup: pick.cup, tilt, bumps, tiers, warp };
}

/** A few long waves across the green, each strong enough to bend a feature but never fold it. */
function buildWarp(rng: Rng, radius: number): GreenWarp {
  const waves: GreenWarp['waves'] = [];
  for (let i = 0; i < T.GREEN_WARP_WAVES; i++) {
    const k = (Math.PI * 2) / (radius * range(rng, T.GREEN_WARP_WAVELENGTH_FRAC));
    waves.push({
      dir: fromAngle(rng.range(0, Math.PI * 2)),
      shift: scale(fromAngle(rng.range(0, Math.PI * 2)), range(rng, T.GREEN_WARP_STRAIN) / k),
      k,
      phase: rng.range(0, Math.PI * 2),
    });
  }
  return { origin: { x: 0, y: 0 }, waves };
}

/** Sample points over the green and a little past its edge, for measuring its steepest slope. */
function fieldPoints(poly: Vec2[]): Vec2[] {
  const xs = poly.map((p) => p.x);
  const ys = poly.map((p) => p.y);
  const m = T.GREEN_FIELD_EDGE_YD;
  const step = T.GREEN_FIELD_SAMPLE_YD;
  const out: Vec2[] = [];
  for (let y = Math.min(...ys) - m; y <= Math.max(...ys) + m; y += step) {
    for (let x = Math.min(...xs) - m; x <= Math.max(...xs) + m; x += step) {
      const p = { x, y };
      if (pointInPolygon(p, poly) || distToPolygonEdge(p, poly) < m) out.push(p);
    }
  }
  return out;
}

/** Steepest relief slope of a green over the sample points. */
function maxRelief(pts: Vec2[], green: Hole['green']): number {
  let max = 0;
  for (const p of pts) {
    reliefField(green, p.x, p.y, reliefTmp);
    max = Math.max(max, Math.hypot(reliefTmp.x, reliefTmp.y));
  }
  return max;
}

/** The flattest of a few random spots far enough from the edge and from any tier bank. */
function pickCup(rng: Rng, poly: Vec2[], field: Hole['green']): { cup: Vec2; found: number } {
  let cup = { x: 0, y: 0 };
  let bestScore = Infinity;
  let found = 0;
  const xs = poly.map((p) => p.x);
  const ys = poly.map((p) => p.y);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  for (let i = 0; i < T.CUP_SAMPLE_TRIES && found < T.CUP_CANDIDATES; i++) {
    const q = { x: rng.range(x0, x1), y: rng.range(y0, y1) };
    if (!pointInPolygon(q, poly) || distToPolygonEdge(q, poly) < T.CUP_EDGE_MIN_YD) continue;
    if (onTierBank(field, q, T.CUP_BANK_CLEAR_YD)) continue;
    found++;
    const score = len(fieldSlope(field, q)) + rng.range(0, T.CUP_SCORE_JITTER);
    if (score < bestScore) {
      bestScore = score;
      cup = q;
    }
  }
  return { cup, found };
}
