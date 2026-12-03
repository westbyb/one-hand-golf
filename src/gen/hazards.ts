// Bunkers and water (6.2.6).
import type { Rng, Vec2 } from '../core/types';
import { add, angleOf, fromAngle, perp, rotate, scale } from '../core/vec';
import { distToPolygonEdge, pathAt, pointInPolygon, polygonsTouch, rayToPolygon, resample } from './geom';
import type { Layout } from './layout';
import { blob, ribbon } from './shapes';
import * as T from './tuning';
import { atDiff, blend, intRange, range, side } from './util';

/** Bunkers just off the fairway edge beside each landing zone. */
export function landingBunkers(rng: Rng, lay: Layout): Vec2[][] {
  if (lay.plain) return [];
  const out: Vec2[][] = [];
  const chance = atDiff(T.LZ_BUNKER_CHANCE, lay.diff) + lay.tier.lzBunkerBonus;
  for (const sLZ of lay.lzS) {
    if (rng.float() >= chance) continue;
    const first = side(rng);
    const specs: [number, number][] =
      rng.float() < lay.diff * T.LZ_TWO_BUNKER_CHANCE + lay.tier.lzBunkerPairBonus
        ? [
            [first, -range(rng, T.LZ_BUNKER_PAIR_OFFSET_YD)],
            [-first, range(rng, T.LZ_BUNKER_PAIR_OFFSET_YD)],
          ]
        : [[first, rng.range(-T.LZ_BUNKER_SPREAD_YD, T.LZ_BUNKER_SPREAD_YD)]];
    for (const [sd, ds] of specs) {
      const s = sLZ + ds;
      const { p, t } = pathAt(lay.path, s);
      const [hl, hr] = lay.halfAt(s);
      const r = range(rng, T.LZ_BUNKER_RADIUS_YD);
      const aspect = range(rng, T.LZ_BUNKER_ASPECT);
      const off = (sd > 0 ? hl : hr) + (r / aspect) * T.BUNKER_EDGE_OFFSET - lay.tier.lzBunkerInsetYd;
      const c = add(p, scale(perp(t), sd * off));
      out.push(blob(rng, c, r, aspect, angleOf(t), T.BUNKER_IRREGULARITY, T.BUNKER_POINTS));
    }
  }
  return out;
}

/** Bunkers around the green, leaving its front open. */
export function greenBunkers(rng: Rng, lay: Layout): Vec2[][] {
  if (lay.plain) return [];
  const count = intRange(rng, blend(T.GREEN_BUNKERS_EASY, T.GREEN_BUNKERS_HARD, lay.diff)) + lay.tier.greenBunkerBonus;
  const angles: number[] = [];
  const out: Vec2[][] = [];
  for (let i = 0; i < count; i++) {
    for (let tries = 0; tries < T.GREEN_BUNKER_TRIES; tries++) {
      // 0 is the back of the green, +/-pi the front.
      const phi = rng.range(-Math.PI + lay.tier.greenFrontClear, Math.PI - lay.tier.greenFrontClear);
      if (angles.some((a) => Math.abs(a - phi) < T.GREEN_BUNKER_SEPARATION)) continue;
      const dirAngle = lay.approach + phi;
      const dir = fromAngle(dirAngle);
      const edge = rayToPolygon(lay.greenCentre, dir, lay.greenPoly);
      const r = range(rng, T.GREEN_BUNKER_RADIUS_YD);
      const aspect = range(rng, T.GREEN_BUNKER_ASPECT);
      const c = add(lay.greenCentre, scale(dir, edge + T.FRINGE_YD + (r / aspect) * T.GREEN_BUNKER_OFFSET));
      const poly = blob(rng, c, r, aspect, dirAngle + Math.PI / 2, T.BUNKER_IRREGULARITY, T.BUNKER_POINTS);
      if (polygonsTouch(poly, lay.greenPoly)) continue;
      angles.push(phi);
      out.push(poly);
      break;
    }
  }
  return out;
}

/** True if water poly keeps clear of the green, the tee and the landing zones. */
function waterFits(poly: Vec2[], lay: Layout): boolean {
  if (polygonsTouch(poly, lay.fringe) || polygonsTouch(poly, lay.teePoly)) return false;
  return lay.lz.every((p) => !pointInPolygon(p, poly) && distToPolygonEdge(p, poly) >= T.WATER_LZ_CLEAR_YD);
}

