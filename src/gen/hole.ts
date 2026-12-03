// Procedural hole generator (DESIGN.md 6.2), with fairness retries and a plain fallback (6.3).
import { createRng, hash } from '../core/rng';
import type { CourseTheme, GenerateHole, Hole, HoleRough, HoleTerrain, Rng, SurfaceAt, Tier, Vec2 } from '../core/types';
import { Surface } from '../core/types';
import { add, clamp, fromAngle, norm, rotate, scale, sub } from '../core/vec';
import { checkFairness } from './fairness';
import { nearestOnPolyline, offsetRadial, smoothPath } from './geom';
import { buildGreen } from './green';
import { greenBunkers, landingBunkers, water } from './hazards';
import type { Layout } from './layout';
import { fillPolygon, makeGrid, stampOutOfBounds, surfaceIn } from './raster';
import { buildRough } from './rough';
import { difficultyAt, parFor } from './sequence';
import { type HalfWidths, ribbon, roundedRect } from './shapes';
import { tierDifficulty, tierHazards, tierProfile } from './tiers';
import { buildTerrain } from './terrain';
import { placeTrees } from './trees';
import * as T from './tuning';
import type { TierProfile } from './tuning';
import { atDiff, range, side } from './util';

type Par = 3 | 4 | 5;
const TAU = Math.PI * 2;
const UP = -Math.PI / 2; // straight up the portrait screen (+y is down)

// Hash salt that separates attempt streams from other uses of the hole seed.
const ATTEMPT_SALT = 0x5eed0;

/** Surface under p, read from the hole's grid (rough is plain Rough here; the sim's surfaceAt splits it into its cuts). */
export const surfaceAt: SurfaceAt = (hole, p) => surfaceIn(hole.grid, p);

interface Route {
  way: Vec2[]; // tee and landing zones, tee at origin
  heading: number; // direction of the final leg toward the green
  rem: number; // yards from the last waypoint to the cup
}

/** Centerline with doglegs at landing distances (6.2.2), in a frame with the tee at origin. */
function route(rng: Rng, par: Par, length: number, diff: number, plain: boolean, prof: TierProfile): Route {
  let heading = UP + (plain ? 0 : rng.range(-T.START_HEADING_JITTER, T.START_HEADING_JITTER));
  const way: Vec2[] = [{ x: 0, y: 0 }];
  if (par === 3) return { way, heading, rem: length };

  const legs = [range(rng, T.FIRST_LANDING_YD)];
  if (par === 5) legs.push(range(rng, T.NEXT_LANDING_YD));
  const total = legs.reduce((a, b) => a + b, 0);
  const room = length - T.MIN_APPROACH_YD;
  if (total > room) legs.forEach((_, i) => (legs[i] *= room / total));

  let bends: boolean[];
  if (par === 4) bends = [rng.float() < atDiff(T.DOGLEG_CHANCE_PAR4, diff) + prof.doglegChanceBonus];
  else if (rng.float() < atDiff(T.TWO_DOGLEG_CHANCE_PAR5, diff) + prof.doglegChanceBonus) bends = [true, true];
  else {
    const at = rng.int(0, 1);
    bends = [at === 0, at === 1];
  }

  let p = way[0];
  legs.forEach((leg, i) => {
    p = add(p, scale(fromAngle(heading), leg));
    way.push(p);
    let turn = 0;
    if (plain) turn = 0;
    else if (bends[i]) {
      turn = side(rng) * rng.range(T.DOGLEG_ANGLE_MIN, atDiff(T.DOGLEG_ANGLE_MAX, diff) * prof.doglegAngleScale);
      if (Math.abs(heading + turn - UP) > T.MAX_HEADING_DEV) turn = -turn;
    } else turn = rng.range(-T.STRAIGHT_WOBBLE, T.STRAIGHT_WOBBLE);
    heading += turn;
  });
  return { way, heading, rem: length - legs.reduce((a, b) => a + b, 0) };
}

