// Geometry helpers for the generator: polylines, polygons, smooth paths.
import type { Vec2 } from '../core/types';
import { add, cross, dist, norm, scale, sub } from '../core/vec';

export function polylineLength(pts: readonly Vec2[]): number {
  let total = 0;
  for (let i = 1; i < pts.length; i++) total += dist(pts[i - 1], pts[i]);
  return total;
}

/** Distance from p to segment ab. */
export function segmentDistance(p: Vec2, a: Vec2, b: Vec2): number {
  const ex = b.x - a.x;
  const ey = b.y - a.y;
  const l2 = ex * ex + ey * ey;
  let t = l2 > 0 ? ((p.x - a.x) * ex + (p.y - a.y) * ey) / l2 : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  return Math.hypot(a.x + ex * t - p.x, a.y + ey * t - p.y);
}

/** Distance from p to a polyline, and the arc length of the nearest point on it. */
export function nearestOnPolyline(p: Vec2, pts: readonly Vec2[]): { d: number; s: number } {
  let best = Infinity;
  let bestS = 0;
  let acc = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const ex = b.x - a.x;
    const ey = b.y - a.y;
    const l2 = ex * ex + ey * ey;
    let t = l2 > 0 ? ((p.x - a.x) * ex + (p.y - a.y) * ey) / l2 : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const dx = a.x + ex * t - p.x;
    const dy = a.y + ey * t - p.y;
    const d2 = dx * dx + dy * dy;
    const l = Math.sqrt(l2);
    if (d2 < best) {
      best = d2;
      bestS = acc + t * l;
    }
    acc += l;
  }
  return { d: Math.sqrt(best), s: bestS };
}

/** Even-odd point in polygon test. */
export function pointInPolygon(p: Vec2, poly: readonly Vec2[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) {
      inside = !inside;
    }
  }
  return inside;
}

/** Distance from p to the nearest polygon edge. */
export function distToPolygonEdge(p: Vec2, poly: readonly Vec2[]): number {
  let best = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    best = Math.min(best, segmentDistance(p, poly[j], poly[i]));
  }
  return best;
}

/** True if any vertex of one polygon lies inside the other. */
export function polygonsTouch(a: readonly Vec2[], b: readonly Vec2[]): boolean {
  return a.some((p) => pointInPolygon(p, b)) || b.some((p) => pointInPolygon(p, a));
}

/** Distance from c along unit dir to the first polygon edge (c inside the polygon). */
export function rayToPolygon(c: Vec2, dir: Vec2, poly: readonly Vec2[]): number {
  let best = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[j];
    const e = sub(poly[i], a);
    const denom = cross(dir, e);
    if (Math.abs(denom) < 1e-12) continue;
    const w = sub(a, c);
    const t = cross(w, e) / denom;
    const u = cross(w, dir) / denom;
    if (t >= 0 && u >= 0 && u <= 1 && t < best) best = t;
  }
  return best === Infinity ? 0 : best;
}

/** Moves every vertex of a star-shaped polygon outward from c by d. */
export function offsetRadial(poly: readonly Vec2[], c: Vec2, d: number): Vec2[] {
  return poly.map((v) => add(v, scale(norm(sub(v, c)), d)));
}

/** A polyline resampled at a uniform step, for cheap lookups by arc length. */
export interface Path {
  pts: Vec2[];
  step: number; // yards between points
  length: number; // yards
}

/** Resamples a polyline at (about) the given step. */
export function resample(dense: readonly Vec2[], step: number): Path {
  const total = polylineLength(dense);
  const n = Math.max(1, Math.ceil(total / step));
  const real = total / n;
  const pts: Vec2[] = [dense[0]];
  let seg = 1;
  let segStart = 0;
  for (let k = 1; k < n; k++) {
    const target = k * real;
    while (seg < dense.length - 1 && segStart + dist(dense[seg - 1], dense[seg]) < target) {
      segStart += dist(dense[seg - 1], dense[seg]);
      seg++;
    }
    const a = dense[seg - 1];
    const b = dense[seg];
    const l = dist(a, b);
    const t = l > 0 ? Math.min(1, (target - segStart) / l) : 0;
    pts.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
  }
  pts.push(dense[dense.length - 1]);
  return { pts, step: real, length: total };
}

/** Rounds the corners of a waypoint polyline with quadratic curves, then resamples it. */
export function smoothPath(
  way: readonly Vec2[],
  cut: number,
  maxFrac: number,
  samples: number,
  step: number,
): Path {
  const dense: Vec2[] = [way[0]];
  for (let i = 1; i < way.length - 1; i++) {
    const a = way[i - 1];
    const b = way[i];
    const c = way[i + 1];
    const t = Math.min(cut, dist(a, b) * maxFrac, dist(b, c) * maxFrac);
    const p1 = add(b, scale(norm(sub(a, b)), t));
    const p2 = add(b, scale(norm(sub(c, b)), t));
    for (let k = 0; k <= samples; k++) {
      const u = k / samples;
      const w0 = (1 - u) * (1 - u);
      const w1 = 2 * u * (1 - u);
      const w2 = u * u;
      dense.push({
        x: p1.x * w0 + b.x * w1 + p2.x * w2,
        y: p1.y * w0 + b.y * w1 + p2.y * w2,
      });
    }
  }
  dense.push(way[way.length - 1]);
  return resample(dense, step);
}

/** Point and unit tangent at arc length s (extrapolates past the ends). */
export function pathAt(path: Path, s: number): { p: Vec2; t: Vec2 } {
  const n = path.pts.length;
  const i = Math.max(0, Math.min(n - 2, Math.floor(s / path.step)));
  const a = path.pts[i];
  const b = path.pts[i + 1];
  const f = s / path.step - i;
  return { p: { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f }, t: norm(sub(b, a)) };
}
