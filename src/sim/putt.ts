// Putt power mapping (DESIGN 4.3): the one place that turns a pull into putt feet. Each putt gets
// a range (what a full pull rolls on a flat green) from a short ladder, picked from the ball and
// cup when the putt is set up. Inside the range distance grows near linearly with the pull. The
// ring labels, cup mark, aim line, suggestShot, the bot and launchBall all read these functions.
import { Surface } from '../core/types';
import type { Hole, Vec2 } from '../core/types';
import { clamp } from '../core/vec';
import { greenSlopeAt, surfaceAt } from './terrain';
import {
  GRAVITY,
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

/** Everything the putting view needs about a putt, fixed when it is set up. */
export interface PuttSetup {
  toCupYd: number; // straight-line distance to the cup
  rangeYd: number; // flat-green roll at a full pull
  markPull: number; // 0..1, the cup mark on the ring
}

export function puttSetup(hole: Hole, from: Vec2): PuttSetup {
  const toCupYd = Math.hypot(hole.cup.x - from.x, hole.cup.y - from.y);
  const rangeYd = puttRangeYd(hole, from);
  return { toCupYd, rangeYd, markPull: puttMarkPull(toCupYd, rangeYd) };
}
