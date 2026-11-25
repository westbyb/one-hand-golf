// Spin swipe after the strike: a finger move on the pad, in CSS px, turns into spin to add.
// Up the screen adds topspin, down adds backspin, sideways adds side spin that way; the opposite
// direction takes it off again. One swipe adds at most a share of full spin per axis, so a
// little spin is easy and more takes several swipes. Pure: the DOM wiring is in ui/spinpad.ts.
import type { Vec2 } from '../core/types';
import { SPIN_PER_SWIPE_MAX, SPIN_SWIPE_FULL_PX } from './tuning';

/** Spin change for a finger move of (dx, dy) px, screen axes (+y down): x side, y top (+) or back (-). */
export function swipeSpin(dxPx: number, dyPx: number, fullPx: number = SPIN_SWIPE_FULL_PX): Vec2 {
  return { x: dxPx / fullPx, y: -dyPx / fullPx };
}

/**
 * Limits one swipe's spin. stroke is the net spin this swipe has added so far, delta the next
 * change; returns the part of delta to apply (each axis keeps the swipe's net within +-max).
 */
export function strokeSpin(stroke: Vec2, delta: Vec2, max: number = SPIN_PER_SWIPE_MAX): Vec2 {
  const lim = (s: number, d: number): number => Math.max(-max, Math.min(max, s + d)) - s;
  return { x: lim(stroke.x, delta.x), y: lim(stroke.y, delta.y) };
}
