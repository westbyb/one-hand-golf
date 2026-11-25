// Putting aim: nudge and drag sizes that scale with the distance to the cup, and the golfer's
// words for where the aim points. Pure. Numbers live in AIM_TUNING (src/input/tuning.ts).

import { AIM_TUNING, type AimTuning } from './tuning';

const RAD_TO_DEG = 180 / Math.PI;
const FEET_PER_YD = 3;
const INCHES_PER_FOOT = 12;

/** Angle in degrees that subtends `cups` cup widths at the cup's distance (both in yards). */
function cupAngleDeg(cups: number, distYd: number, cupWidthYd: number): number {
  return Math.atan2(cups * cupWidthYd, Math.max(distYd, 1e-6)) * RAD_TO_DEG;
}

/** Putter tap nudge in degrees: puttNudgeCups cup widths at the cup's distance, within floor and ceiling. */
export function puttNudgeDeg(distYd: number, cupWidthYd: number, T: AimTuning = AIM_TUNING): number {
  const deg = cupAngleDeg(T.puttNudgeCups, distYd, cupWidthYd);
  return Math.min(T.puttNudgeMaxDeg, Math.max(T.puttNudgeMinDeg, deg));
}

/** Putter drag sensitivity as a fraction of the normal drag: the clamped nudge over puttDragRefNudgeDeg. */
export function puttDragScale(distYd: number, cupWidthYd: number, T: AimTuning = AIM_TUNING): number {
  return puttNudgeDeg(distYd, cupWidthYd, T) / T.puttDragRefNudgeDeg;
}

/**
 * Where the aim points, as said at the cup's distance. offsetRad is the aim minus the line to the
 * cup, positive clockwise (right). "At the cup", "6 in left", or "2.5 cups right" once the miss
 * is more than puttInchesMaxFt feet.
 */
export function puttAimText(offsetRad: number, distYd: number, cupWidthYd: number, T: AimTuning = AIM_TUNING): string {
  const off = Math.abs(offsetRad);
  const missYd = off >= Math.PI / 2 ? Infinity : Math.tan(off) * distYd;
  const cups = missYd / cupWidthYd;
  if (cups < T.puttAtCupCups) return 'At the cup';
  const side = offsetRad > 0 ? 'right' : 'left';
  const feet = missYd * FEET_PER_YD;
  if (feet <= T.puttInchesMaxFt) return `${Math.max(1, Math.round(feet * INCHES_PER_FOOT))} in ${side}`;
  const shown = cups < T.puttCupsWholeFrom ? Math.round(cups * 2) / 2 : Math.round(cups);
  return `${shown} ${shown === 1 ? 'cup' : 'cups'} ${side}`;
}
