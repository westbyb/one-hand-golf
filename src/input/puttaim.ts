// Putting aim: nudge and drag sizes that scale with the distance to the cup. Pure. Numbers live
// in AIM_TUNING (src/input/tuning.ts).

import { AIM_TUNING, type AimTuning } from './tuning';

const RAD_TO_DEG = 180 / Math.PI;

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