/** Slowly varying fairway half widths along the path (6.2.4). */
function fairwayHalfWidths(rng: Rng, par: Par, diff: number, plain: boolean, prof: TierProfile): HalfWidths {
  const k = plain ? 1 : prof.fairwayScale; // tier narrowing
  const [wMin, wMax] = [T.FAIRWAY_WIDTH_LIMITS_YD[0] * k, T.FAIRWAY_WIDTH_LIMITS_YD[1] * k];
  let base = plain ? T.FALLBACK_FAIRWAY_WIDTH_YD : atDiff(T.FAIRWAY_BASE_WIDTH_YD, diff) * k;
  let wobble = T.FAIRWAY_WIDTH_WOBBLE_YD * (plain ? T.FALLBACK_WOBBLE_FRAC : 1);
  let lo = wMin;
  let hi = wMax;
  if (par === 3 && !plain) {
    base = range(rng, T.PAR3_APRON_WIDTH_YD);
    wobble *= T.PAR3_APRON_WOBBLE_FRAC;
    [lo, hi] = T.PAR3_APRON_WIDTH_YD;
  }
  const shift = T.FAIRWAY_SHIFT_YD * (plain ? T.FALLBACK_WOBBLE_FRAC : 1);
  const w1 = range(rng, T.FAIRWAY_WAVE_YD);
  const w2 = range(rng, T.FAIRWAY_WAVE_YD);
  const w3 = range(rng, T.FAIRWAY_WAVE_YD);
  const p1 = rng.range(0, TAU);
  const p2 = rng.range(0, TAU);
  const p3 = rng.range(0, TAU);
  const mix = T.FAIRWAY_WAVE_MIX;
  return (s) => {
    const wave = mix * Math.sin((TAU * s) / w1 + p1) + (1 - mix) * Math.sin((TAU * s) / w2 + p2);
    const w = clamp(base + wobble * wave, lo, hi);
    const o = shift * Math.sin((TAU * s) / w3 + p3);
    return [w / 2 + o, w / 2 - o];
  };
}

/** One candidate hole, and its ground heights (built only for the attempt that passes, 6.2.9). */
interface Candidate {
  hole: Hole;
  terrain: () => HoleTerrain;
  rough: () => HoleRough; // cuts of rough (rough.ts), also only for the attempt that passes
}

