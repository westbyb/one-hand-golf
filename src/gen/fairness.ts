// Fairness checks (6.3). Each returns a short failure name; an empty list means fair.
import type { Hole, Vec2 } from '../core/types';
import { Surface } from '../core/types';
import { add, dist, fromAngle, len, norm, perp, scale, sub } from '../core/vec';
import { distToPolygonEdge, segmentDistance } from './geom';
import { greenSlopeAt, onTierBank } from './green';
import { surfaceIn } from './raster';
import * as T from './tuning';

const WET_OR_OUT = new Set<Surface>([Surface.Water, Surface.OutOfBounds, Surface.Sand]);
const HAZARD = new Set<Surface>([Surface.Water, Surface.Sand]);
const GROUND = new Set<Surface>([Surface.Rough, Surface.Fairway]);

/** Contiguous fairway width through p, measured across unit dir. */
function fairwayWidth(hole: Hole, p: Vec2, dir: Vec2): number {
  if (surfaceIn(hole.grid, p) !== Surface.Fairway) return 0;
  const n = perp(dir);
  let width = 0;
  for (const sd of [1, -1]) {
    for (let d = T.WIDTH_PROBE_STEP_YD; d <= T.WIDTH_PROBE_MAX_YD; d += T.WIDTH_PROBE_STEP_YD) {
      if (surfaceIn(hole.grid, add(p, scale(n, sd * d))) !== Surface.Fairway) break;
      width += T.WIDTH_PROBE_STEP_YD;
    }
  }
  return width;
}

/** Longest run of water or sand along tee -> landing zones -> cup (short dry gaps included). */
function longestCarry(hole: Hole): number {
  const line = [...hole.centerline.slice(0, -1), hole.cup];
  let best = 0;
  let runStart = -Infinity;
  let lastHazard = -Infinity;
  let s = 0;
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1];
    const seg = dist(a, line[i]);
    const dir = norm(sub(line[i], a));
    for (let d = 0; d < seg; d += T.CARRY_SAMPLE_YD) {
      if (HAZARD.has(surfaceIn(hole.grid, add(a, scale(dir, d))))) {
        if (s + d - lastHazard > T.CARRY_DRY_GAP_YD) runStart = s + d;
        lastHazard = s + d;
        best = Math.max(best, lastHazard - runStart + T.CARRY_SAMPLE_YD);
      }
    }
    s += seg;
  }
  return best;
}

/** Longest open (rough or fairway) arc of a ring just outside the green fringe. */
function greenOpening(hole: Hole): number {
  const c = hole.centerline[hole.centerline.length - 1];
  const ring = hole.shapes.green.map((v) =>
    add(v, scale(norm(sub(v, c)), T.FRINGE_YD + T.GREEN_RING_OFFSET_YD)),
  );
  const open = ring.map((p) => GROUND.has(surfaceIn(hole.grid, p)));
  if (open.every(Boolean)) return Infinity;
  const n = ring.length;
  const start = open.indexOf(false);
  let best = 0;
  let run = 0;
  for (let k = 1; k <= n; k++) {
    const i = (start + k) % n;
    if (open[i]) {
      run += dist(ring[(i - 1 + n) % n], ring[i]);
      best = Math.max(best, run);
    } else run = 0;
  }
  return best;
}

/**
 * True when some green cell centre is too steep: steeper than the max slope off the tier banks, or
 * than the bank max on one.
 */
function greenTooSteep(hole: Hole): boolean {
  const { cell, cols, rows, data } = hole.grid;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (data[r * cols + c] !== Surface.Green) continue;
      const p = { x: (c + 0.5) * cell, y: (r + 0.5) * cell };
      const max = onTierBank(hole.green.tiers, p) ? T.GREEN_BANK_MAX_SLOPE : T.GREEN_MAX_SLOPE;
      if (len(greenSlopeAt(hole, p)) > max) return true;
    }
  }
  return false;
}

/** Runs every fairness check on a hole. */
export function checkFairness(hole: Hole): string[] {
  const fails: string[] = [];
  const line = hole.centerline;
  const lz = line.slice(1, -1);
  const greenCentre = line[line.length - 1];
  const at = (p: Vec2): Surface => surfaceIn(hole.grid, p);

  // Tee, landing zones and green on dry, in-bounds ground.
  if (at(hole.tee) !== Surface.Tee) fails.push('tee-not-on-tee');
  if (lz.some((p) => WET_OR_OUT.has(at(p)))) fails.push('landing-zone-wet');
  if (at(greenCentre) !== Surface.Green || at(hole.cup) !== Surface.Green) fails.push('green-not-green');

  // Each landing zone has fairway at least 22 y wide.
  lz.forEach((p, i) => {
    const dir = norm(add(norm(sub(p, line[i])), norm(sub(line[i + 2], p))));
    if (fairwayWidth(hole, p, dir) < T.LZ_MIN_FAIRWAY_YD) fails.push(`narrow-landing-${i}`);
  });

  // No forced carry over water or sand longer than 170 y.
  if (longestCarry(hole) > T.MAX_FORCED_CARRY_YD) fails.push('forced-carry');

  // Green reachable along the ground from at least one side.
  if (greenOpening(hole) < T.GREEN_OPENING_YD) fails.push('green-closed');

  // No canopy within 12 y of the tee line of flight for the first 40 y.
  const teeEnd = add(hole.tee, scale(norm(sub(line[1], hole.tee)), T.TEE_LINE_LEN_YD));
  if (hole.trees.some((t) => segmentDistance(t.pos, hole.tee, teeEnd) - t.radius < T.TEE_LINE_CLEAR_YD)) {
    fails.push('tree-on-tee-line');
  }

  // Cup at least 4 y inside the green, on the polygon and on the grid.
  let cupOk = distToPolygonEdge(hole.cup, hole.shapes.green) >= T.CUP_EDGE_SPEC_YD;
  for (let k = 0; k < T.CUP_RING_SAMPLES && cupOk; k++) {
    const q = add(hole.cup, scale(fromAngle((Math.PI * 2 * k) / T.CUP_RING_SAMPLES), T.CUP_EDGE_SPEC_YD));
    cupOk = at(q) === Surface.Green;
  }
  if (!cupOk) fails.push('cup-near-edge');

  // Green no steeper than the max slope (tier banks: the bank max).
  if (greenTooSteep(hole)) fails.push('green-too-steep');
  return fails;
}
