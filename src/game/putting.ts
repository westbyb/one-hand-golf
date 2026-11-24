// Putting pace and club rules: the gimme tap-in and putting from the fringe. Pure.
import { Surface } from '../core/types';
import type { Hole, Vec2 } from '../core/types';
import { surfaceAt } from '../sim/terrain';
import {
  FRINGE_PUTT_MAX_CUP_YD, FRINGE_PUTT_MAX_YD, FRINGE_SAMPLE_YD, GIMME_ENABLED, GIMME_RADIUS_YD,
} from './tuning';

/** A ball resting this close to the cup is tapped in for one stroke. */
export function isGimme(hole: Hole, pos: Vec2, enabled = GIMME_ENABLED): boolean {
  return enabled && Math.hypot(hole.cup.x - pos.x, hole.cup.y - pos.y) <= GIMME_RADIUS_YD;
}

/**
 * Off the green but close: the straight line to the cup crosses only short fairway (the fringe)
 * before the green, so the putter is the sensible default. The wedge stays on the stepper.
 */
export function putterFromFringe(hole: Hole, ball: Vec2, lie: Surface): boolean {
  if (lie !== Surface.Fairway) return false;
  const dx = hole.cup.x - ball.x;
  const dy = hole.cup.y - ball.y;
  const d = Math.hypot(dx, dy);
  if (d > FRINGE_PUTT_MAX_CUP_YD) return false;
  let fringe = 0;
  for (let s = 0; s < d; s += FRINGE_SAMPLE_YD) {
    const surf = surfaceAt(hole, { x: ball.x + (dx / d) * s, y: ball.y + (dy / d) * s });
    if (surf === Surface.Green) return true;
    if (surf !== Surface.Fairway) return false;
    fringe += FRINGE_SAMPLE_YD;
    if (fringe > FRINGE_PUTT_MAX_YD) return false;
  }
  return false;
}
