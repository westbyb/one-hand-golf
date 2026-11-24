// Putt power mapping (DESIGN 4.3): a curve, so short putts get most of the pull and fine control.
import { clamp } from '../core/vec';
import { PUTT_MAX_YD, PUTT_QUARTER_YD } from './tuning';

/** Exponent k of distance = max * power ^ k, set so a quarter pull rolls PUTT_QUARTER_YD. */
export function puttCurveExp(maxYd = PUTT_MAX_YD): number {
  return Math.log(PUTT_QUARTER_YD / maxYd) / Math.log(0.25);
}

/** Yards a putt rolls on a flat green at this power (0..1), before tempo and spread. */
export function puttDistanceYd(power: number, maxYd = PUTT_MAX_YD): number {
  return maxYd * Math.pow(clamp(power, 0, 1), puttCurveExp(maxYd));
}

/** Power (0..1) that rolls distanceYd on a flat green: the inverse of puttDistanceYd. */
export function puttPowerFor(distanceYd: number, maxYd = PUTT_MAX_YD): number {
  if (distanceYd <= 0) return 0;
  return clamp(Math.pow(distanceYd / maxYd, 1 / puttCurveExp(maxYd)), 0, 1);
}
