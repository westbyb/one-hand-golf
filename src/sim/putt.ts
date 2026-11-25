// Putt power mapping (DESIGN 4.3): the one place that turns a pull into putt feet. Each putt gets
// a range (what a full pull rolls on a flat green) from a short ladder, picked from the ball and
// cup when the putt is set up. Inside the range distance grows near linearly with the pull. The
// ring labels, cup mark, aim line, suggestShot, the bot and launchBall all read these functions.
import { Surface } from '../core/types';
import type { BallState, Hole, Vec2 } from '../core/types';
import { clamp } from '../core/vec';
import { stepBall } from './step';
import { greenSlopeAt, surfaceAt } from './terrain';
import {
  DT,
  GRAVITY,
  PLAYS_LIKE_ITERS,
  PLAYS_LIKE_MAX_YD,
  PLAYS_LIKE_MIN_FRAC,
  PLAYS_LIKE_MIN_YD,
  PLAYS_LIKE_TOL_YD,
  PREDICT_MAX_STEPS,
  PUTT_MARK_MAX_PULL,
  PUTT_MARK_PAST_YD,
  PUTT_RANGE_EXP,
  PUTT_RANGE_LADDER_FT,
  PUTT_REACH_MAX_PULL,
  PUTT_SLOPE_SAMPLES,
  PUTTER_ROLL_DECEL,
  SLOPE_GAIN,
} from './tuning';

const FT_PER_YD = 3;

/** Yards a putt rolls on a flat green at this pull (0..1) inside a range, before spread. */
export function puttDistanceYd(pull: number, rangeYd: number): number {
  return rangeYd * Math.pow(clamp(pull, 0, 1), PUTT_RANGE_EXP);
}

/** Pull (0..1) that rolls distanceYd on a flat green inside a range: the inverse of puttDistanceYd. */
export function puttPowerFor(distanceYd: number, rangeYd: number): number {
  if (distanceYd <= 0 || rangeYd <= 0) return 0;
  return clamp(Math.pow(distanceYd / rangeYd, 1 / PUTT_RANGE_EXP), 0, 1);
}

/**
 * Range in yards (one ladder step) for a putt whose cup is toCupYd away on a flat line and whose
 * uphill-equivalent roll is needYd: the smallest step that fits both PUTT_MARK_MAX_PULL (cup mark)
 * and PUTT_REACH_MAX_PULL (uphill roll), else the top step.
 */
export function pickPuttRangeYd(toCupYd: number, needYd = toCupYd): number {
  const markYd = Math.max(0, toCupYd) + PUTT_MARK_PAST_YD;
  const reachYd = Math.max(toCupYd, needYd) + PUTT_MARK_PAST_YD;
  for (const ft of PUTT_RANGE_LADDER_FT) {
    const r = ft / FT_PER_YD;
    if (markYd <= puttDistanceYd(PUTT_MARK_MAX_PULL, r) && reachYd <= puttDistanceYd(PUTT_REACH_MAX_PULL, r)) return r;
  }
  return PUTT_RANGE_LADDER_FT[PUTT_RANGE_LADDER_FT.length - 1] / FT_PER_YD;
}

/**
 * Flat-green roll that would just reach the cup from `from` along the straight line: the distance
 * plus the work against the green's slope on the green parts of the line (the fringe is flat). At
 * least the flat distance, so downhill putts keep the flat range.
 */
export function puttNeedYd(hole: Hole, from: Vec2): number {
  const dx = hole.cup.x - from.x;
  const dy = hole.cup.y - from.y;
  const d = Math.hypot(dx, dy);
  if (d < 1e-9) return 0;
  const ux = dx / d;
  const uy = dy / d;
  let downhill = 0; // integral of the slope along the line, fall per yard toward the cup
  for (let i = 0; i < PUTT_SLOPE_SAMPLES; i++) {
    const t = (i + 0.5) / PUTT_SLOPE_SAMPLES;
    const p = { x: from.x + dx * t, y: from.y + dy * t };
    if (surfaceAt(hole, p) !== Surface.Green) continue;
    const s = greenSlopeAt(hole, p);
    downhill += ((s.x * ux + s.y * uy) * d) / PUTT_SLOPE_SAMPLES;
  }
  return Math.max(d, d - (GRAVITY * SLOPE_GAIN * downhill) / PUTTER_ROLL_DECEL);
}

/** Range in yards for a putt from `from` on this hole (green or fringe): fixed for the whole stroke. */
export function puttRangeYd(hole: Hole, from: Vec2): number {
  return pickPuttRangeYd(Math.hypot(hole.cup.x - from.x, hole.cup.y - from.y), puttNeedYd(hole, from));
}

/** Pull (0..1) of the cup mark: rolls the flat distance to the cup plus PUTT_MARK_PAST_YD. */
export function puttMarkPull(toCupYd: number, rangeYd: number): number {
  return puttPowerFor(Math.max(0, toCupYd) + PUTT_MARK_PAST_YD, rangeYd);
}

/**
 * The ball as a putt leaves the face: rolling at angle (radians) fast enough to roll distYd on a
 * flat green, or at rest for no roll. launchBall's putter branch and the putt read both use it.
 */