/** Builds one candidate hole from an attempt stream. */
function buildHole(
  courseSeed: number,
  index: number,
  par: Par,
  lengthYd: number,
  diff: number,
  rng: Rng,
  plain: boolean,
  prof: TierProfile,
): Candidate {
  // Routing and green in a local frame (tee at origin).
  const r = route(rng.fork('route'), par, lengthYd, diff, plain, prof);
  const g = buildGreen(rng.fork('green'), diff, plain, plain ? 1 : prof.greenScale, prof.greenContourChance, prof.greenContourScale);
  // Place the green so the cup is exactly `rem` from the last waypoint (lengthYd holds).
  const dir = fromAngle(r.heading);
  const last = r.way[r.way.length - 1];
  const d = Math.sqrt(Math.max(0, r.rem * r.rem - g.cup.y * g.cup.y)) - g.cup.x;
  const gcLocal = add(last, scale(dir, d));
  const greenToLocal = (q: Vec2): Vec2 => add(gcLocal, rotate(q, r.heading));
  const lineLocal = [...r.way, gcLocal];

  // Corridor bounds (6.2.3): the centerline padded by the widest corridor, origin top-left.
  const [padMin, padMax] = [T.CORRIDOR_PAD_YD[0] * prof.corridorScale, T.CORRIDOR_PAD_YD[1] * prof.corridorScale];
  const reach = padMax + T.BOUNDS_MARGIN_YD;
  const xs = lineLocal.map((p) => p.x);
  const ys = lineLocal.map((p) => p.y);
  const off = { x: reach - Math.min(...xs), y: reach - Math.min(...ys) };
  const cell = T.GRID_CELL_YD;
  const cols = Math.ceil((Math.max(...xs) - Math.min(...xs) + 2 * reach) / cell);
  const rows = Math.ceil((Math.max(...ys) - Math.min(...ys) + 2 * reach) / cell);
  const toWorld = (q: Vec2): Vec2 => ({ x: q.x + off.x, y: q.y + off.y });

  const centerline = lineLocal.map(toWorld);
  const tee = centerline[0];
  const greenCentre = centerline[centerline.length - 1];
  const cup = toWorld(greenToLocal(g.cup));
  const greenPoly = g.poly.map((q) => toWorld(greenToLocal(q)));
  const fringe = offsetRadial(greenPoly, greenCentre, T.FRINGE_YD);
  const lz = centerline.slice(1, -1);

  const corridorRng = rng.fork('corridor');
  const padWave = range(corridorRng, T.CORRIDOR_WAVE_YD);
  const padPhase = corridorRng.range(0, TAU);
  const padAt = (s: number): number =>
    (padMin + padMax) / 2 + ((padMax - padMin) / 2) * Math.sin((TAU * s) / padWave + padPhase);

  // Fairway ribbon (6.2.4) along the smoothed centerline.
  const path = smoothPath(centerline, T.CORNER_CUT_YD, T.CORNER_CUT_MAX_FRAC, T.CORNER_SAMPLES, T.PATH_STEP_YD);
  const fwRng = rng.fork('fairway');
  const halfAt = fairwayHalfWidths(fwRng, par, diff, plain, prof);
  const fwEnd = path.length - g.radius * T.FAIRWAY_INTO_GREEN_FRAC;
  let fwStart: number | null = null;
  if (par !== 3) fwStart = range(fwRng, T.FAIRWAY_START_YD);
  else if (plain || fwRng.float() < T.PAR3_APRON_CHANCE) {
    fwStart = path.length - g.radius - range(fwRng, T.PAR3_APRON_LEN_YD);
  }
  const fairway = fwStart === null ? [] : [ribbon(path, fwStart, fwEnd, halfAt)];

  // Tee box (6.2.6): a small rounded rectangle facing the first target.
  const teeRng = rng.fork('tee');
  const teePoly = roundedRect(
    tee,
    norm(sub(centerline[1], tee)),
    range(teeRng, T.TEE_HALF_LEN_YD),
    range(teeRng, T.TEE_HALF_WIDTH_YD),
    T.TEE_CORNER_YD,
    T.TEE_CORNER_POINTS,
  );

  const lay: Layout = {
    par,
    diff,
    plain,
    centerline,
    lz,
    lzS: lz.map((p) => nearestOnPolyline(p, path.pts).s),
    path,
    halfAt,
    padAt,
    approach: r.heading,
    greenCentre,
    greenRadius: g.radius,
    greenPoly,
    fringe,
    teePoly,
    tier: prof,
  };

  // Hazards (6.2.6).
  const bunkerRng = rng.fork('bunkers');
  const bunkers = [...landingBunkers(bunkerRng, lay), ...greenBunkers(bunkerRng, lay)];
  const ponds = water(rng.fork('water'), lay);
  tierHazards(rng, lay, bunkers, ponds); // medium, hard and pro+ only (tiers.ts)

  // Rasterise (6.2.8): later stamps win; out of bounds wins over everything.
  const grid = makeGrid(cols, rows, cell);
  for (const poly of fairway) fillPolygon(grid, poly, Surface.Fairway);
  fillPolygon(grid, fringe, Surface.Fairway);
  for (const poly of bunkers) fillPolygon(grid, poly, Surface.Sand);
  for (const poly of ponds) fillPolygon(grid, poly, Surface.Water);
  fillPolygon(grid, teePoly, Surface.Tee);
  fillPolygon(grid, greenPoly, Surface.Green);
  const corridor = smoothPath(
    centerline,
    T.CORRIDOR_CORNER_CUT_YD,
    T.CORNER_CUT_MAX_FRAC,
    T.CORNER_SAMPLES,
    T.CORRIDOR_STEP_YD,
  );
  stampOutOfBounds(grid, corridor.pts, padAt, padMin, padMax);

  const trees = placeTrees(rng.fork('trees'), lay, grid);

  // Wind (6.2.7).
  const windRng = rng.fork('wind');
  const windMax = plain ? T.FALLBACK_WIND_MAX_MPH : atDiff(T.WIND_MAX_MPH, diff) * prof.windScale;

  const hole: Hole = {
    courseSeed,
    index,
    par,
    lengthYd,
    width: cols * cell,
    height: rows * cell,
    tee,
    cup,
    cupRadius: T.CUP_RADIUS_YD,
    centerline,
    shapes: { tee: teePoly, fairway: [...fairway, fringe], green: greenPoly, bunkers, water: ponds },
    trees,
    grid,
    green: {
      tilt: rotate(g.tilt, r.heading),
      bumps: g.bumps.map((b) => ({
        ...b,
        pos: toWorld(greenToLocal(b.pos)),
        ...(b.axis && { axis: rotate(b.axis, r.heading) }),
      })),
      // Only contoured greens carry tiers (easy holes have none).
      ...(g.tiers.length > 0 && {
        tiers: g.tiers.map((t) => ({
          ...t,
          pos: toWorld(greenToLocal(t.pos)),
          ...(t.axis && { axis: rotate(t.axis, r.heading) }),
        })),
      }),
      ...(g.warp && {
        warp: {
          origin: toWorld(greenToLocal(g.warp.origin)),
          waves: g.warp.waves.map((w) => ({ ...w, dir: rotate(w.dir, r.heading), shift: rotate(w.shift, r.heading) })),
        },
      }),
    },
    wind: { dir: windRng.range(0, TAU), speedMph: Math.round(windRng.range(0, windMax)) },
  };
  return {
    hole,
    terrain: () => buildTerrain(rng.fork('terrain'), lay, hole.width, hole.height, bunkers, ponds),
    rough: () => buildRough(hole, diff),
  };
}

