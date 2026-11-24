// Ground lookups on a Hole: surface under a point and green slope.
import { Surface } from '../core/types';
import type { Hole, Vec2 } from '../core/types';
import { BUMP_SHARPNESS } from './tuning';

/** Surface at p. Anything outside the hole's bounds or grid is OutOfBounds. */
export function surfaceAt(hole: Hole, p: Vec2): Surface {
  if (p.x < 0 || p.y < 0 || p.x >= hole.width || p.y >= hole.height) return Surface.OutOfBounds;
  const g = hole.grid;
  const cx = Math.floor(p.x / g.cell);
  const cy = Math.floor(p.y / g.cell);
  if (cx < 0 || cy < 0 || cx >= g.cols || cy >= g.rows) return Surface.OutOfBounds;
  return g.data[cy * g.cols + cx] as Surface;
}

/** Ground slope at p, yards of fall per yard, pointing downhill. Tilt plus bumps. */
export function greenSlopeAt(hole: Hole, p: Vec2): Vec2 {
  let sx = hole.green.tilt.x / 100;
  let sy = hole.green.tilt.y / 100;
  for (const b of hole.green.bumps) {
    const dx = p.x - b.pos.x;
    const dy = p.y - b.pos.y;
    const d = Math.hypot(dx, dy);
    if (d >= b.radius || d < 1e-9) continue;
    const u = d / b.radius;
    // height = H * (1 - u^2)^n; d height / d d = H * n * (1 - u^2)^(n-1) * (-2u / r)
    const dh = b.height * BUMP_SHARPNESS * Math.pow(1 - u * u, BUMP_SHARPNESS - 1) * ((-2 * u) / b.radius);
    // downhill is minus the gradient
    sx -= (dh * dx) / d;
    sy -= (dh * dy) / d;
  }
  return { x: sx, y: sy };
}
