// Spin added after the strike: while the ball is in the air the player swipes on the pad to add
// side spin (curves the rest of the flight, kicks at landing) and top or back spin (more or less
// speed kept at each contact, then a push forward or back as the ball settles into its roll).
import type { BallState, Surface, Vec2 } from '../core/types';
import {
  SPIN_BACK_KEEP_LOSS,
  SPIN_BACK_ROLL_SPEED,
  SPIN_GRIP,
  SPIN_SIDE_ACCEL,
  SPIN_SIDE_KICK,
  SPIN_TOP_KEEP_GAIN,
  SPIN_TOP_ROLL_SPEED,
} from './tuning';

const clamp1 = (v: number): number => Math.max(-1, Math.min(1, v));

/** Spin can be added until the ball first touches the ground. */
export function canAddSpin(b: BallState): boolean {
  return b.phase === 'flight' && (b.bounces ?? 0) === 0;
}

/** Adds (or, with the opposite sign, removes) spin; each axis stays within -1..1. */
export function addSpin(b: BallState, delta: Vec2): void {
  if (!canAddSpin(b)) return;
  const s = b.addedSpin ?? { x: 0, y: 0 };
  b.addedSpin = { x: clamp1(s.x + delta.x), y: clamp1(s.y + delta.y) };
}

/** One airborne step of side spin: a push to the right (+) or left (-) of travel. */
export function spinInFlight(b: BallState, dt: number): void {
  const side = b.addedSpin?.x ?? 0;
  const h = Math.hypot(b.vel.x, b.vel.y);
  if (side === 0 || h < 1e-6) return;
  const k = (side * SPIN_SIDE_ACCEL * dt) / h;
  const vx = b.vel.x;
  b.vel.x += -b.vel.y * k;
  b.vel.y += vx * k;
}

/**
 * At each ground contact, after the normal bounce: top or back spin changes the speed kept, the
 * first contact kicks sideways, and once the ball rolls the rest of the spin bites and is used up.
 */
export function spinAtContact(b: BallState, surf: Surface): void {
  const s = b.addedSpin;
  if (!s) return;
  const grip = SPIN_GRIP[surf];
  const len = Math.hypot(b.vel.x, b.vel.y); // the bounce only scales the speed: this is still the line of travel
  if (len < 1e-6) {
    b.addedSpin = undefined;
    return;
  }
  const ux = b.vel.x / len;
  const uy = b.vel.y / len;
  const mul = 1 + s.y * grip * (s.y >= 0 ? SPIN_TOP_KEEP_GAIN : SPIN_BACK_KEEP_LOSS);
  b.vel.x *= mul;
  b.vel.y *= mul;
  if ((b.bounces ?? 0) === 1 && s.x !== 0) {
    const kick = s.x * SPIN_SIDE_KICK * grip; // right of travel is (-uy, ux) with +y down the screen
    b.vel.x += -uy * kick;
    b.vel.y += ux * kick;
  }
  if (b.phase === 'roll') {
    const push = s.y * grip * (s.y >= 0 ? SPIN_TOP_ROLL_SPEED : SPIN_BACK_ROLL_SPEED);
    b.vel.x += ux * push;
    b.vel.y += uy * push;
    b.addedSpin = undefined;
  } else {
    b.addedSpin = { x: 0, y: s.y }; // side spin is spent at the first contact
  }
}
