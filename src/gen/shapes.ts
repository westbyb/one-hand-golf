// Natural-looking outlines: wobbly blobs, ribbons along paths, rounded rectangles.
import type { Rng, Vec2 } from '../core/types';
import { add, perp, rotate, scale } from '../core/vec';
import { type Path, pathAt } from './geom';
import * as T from './tuning';

const TAU = Math.PI * 2;

/**
 * A closed blob around c: a circle wobbled by a few low harmonics (smooth, irregular),
 * stretched by aspect along the rot direction.
 */
export function blob(
  rng: Rng,
  c: Vec2,
  radius: number,
  aspect: number,
  rot: number,
  irregularity: number,
  points: number,
): Vec2[] {
  const harmonics: { k: number; amp: number; phase: number }[] = [];
  for (let k = 2; k <= T.BLOB_MAX_HARMONIC; k++) {
    harmonics.push({
      k,
      amp: (irregularity * rng.range(T.BLOB_HARMONIC_AMP[0], T.BLOB_HARMONIC_AMP[1])) / (k - 1),
      phase: rng.range(0, TAU),
    });
  }
  const out: Vec2[] = [];
  for (let i = 0; i < points; i++) {
    const th = (TAU * i) / points;
    let f = 1;
    for (const h of harmonics) f += h.amp * Math.cos(h.k * th + h.phase);
    const r = radius * Math.max(T.BLOB_MIN_RADIUS_FRAC, f);
    const local = { x: r * Math.cos(th) * aspect, y: (r * Math.sin(th)) / aspect };
    out.push(add(c, rotate(local, rot)));
  }
  return out;
}

/** Half widths [left, right] of a ribbon at arc length s. */
export type HalfWidths = (s: number) => readonly [number, number];

/** A band along path from s0 to s1 with rounded end caps. Left is the +perp side. */
export function ribbon(path: Path, s0: number, s1: number, half: HalfWidths): Vec2[] {
  const n = Math.max(1, Math.ceil((s1 - s0) / T.PATH_STEP_YD));
  const left: Vec2[] = [];
  const right: Vec2[] = [];
  for (let i = 0; i <= n; i++) {
    const s = s0 + ((s1 - s0) * i) / n;
    const { p, t } = pathAt(path, s);
    const nrm = perp(t);
    const [hl, hr] = half(s);
    left.push(add(p, scale(nrm, hl)));
    right.push(add(p, scale(nrm, -hr)));
  }
  // Cap points from the left edge round to the right edge, bulging along `forward`.
  const cap = (s: number, forward: number): Vec2[] => {
    const { p, t } = pathAt(path, s);
    const nrm = perp(t);
    const [hl, hr] = half(s);
    const reach = ((hl + hr) / 2) * T.RIBBON_CAP_FRAC;
    const pts: Vec2[] = [];
    for (let j = 1; j < T.RIBBON_CAP_POINTS; j++) {
      const phi = (Math.PI * j) / T.RIBBON_CAP_POINTS;
      const c = Math.cos(phi);
      const h = c >= 0 ? hl : hr;
      pts.push(add(add(p, scale(nrm, c * h)), scale(t, forward * Math.sin(phi) * reach)));
    }
    return pts;
  };
  return [...left, ...cap(s1, 1), ...right.reverse(), ...cap(s0, -1).reverse()];
}

/** Rectangle centred on c, long axis along unit dir, with rounded corners. */
export function roundedRect(
  c: Vec2,
  dir: Vec2,
  halfLen: number,
  halfWidth: number,
  corner: number,
  cornerPoints: number,
): Vec2[] {
  const side = perp(dir);
  const ax = halfLen - corner;
  const ay = halfWidth - corner;
  const centres: [number, number][] = [
    [ax, ay],
    [-ax, ay],
    [-ax, -ay],
    [ax, -ay],
  ];
  const out: Vec2[] = [];
  centres.forEach(([cx, cy], j) => {
    for (let k = 0; k <= cornerPoints; k++) {
      const a = (j + k / cornerPoints) * (Math.PI / 2);
      const x = cx + Math.cos(a) * corner;
      const y = cy + Math.sin(a) * corner;
      out.push(add(c, add(scale(dir, x), scale(side, y))));
    }
  });
  return out;
}
