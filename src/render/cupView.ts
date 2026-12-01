// How the cup and the ball are sized against each other in the putting view, and the cup's lens:
// wherever the cup is drawn bigger than the sim's capture circle, things near it are drawn pushed
// out to match, so the ball is over the drawn hole exactly when the sim has it over the real one.
// Pure maths, no DOM, so it can be tested.
import type { Vec2 } from '../core/types';
import * as P from './palette';
import * as T from './tuning';

function smoothstep(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

export function mix(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** Putting view: drawn cup radius in CSS px, the capture size but never under CUP_PUTT_MIN_PX. */
export function puttCupRadiusPx(zoom: number, captureYd: number): number {
  return Math.max(P.CUP_PUTT_MIN_PX, captureYd * zoom);
}

/**
 * Putting view: ball radius in CSS px, always PUTT_BALL_CUP_FRAC of a cup drawn at the same zoom,
 * so the two keep one proportion at every distance. z (yards up, top view only) swells it a little
 * so a hop off the lip reads from above.
 */
export function puttBallRadiusPx(zoom: number, captureYd: number, z = 0): number {
  return P.PUTT_BALL_CUP_FRAC * puttCupRadiusPx(zoom, captureYd) * (1 + Math.max(0, z) * P.PUTT_HOP_GROW_PER_YD);
}

/** 0 playing to the green .. 1 putting, from the eased cup enlargement (CUP_APPROACH_MUL .. 1). */
export function puttViewWeight(cupMul: number): number {
  return Math.min(1, Math.max(0, (P.CUP_APPROACH_MUL - cupMul) / (P.CUP_APPROACH_MUL - 1)));
}

/**
 * Drawn distance from the cup centre (yards) of a point truly `dist` away, for a cup drawn `mag`
 * times its capture radius. Inside the capture circle distances scale with the cup; outside they
 * are pushed out by the cup's extra radius, easing to nothing CUP_LENS_REACH extra radii beyond
 * the rim. Always increasing with dist, so nothing folds over.
 */
export function cupLensDist(dist: number, captureYd: number, mag: number): number {
  if (!(mag > 1)) return dist;
  if (dist <= captureYd) return dist * mag;
  const extra = (mag - 1) * captureYd;
  const u = (dist - captureYd) / (extra * T.CUP_LENS_REACH);
  return u >= 1 ? dist : dist + extra * (1 - u) * (1 - u);
}

/** Share of the lens a ball z yards up still gets: all of it on the ground, none in the air. */
export function cupLensWeight(z: number): number {
  return 1 - smoothstep(T.CUP_LENS_Z_FROM_YD, T.CUP_LENS_Z_GONE_YD, z);
}

/** Where to draw world point (x, y), z yards up, near a cup at (cupX, cupY) drawn mag times its capture radius. */
export function cupLens(out: Vec2, x: number, y: number, cupX: number, cupY: number, captureYd: number, mag: number, z = 0): Vec2 {
  const dx = x - cupX;
  const dy = y - cupY;
  const dist = Math.hypot(dx, dy);
  let k = mag > 1 ? mag : 1; // at the very centre
  if (dist > 1e-9) k = 1 + (cupLensDist(dist, captureYd, mag) / dist - 1) * cupLensWeight(z);
  out.x = cupX + dx * k;
  out.y = cupY + dy * k;
  return out;
}

/**
 * How far (yards) a ball rolling across the cup too fast to drop has sunk below the green so far.
 * It falls freely (CUP_DROP_GRAVITY) from the moment its centre crossed the rim, to at most
 * CUP_DIP_MAX_FRAC of its radius; the sim knocks it back up off the far lip. (x, y) is its centre
 * from the cup's and (vx, vy) its velocity, yards and yards per second. 0 when not over the hole.
 */
export function cupDipYd(x: number, y: number, vx: number, vy: number, captureYd: number, ballYd: number): number {
  const speed = Math.hypot(vx, vy);
  if (speed < 1e-6) return 0;
  const along = (x * vx + y * vy) / speed;
  const side = (x * vy - y * vx) / speed;
  const half2 = captureYd * captureYd - side * side;
  if (half2 <= 0) return 0;
  const half = Math.sqrt(half2); // half the chord its line cuts across the cup
  if (along <= -half || along >= half) return 0;
  const t = (along + half) / speed;
  return Math.min(ballYd * T.CUP_DIP_MAX_FRAC, 0.5 * T.CUP_DROP_GRAVITY * t * t);
}
