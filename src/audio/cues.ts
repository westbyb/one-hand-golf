// Pure mapping from game events to sound cues and haptic patterns. No Web Audio here.
import { Surface, type BallEvent, type Club } from '../core/types';
import * as A from './tuning';

export type Cue =
  | { kind: 'strike'; power: number; club: Club }
  | { kind: 'thud'; surface: Surface; gain: number }
  | { kind: 'splash' }
  | { kind: 'knock' }
  | { kind: 'cup' }
  | { kind: 'tick' };

/** Everything the game can ask for. 'ball' carries a BallEvent. */
export type AudioEvent = 'tick' | 'full' | 'impact' | 'ball';

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));
const landGain = (speed: number): number => A.LAND_GAIN_MIN + (1 - A.LAND_GAIN_MIN) * clamp01(speed / A.LAND_SPEED_FULL);

/** One entry per BallEvent type; the Record type makes a missing one a compile error. */
export const BALL_CUES: { [K in BallEvent['type']]: (e: Extract<BallEvent, { type: K }>) => Cue | null } = {
  landed: (e) => (e.surface === Surface.Water ? { kind: 'splash' } : { kind: 'thud', surface: e.surface, gain: landGain(e.speed) }),
  bounced: (e) => ({ kind: 'thud', surface: e.surface, gain: landGain(e.speed) * A.BOUNCE_GAIN_SCALE }),
  hitTree: () => ({ kind: 'knock' }),
  enteredWater: () => ({ kind: 'splash' }),
  outOfBounds: () => null, // the message sheet covers it; no sound
  holed: () => ({ kind: 'cup' }),
  lipOut: (e) => ({ kind: 'thud', surface: Surface.Green, gain: A.LIP_OUT_GAIN * e.strength }), // a soft knock off the far lip
  stopped: () => null, // a stop is silent, the last bounce already thudded
};

export function cueForBall(e: BallEvent): Cue | null {
  return (BALL_CUES[e.type] as (e: BallEvent) => Cue | null)(e);
}

/** Vibration pattern for a ball event, or null. */
export function hapticForBall(e: BallEvent): number | number[] | null {
  return e.type === 'holed' ? A.HAPTIC_HOLED_MS : null;
}
