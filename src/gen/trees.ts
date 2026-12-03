// Trees clustered in the rough and at dogleg corners (6.2.6). Placed after rasterising.
import type { Rng, TreeObstacle, Vec2 } from '../core/types';
import { Surface } from '../core/types';
import { add, dist, dot, fromAngle, norm, perp, scale, sub } from '../core/vec';
import { nearestOnPolyline, pathAt, segmentDistance } from './geom';
import type { Layout } from './layout';
import { type Grid, surfaceIn } from './raster';
import * as T from './tuning';
import { atDiff, blend, intRange, range, side } from './util';

const BLOCKING = new Set<Surface>([Surface.Fairway, Surface.Green, Surface.Tee, Surface.Water]);
// Woods: branches may hang over the fairway.
const BLOCKING_WOODS = new Set<Surface>([Surface.Green, Surface.Tee, Surface.Water]);

export function placeTrees(rng: Rng, lay: Layout, grid: Grid): TreeObstacle[] {
  if (lay.plain) return [];
  const trees: TreeObstacle[] = [];
  const tee = lay.centerline[0];
  const teeEnd = add(tee, scale(norm(sub(lay.centerline[1], tee)), T.TEE_LINE_LEN_YD));

  const woods = lay.tier.woods === true;
  const blocking = woods ? BLOCKING_WOODS : BLOCKING;
  const lineClear = woods ? T.WOODS_LINE_CLEAR_YD : T.TREE_LINE_CLEAR_YD;
  const rScale = woods ? T.WOODS_RADIUS_SCALE : 1;
  const hScale = woods ? T.WOODS_HEIGHT_SCALE : 1;
  const treeScale = lay.tier.treeScale ?? 1; // course themes: links are bare, sandbelts sparse
  // Canopy bases come from their own stream, so trees stand where they did before they had one.
  const baseRng = rng.fork('base');
  const plant = (pos: Vec2, radius: number, height: number): void => {
    trees.push({ pos, radius, height, base: height * range(baseRng, T.TREE_BASE_FRAC) });
  };

  /** The canopy keeps off the surfaces it must not cover, the tee's line of flight and other trees. */
  const canopyFits = (pos: Vec2, r: number): boolean => {
    for (let k = 0; k < T.TREE_CANOPY_SAMPLES; k++) {
      const q = add(pos, scale(fromAngle((Math.PI * 2 * k) / T.TREE_CANOPY_SAMPLES), r * T.TREE_CANOPY_SAMPLE_FRAC));
      if (blocking.has(surfaceIn(grid, q))) return false;
    }
    if (segmentDistance(pos, tee, teeEnd) - r < T.TEE_LINE_CLEAR_YD + T.TREE_TEE_MARGIN_YD) return false;
    return trees.every((o) => dist(o.pos, pos) >= (o.radius + r) * T.TREE_SPACING);
  };
  const fits = (pos: Vec2, r: number): boolean => {
    if (surfaceIn(grid, pos) !== Surface.Rough) return false;
    if (nearestOnPolyline(pos, lay.centerline).d - r < lineClear) return false;
    return canopyFits(pos, r);
  };

  const cluster = (centre: Vec2): void => {
    const count = intRange(rng, T.TREES_PER_CLUSTER);
    const spread = range(rng, T.TREE_CLUSTER_SPREAD_YD);
    for (let i = 0; i < count; i++) {
      const r = range(rng, T.TREE_RADIUS_YD) * rScale;
      const height = range(rng, T.TREE_HEIGHT_YD) * hScale;
      for (let tries = 0; tries < T.TREE_TRIES; tries++) {
        const pos = add(centre, scale(fromAngle(rng.range(0, Math.PI * 2)), spread * Math.sqrt(rng.float())));
        if (fits(pos, r)) {
          plant(pos, r, height);
          break;
        }
      }
    }
  };

  // Dogleg corners: a cluster inside the bend guards the shortcut.
  lay.lz.forEach((p, i) => {
    const dirIn = norm(sub(p, lay.centerline[i]));
    const dirOut = norm(sub(lay.centerline[i + 2], p));
    const turn = Math.acos(Math.max(-1, Math.min(1, dot(dirIn, dirOut))));
    if (turn < T.DOGLEG_TREE_MIN_TURN || rng.float() >= atDiff(T.DOGLEG_TREE_CHANCE, lay.diff) * treeScale) return;
    const inside = norm(sub(dirOut, dirIn));
    const half = Math.max(...lay.halfAt(lay.lzS[i]));
    const lateral = half + range(rng, T.DOGLEG_TREE_LATERAL_YD);
    cluster(add(add(p, scale(inside, lateral)), scale(dirIn, -range(rng, T.DOGLEG_TREE_BACK_YD))));
  });

  // Rough clusters along the hole.
  const clusters = Math.round(intRange(rng, blend(T.TREE_CLUSTERS_EASY, T.TREE_CLUSTERS_HARD, lay.diff)) * treeScale) + lay.tier.treeBonus;
  for (let c = 0; c < clusters; c++) {
    const s = rng.range(T.TREE_START_YD, lay.path.length + T.TREE_PAST_GREEN_YD);
    const { p, t } = pathAt(lay.path, s);
    const sd = side(rng);
    const [hl, hr] = lay.halfAt(s);
    const lateral = Math.min(
      (sd > 0 ? hl : hr) + range(rng, T.TREE_LATERAL_YD),
      lay.padAt(s) - T.TREE_EDGE_MARGIN_YD,
    );
    cluster(add(p, scale(perp(t), sd * lateral)));
  }

  // Tree-lined fairways (pro+, woods): a row down a side, just off the fairway edge, to the green.
  if (lay.tier.treeLineChance > 0) {
    for (const sd of [-1, 1]) {
      if (rng.float() >= lay.tier.treeLineChance) continue;
      const gap = range(rng, woods ? T.WOODS_ROW_GAP_YD : T.TREE_ROW_GAP_YD);
      const end = lay.path.length - lay.greenRadius;
      for (let s = T.TREE_START_YD; s < end; s += range(rng, T.TREE_ROW_SPACING_YD)) {
        const { p, t } = pathAt(lay.path, s);
        const [hl, hr] = lay.halfAt(s);
        const r = range(rng, T.TREE_RADIUS_YD) * rScale;
        const height = range(rng, T.TREE_HEIGHT_YD) * hScale;
        const want = (sd > 0 ? hl : hr) + r + gap + range(rng, T.TREE_ROW_JITTER_YD);
        const pos = add(p, scale(perp(t), sd * Math.min(want, lay.padAt(s) - T.TREE_EDGE_MARGIN_YD)));
        if (fits(pos, r)) plant(pos, r, height);
      }
    }
  }

  // Woods: lone trees standing in the fairway between the landing zones, to go over, under or around.
  if (woods) {
    const lone = rng.fork('lone');
    const end = lay.path.length - lay.greenRadius - T.WOODS_GREEN_CLEAR_YD;
    const count = intRange(lone, T.WOODS_FAIRWAY_TREES);
    for (let i = 0; i < count && end > T.WOODS_FAIRWAY_TREE_START_YD; i++) {
      const r = range(lone, T.TREE_RADIUS_YD) * rScale;
      const height = range(lone, T.TREE_HEIGHT_YD) * hScale;
      for (let tries = 0; tries < T.TREE_TRIES; tries++) {
        const s = lone.range(T.WOODS_FAIRWAY_TREE_START_YD, end);
        const sd = side(lone);
        const off = range(lone, T.WOODS_FAIRWAY_TREE_OFFSET);
        if (lay.lzS.some((z) => Math.abs(z - s) < T.WOODS_LZ_CLEAR_YD)) continue;
        const { p, t } = pathAt(lay.path, s);
        const [hl, hr] = lay.halfAt(s);
        const pos = add(p, scale(perp(t), sd * off * (sd > 0 ? hl : hr)));
        const on = surfaceIn(grid, pos);
        if ((on === Surface.Fairway || on === Surface.Rough) && canopyFits(pos, r)) {
          plant(pos, r, height);
          break;
        }
      }
    }
  }
  return trees;
}