function sidePond(rng: Rng, lay: Layout): Vec2[] {
  const s = range(rng, T.POND_POS_FRAC) * lay.path.length;
  const { p, t } = pathAt(lay.path, s);
  const sd = side(rng);
  const [hl, hr] = lay.halfAt(s);
  const r = range(rng, T.POND_RADIUS_YD);
  const aspect = range(rng, T.POND_ASPECT);
  const off = (sd > 0 ? hl : hr) + (r / aspect) * T.POND_EDGE_OFFSET + range(rng, T.POND_GAP_YD);
  const c = add(p, scale(perp(t), sd * off));
  return blob(rng, c, r, aspect, angleOf(t), T.WATER_IRREGULARITY, T.WATER_POINTS);
}

/** Par 3 pond across the line, short of the green. */
function frontPond(rng: Rng, lay: Layout): Vec2[] {
  const r = range(rng, T.FRONT_POND_RADIUS_YD);
  const aspect = range(rng, T.FRONT_POND_ASPECT);
  const back = pathAt(lay.path, lay.path.length).t;
  const front = rayToPolygon(lay.greenCentre, scale(back, -1), lay.greenPoly);
  const s = lay.path.length - front - T.FRINGE_YD - T.FRONT_POND_GAP_YD - (r / aspect) * T.WATER_REACH_FACTOR;
  const { p, t } = pathAt(lay.path, s);
  const c = add(p, scale(perp(t), rng.range(-T.FRONT_POND_SHIFT_YD, T.FRONT_POND_SHIFT_YD)));
  return blob(rng, c, r, aspect, angleOf(t) + Math.PI / 2, T.WATER_IRREGULARITY, T.WATER_POINTS);
}

/** A meandering creek across the hole between landing zones, or null if none fits. */
function creek(rng: Rng, lay: Layout): Vec2[] | null {
  const spans: [number, number][] = [];
  let lo = T.CREEK_MIN_FROM_TEE_YD;
  for (const s of lay.lzS) {
    spans.push([lo, s - T.CREEK_LZ_CLEAR_YD]);
    lo = Math.max(lo, s + T.CREEK_LZ_CLEAR_YD);
  }
  spans.push([lo, lay.path.length - lay.greenRadius - lay.tier.creekGreenClearYd]);
  const open = spans.filter(([a, b]) => b > a);
  if (open.length === 0) return null;
  const [a, b] = rng.pick(open);
  const { p, t } = pathAt(lay.path, rng.range(a, b));
  const across = rotate(perp(t), rng.range(-T.CREEK_TILT, T.CREEK_TILT));
  const wobble = perp(across);
  const amp = range(rng, T.CREEK_MEANDER_YD);
  const wave = range(rng, T.CREEK_MEANDER_WAVE_YD);
  const phase = rng.range(0, Math.PI * 2);
  const pts: Vec2[] = [];
  for (let u = -T.CREEK_HALF_SPAN_YD; u <= T.CREEK_HALF_SPAN_YD; u += T.CREEK_STEP_YD) {
    const m = amp * (Math.sin((Math.PI * 2 * u) / wave + phase) - Math.sin(phase));
    pts.push(add(add(p, scale(across, u)), scale(wobble, m)));
  }
  const path = resample(pts, T.PATH_STEP_YD);
  const width = range(rng, T.CREEK_WIDTH_YD);
  const wWave = range(rng, T.CREEK_MEANDER_WAVE_YD);
  const half = (s: number): readonly [number, number] => {
    const w = (width + T.CREEK_WIDTH_WOBBLE_YD * Math.sin((Math.PI * 2 * s) / wWave)) / 2;
    return [w, w];
  };
  return ribbon(path, 0, path.length, half);
}

/** Water for the hole: none, a pond beside the line, a creek across it, or a par 3 front pond; lakeside holes may add a second pond. */
export function water(rng: Rng, lay: Layout): Vec2[][] {
  const out = mainWater(rng, lay);
  const extra = lay.tier.extraPondChance ?? 0;
  if (lay.plain || extra <= 0 || rng.float() >= extra) return out;
  for (let tries = 0; tries < T.WATER_TRIES; tries++) {
    const poly = sidePond(rng, lay);
    if (waterFits(poly, lay) && !out.some((o) => polygonsTouch(o, poly))) return [...out, poly];
  }
  return out;
}

function mainWater(rng: Rng, lay: Layout): Vec2[][] {
  if (lay.plain || rng.float() >= atDiff(T.WATER_CHANCE, lay.diff) + lay.tier.waterBonus) return [];
  const kindRoll = rng.float();
  for (let tries = 0; tries < T.WATER_TRIES; tries++) {
    let poly: Vec2[] | null;
    if (lay.par === 3) poly = kindRoll < lay.tier.frontPondShare ? frontPond(rng, lay) : sidePond(rng, lay);
    else poly = kindRoll < T.CREEK_SHARE ? creek(rng, lay) : sidePond(rng, lay);
    if (poly && waterFits(poly, lay)) return [poly];
  }
  return [];
}