export function puttBall(from: Vec2, angle: number, distYd: number, lie: Surface, rollFactor = 1): BallState {
  const ball: BallState = {
    pos: { x: from.x, y: from.y },
    z: 0,
    vel: { x: 0, y: 0 },
    vz: 0,
    spin: 0,
    phase: 'rest',
    age: 0,
    shape: 0,
    bounces: 0,
    rollFactor,
    inTree: -1,
  };
  if (distYd <= 1e-6) return ball;
  const speed = Math.sqrt(2 * PUTTER_ROLL_DECEL * distYd);
  ball.vel = { x: Math.cos(angle) * speed, y: Math.sin(angle) * speed };
  ball.phase = 'roll';
  ball.fringePutt = lie !== Surface.Green; // putting from the fringe: see PUTT_FRINGE_DECEL
  return ball;
}

/**
 * How far along the straight line to the cup a perfect putt aimed at the cup comes to rest, for a
 * flat-green roll of distYd. Real sim steps (capped at PREDICT_MAX_STEPS) on noCup, a copy of the
 * hole with the cup moved away so the ball never drops.
 */
function reachAlongYd(noCup: Hole, from: Vec2, ux: number, uy: number, distYd: number, lie: Surface): number {
  const ball = puttBall(from, Math.atan2(uy, ux), distYd, lie);
  for (let i = 0; i < PREDICT_MAX_STEPS && ball.phase === 'roll'; i++) stepBall(ball, noCup, DT);
  return (ball.pos.x - from.x) * ux + (ball.pos.y - from.y) * uy;
}

const NO_CUP: Vec2 = { x: -1e9, y: -1e9 };

/**
 * Flat-green roll (yards) whose perfect putt straight at the cup comes to rest PUTT_MARK_PAST_YD
 * past it, measured along the line, as the real sim rolls it on this green's slopes and fringe:
 * a few secant steps (PLAYS_LIKE_ITERS) to within PLAYS_LIKE_TOL_YD, never above PLAYS_LIKE_MAX_YD.
 */
export function puttMarkRollYd(hole: Hole, from: Vec2): number {
  const dx = hole.cup.x - from.x;
  const dy = hole.cup.y - from.y;
  const d = Math.hypot(dx, dy);
  const target = d + PUTT_MARK_PAST_YD;
  if (d < 1e-9) return target;
  const ux = dx / d;
  const uy = dy / d;
  const noCup: Hole = { ...hole, cup: NO_CUP };
  const lie = surfaceAt(hole, from);
  const reach = (r: number): number => reachAlongYd(noCup, from, ux, uy, r, lie);
  let r0 = target;
  let f0 = reach(r0) - target;
  if (Math.abs(f0) <= PLAYS_LIKE_TOL_YD) return r0;
  // Second guess: scale by how far the first roll got (exact on a plane with no fringe).
  const got = f0 + target;
  let r1 = clamp(got > 1e-3 ? (r0 * target) / got : r0 * 2, 0, PLAYS_LIKE_MAX_YD);
  for (let i = 1; i < PLAYS_LIKE_ITERS; i++) {
    const f1 = reach(r1) - target;
    if (Math.abs(f1) <= PLAYS_LIKE_TOL_YD || Math.abs(f1 - f0) < 1e-9) return r1;
    const r2 = clamp(r1 - (f1 * (r1 - r0)) / (f1 - f0), 0, PLAYS_LIKE_MAX_YD);
    r0 = r1;
    f0 = f1;
    r1 = r2;
  }
  return r1;
}

/** Everything the putting view needs about a putt, fixed when it is set up. */
export interface PuttSetup {
  toCupYd: number; // straight-line distance to the cup
  rangeYd: number; // flat-green roll at a full pull
  markPull: number; // 0..1, the cup mark on the ring
  playsLikeYd: number; // flat-green distance this putt plays like on its slopes (sim)
  sloped: boolean; // playsLikeYd differs enough from toCupYd to show, and the cup mark sits at the sim's pull
}

/**
 * Set a putt up. The cup mark rolls the flat distance plus PUTT_MARK_PAST_YD, unless the slopes
 * make the putt play more than PLAYS_LIKE_MIN_FRAC (and PLAYS_LIKE_MIN_YD) longer or shorter: then
 * it moves to the pull the sim says comes to rest PUTT_MARK_PAST_YD past the cup. The feet labels
 * on the ring stay flat-green feet.
 */
export function puttSetup(hole: Hole, from: Vec2): PuttSetup {
  const toCupYd = Math.hypot(hole.cup.x - from.x, hole.cup.y - from.y);
  const rangeYd = puttRangeYd(hole, from);
  const markYd = puttMarkRollYd(hole, from);
  // On a plane the roll needed scales with the distance, so the cup itself plays like this:
  const playsLikeYd = toCupYd > 1e-9 ? (markYd * toCupYd) / (toCupYd + PUTT_MARK_PAST_YD) : 0;
  const sloped = Math.abs(playsLikeYd - toCupYd) > Math.max(PLAYS_LIKE_MIN_FRAC * toCupYd, PLAYS_LIKE_MIN_YD);
  const markPull = sloped ? puttPowerFor(markYd, rangeYd) : puttMarkPull(toCupYd, rangeYd);
  return { toCupYd, rangeYd, markPull, playsLikeYd, sloped };
}
