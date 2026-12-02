// Ground lookups on a Hole: surface under a point, green slope, course height and slope.
import { Surface } from '../core/types';
import type { Hole, Vec2 } from '../core/types';
import { fieldSlope } from '../gen/green';
import { roughCutAt } from '../gen/rough';
import { terrainHeight, terrainSlope } from '../gen/terrain';

/**
 * Surface at p. Anything outside the hole's bounds or grid is OutOfBounds. Rough comes back as its
 * cut (FirstCut, Rough or DeepRough) on a hole that has cuts (Hole.rough).
 */
export function surfaceAt(hole: Hole, p: Vec2): Surface {
  if (p.x < 0 || p.y < 0 || p.x >= hole.width || p.y >= hole.height) return Surface.OutOfBounds;
  const g = hole.grid;
  const cx = Math.floor(p.x / g.cell);
  const cy = Math.floor(p.y / g.cell);
  if (cx < 0 || cy < 0 || cx >= g.cols || cy >= g.rows) return Surface.OutOfBounds;
  const i = cy * g.cols + cx;
  const s = g.data[i] as Surface;
  return s === Surface.Rough && hole.rough ? roughCutAt(hole.rough, i) : s;
}

/**
 * Ground slope at p, yards of fall per yard, pointing downhill. Tilt plus bumps. The same height
 * field the generator built and the renderer draws (gen/green.ts), so they can never disagree.
 * The caller decides where it applies (the sim only uses it on Green cells).
 */
export function greenSlopeAt(hole: Hole, p: Vec2): Vec2 {
  return fieldSlope(hole.green, p);
}

/** Ground height at p in yards (DESIGN 6.2.9); 0 on a hole without terrain. */
export function groundHeightAt(hole: Hole, p: Vec2): number {
  return terrainHeight(hole.terrain, p);
}

/** Slope of the course ground at p (not the green's own tilt): yards of fall per yard, downhill. */
export function groundSlopeAt(hole: Hole, p: Vec2, out?: Vec2): Vec2 {
  return terrainSlope(hole.terrain, p, out);
}
