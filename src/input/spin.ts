// Spin swipe after the strike: a finger move on the pad, in CSS px, turns into spin to add.
// Up the screen adds topspin, down adds backspin, sideways adds side spin that way; the opposite
// direction takes it off again. Pure: the DOM wiring is in ui/spinpad.ts.
import type { Vec2 } from '../core/types';
import { SPIN_SWIPE_FULL_PX } from './tuning';

/** Spin change for a finger move of (dx, dy) px, screen axes (+y down): x side, y top (+) or back (-). */
export function swipeSpin(dxPx: number, dyPx: number, fullPx: number = SPIN_SWIPE_FULL_PX): Vec2 {
  return { x: dxPx / fullPx, y: -dyPx / fullPx };
}
