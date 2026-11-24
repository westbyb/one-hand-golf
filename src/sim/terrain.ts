// Ground lookups on a Hole: surface under a point and green slope.
import { Surface } from '../core/types';
import type { Hole, Vec2 } from '../core/types';
import { fieldSlope } from '../gen/green';

/** Surface at p. Anything outside the hole's bounds or grid is OutOfBounds. */
export function surfaceAt(hole: Hole, p: Vec2): Surface {
  if (p.x < 0 || p.y < 0 || p.x >= hole.width || p.y >= hole.height) return Surface.OutOfBounds;
  const g = hole.grid;
  const cx = Math.floor(p.x / g.cell);
  const cy = Math.floor(p.y / g.cell);
  if (cx < 0 || cy < 0 || cx >= g.cols || cy >= g.rows) return Surface.OutOfBounds;
  return g.data[cy * g.cols + cx] as Surface;
}

/**
 * Ground slope at p, yards of fall per yard, pointing downhill. Tilt plus bumps. The same height
 * field the generator built and the renderer draws (gen/green.ts), so they can never disagree.
 * The caller decides where it applies (the sim only uses it on Green cells).
 */
export function greenSlopeAt(hole: Hole, p: Vec2): Vec2 {
  return fieldSlope(hole.green, p);
}