/** The candidate with its ground heights filled in. */
function finish(c: Candidate): Hole {
  c.hole.terrain = c.terrain();
  c.hole.rough = c.rough();
  return c.hole;
}

/** Par, length and difficulty are fixed per hole; only the layout changes between attempts. */
function holeBasics(courseSeed: number, index: number, prof: TierProfile): { par: Par; lengthYd: number; diff: number; seed: number } {
  const seed = hash(courseSeed, index); // 6.1: hole n comes from hash(courseSeed, n)
  const par = parFor(courseSeed, index);
  const [lo, hi] = prof.parLengthYd[par];
  const lengthYd = createRng(seed).fork('length').int(lo, hi);
  return { par, lengthYd, diff: tierDifficulty(difficultyAt(courseSeed, index), prof), seed };
}

const attemptRng = (seed: number, attempt: number): Rng => createRng(hash(seed, ATTEMPT_SALT + attempt));

/** The hole plus how many attempts it took (MAX_ATTEMPTS + 1 means the plain fallback). */
export function generateHoleInfo(courseSeed: number, index: number, tier?: Tier, woods?: boolean, theme?: CourseTheme): { hole: Hole; attempts: number } {
  const prof = tierProfile(tier, woods, theme);
  const { par, lengthYd, diff, seed } = holeBasics(courseSeed, index, prof);
  for (let attempt = 0; attempt < T.MAX_ATTEMPTS; attempt++) {
    const c = buildHole(courseSeed, index, par, lengthYd, diff, attemptRng(seed, attempt), false, prof);
    if (checkFairness(c.hole).length === 0) return { hole: finish(c), attempts: attempt + 1 };
  }
  return { hole: generateFallbackHole(courseSeed, index, tier, woods, theme), attempts: T.MAX_ATTEMPTS + 1 };
}

/** The plain, hazard-light template used after MAX_ATTEMPTS failed attempts. */
export function generateFallbackHole(courseSeed: number, index: number, tier?: Tier, woods?: boolean, theme?: CourseTheme): Hole {
  const prof = tierProfile(tier, woods, theme);
  const { par, lengthYd, diff, seed } = holeBasics(courseSeed, index, prof);
  return finish(buildHole(courseSeed, index, par, lengthYd, diff, attemptRng(seed, T.MAX_ATTEMPTS), true, prof));
}

/** Hole `index` of course `courseSeed`; same inputs always give the same hole. `woods` is the same hole in a forest; `theme` restyles it. */
export const generateHole: GenerateHole = (courseSeed, index, tier, woods, theme) => generateHoleInfo(courseSeed, index, tier, woods, theme).hole;
