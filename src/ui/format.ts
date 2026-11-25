// Text shown in the HUD. Pure, so it can be tested without a browser.
import type { Club, SwingResult } from '../core/types';
import { FEET_PER_YD, ON_LINE_DEG, PUSH_STRAIGHT_RAD, SHORT_NAME_MAX, SLIGHT_SHAPE, SOFT_TEMPO } from './tuning';

const DEG = 180 / Math.PI;

/** Score to par: E, +2, -1. */
export function formatToPar(n: number): string {
  return n === 0 ? 'E' : n > 0 ? `+${n}` : `${n}`;
}

/** Distance: yards, or feet when short and on the green. */
export function formatDistance(yd: number, feet: boolean): string {
  return feet ? `${Math.max(1, Math.round(yd * FEET_PER_YD))} ft` : `${Math.round(yd)} y`;
}

/** Club name that fits the stepper. */
export function shortClubName(c: Club): string {
  return c.name.length > SHORT_NAME_MAX ? c.id.toUpperCase() : c.name;
}

/** Name for a hole score against par. */
export function scoreName(strokes: number, par: number, pickedUp: boolean): string {
  if (pickedUp) return 'Picked up';
  if (strokes === 1) return 'Hole in one!';
  const names: Record<number, string> = { [-3]: 'Albatross', [-2]: 'Eagle', [-1]: 'Birdie', 0: 'Par', 1: 'Bogey', 2: 'Double bogey', 3: 'Triple bogey' };
  const d = strokes - par;
  return names[d] ?? formatToPar(d);
}

/** Post-shot readout: power percent (or the putt's flat-green feet) and straight / left / right. */
export function swingReadout(r: SwingResult, putt: boolean, puttFt?: number): string {
  const pct = putt && puttFt !== undefined ? `${puttFt} ft` : `${Math.round(r.power * 100)}%`;
  let dir: string;
  if (putt) {
    const p = r.push ?? 0;
    dir = Math.abs(p) < PUSH_STRAIGHT_RAD ? 'Straight' : p > 0 ? 'Pushed right' : 'Pulled left';
  } else {
    dir = shotShapeWords(r.shape, r.push ?? 0);
  }
  return `${pct} · ${dir}${r.tempo < SOFT_TEMPO ? ' · soft flick' : ''}`;
}

/** A full shot's shape in words: the curve ("Slight right"), the start line ("Pushed right"), or both ("Left to right"). */
function shotShapeWords(shape: number, push: number): string {
  const side = shape < 0 ? 'left' : 'right';
  const curve = shape === 0 ? 'Straight' : Math.abs(shape) < SLIGHT_SHAPE ? `Slight ${side}` : side === 'left' ? 'Left' : 'Right';
  if (Math.abs(push) < PUSH_STRAIGHT_RAD) return curve;
  const start = push > 0 ? 'right' : 'left';
  if (shape === 0) return push > 0 ? 'Pushed right' : 'Pulled left';
  if (start !== side) return start === 'left' ? 'Left to right' : 'Right to left';
  return push > 0 ? 'Pushed, curves right' : 'Pulled, curves left';
}

/** Aim offset from the suggested line: "On line", "3° R". offsetRad positive is clockwise (right). */
export function aimOffset(offsetRad: number): string {
  const d = offsetRad * DEG;
  if (Math.abs(d) < ON_LINE_DEG) return 'On line';
  return `${Math.round(Math.abs(d))}° ${d > 0 ? 'R' : 'L'}`;
}
