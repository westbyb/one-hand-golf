// Shot shape from the drawn up-stroke (DESIGN.md 4.3). Pure. The path from the bottom of the
// backswing to the release is read as a ball flight seen from behind: a start line plus one
// smooth bend. A parabola is fitted through the samples, so wiggles, S-bends and jitter fall
// away and only the general idea survives: which way it starts and which way it curves.
// Coordinates are CSS px with +y down; angles are against straight up, positive right.

import type { Hand, SwingTuning } from './tuning';

export interface StrokePoint {
  x: number;
  y: number;
}

export interface StrokeRead {
  chordRad: number; // straight line from the first point to the last
  curveRad: number; // fitted turn from the start direction to the end direction, positive bends right
}

export interface StrokeShot {
  shape: number; // -1..1, the curve (SwingResult.shape)
  push: number; // radians off the aim line, positive right (SwingResult.push)
}

const DEG = Math.PI / 180;

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

/**
 * Fits x = c + a*u + b*u^2 against u, the upward travel scaled to 0..1, and returns the chord
 * and the turn between the fitted start and end directions. Too few samples or too little travel
 * reads as a straight stroke along the chord.
 */
export function readStroke(pts: readonly StrokePoint[], T: SwingTuning): StrokeRead {
  const n = pts.length;
  if (n < 2) return { chordRad: 0, curveRad: 0 };
  const p0 = pts[0];
  const pn = pts[n - 1];
  const up = p0.y - pn.y;
  if (up < T.angleMinTravelPx) return { chordRad: 0, curveRad: 0 };
  const chordRad = Math.atan2(pn.x - p0.x, up);
  if (n < T.strokeMinSamples || up < T.curveMinTravelPx) return { chordRad, curveRad: 0 };

  // Least squares on the normal equations, in units of the stroke's upward travel.
  let s0 = 0, s1 = 0, s2 = 0, s3 = 0, s4 = 0, t0 = 0, t1 = 0, t2 = 0;
  for (const p of pts) {
    const u = (p0.y - p.y) / up;
    const x = (p.x - p0.x) / up;
    const u2 = u * u;
    s0 += 1;
    s1 += u;
    s2 += u2;
    s3 += u2 * u;
    s4 += u2 * u2;
    t0 += x;
    t1 += x * u;
    t2 += x * u2;
  }
  const det = s0 * (s2 * s4 - s3 * s3) - s1 * (s1 * s4 - s3 * s2) + s2 * (s1 * s3 - s2 * s2);
  if (Math.abs(det) < 1e-9) return { chordRad, curveRad: 0 };
  const a = (s0 * (t1 * s4 - s3 * t2) - t0 * (s1 * s4 - s3 * s2) + s2 * (s1 * t2 - t1 * s2)) / det;
  const b = (s0 * (s2 * t2 - t1 * s3) - s1 * (s1 * t2 - t1 * s2) + t0 * (s1 * s3 - s2 * s2)) / det;
  // Slopes dx/dup at the start (u = 0) and the end (u = 1).
  const curveRad = Math.atan(a + 2 * b) - Math.atan(a);
  return { chordRad, curveRad };
}

/**
 * Turns a read stroke into the shot: the fitted bend (after hand bias and dead zone) becomes the
 * curve, and the start line is whatever is left of the chord once that curve is taken out, so the
 * ball finishes roughly where the stroke points. Both are softened and capped, not copied.
 */
export function shotFromStroke(read: StrokeRead, hand: Hand, T: SwingTuning): StrokeShot {
  const k = read.curveRad / DEG - T.curveBiasDeg[hand];
  const kMag = clamp01((Math.abs(k) - T.curveDeadZoneDeg) / (T.curveFullDeg - T.curveDeadZoneDeg));
  const shape = kMag === 0 ? 0 : Math.sign(k) * kMag;
  // A ball that bends by K finishes about K/2 off its start line, so the start is the chord less half the bend used.
  const start = read.chordRad / DEG - (shape * T.curveFullDeg) / 2 - T.handBiasDeg[hand];
  const sMag = clamp01((Math.abs(start) - T.startDeadZoneDeg) / (T.startFullDeg - T.startDeadZoneDeg));
  const push = sMag === 0 ? 0 : Math.sign(start) * sMag * T.startPushMaxDeg * DEG;
  return { shape, push };
}
