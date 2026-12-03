// Airborne physics shared by stepBall and the launch calibration.
import type { BallState, Hole, HoleTerrain, Vec2 } from '../core/types';
import { terrainHeight } from '../gen/terrain';
import {
  DRAG_K,
  CARRY_MEMO_LEVELS,
  DT,
  GRAVITY,
  MIN_DESCENT_TAN,
  MPH_TO_YDS,
  SHAPE_ACCEL,
  SHAPE_FADE_SEC,
  WIND_FULL_HEIGHT,
  WIND_GAIN,
  WIND_HEIGHT_EXP,
} from './tuning';

export const NO_WIND: Vec2 = { x: 0, y: 0 };

/** Wind velocity at full height, yd/s, in world axes. */
export function windVector(hole: Hole): Vec2 {
  const v = hole.wind.speedMph * MPH_TO_YDS * WIND_GAIN;
  return { x: Math.cos(hole.wind.dir) * v, y: Math.sin(hole.wind.dir) * v };
}

/** 0..1 share of the full wind felt at height z. */
export function windHeightFactor(z: number): number {
  // Exact shortcuts for the ground and above full height: the same values without the pow.
  if (z <= 0) return 0;
  if (z >= WIND_FULL_HEIGHT) return 1;
  return Math.min(1, Math.pow(Math.max(z, 0) / WIND_FULL_HEIGHT, WIND_HEIGHT_EXP));
}

/**
 * One airborne step: gravity, drag against the moving air, shape push.
 * Returns true if the ball reached the ground this step; the ball is then moved to the exact
 * ground contact point (z = 0) with its velocity at impact. z stays height above the ground under
 * the ball, so over terrain it also changes as the ground rises or falls beneath the flight.
 */
export function stepFlight(b: BallState, wind: Vec2, dt: number, terrain?: HoleTerrain): boolean {
  const hf = wind.x === 0 && wind.y === 0 ? 0 : windHeightFactor(b.z); // calm air: the factor cannot matter
  const rx = b.vel.x - wind.x * hf;
  const ry = b.vel.y - wind.y * hf;
  const rz = b.vz;
  const air = Math.sqrt(rx * rx + ry * ry + rz * rz);
  let ax = -DRAG_K * air * rx;
  let ay = -DRAG_K * air * ry;
  const az = -GRAVITY - DRAG_K * air * rz;

  const age = b.age ?? 0;
  const shape = b.shape ?? 0;
  if (shape !== 0) {
    const h = Math.hypot(b.vel.x, b.vel.y);
    const fade = Math.max(0, 1 - age / SHAPE_FADE_SEC);
    if (h > 1e-6 && fade > 0) {
      const s = (shape * SHAPE_ACCEL * fade) / h; // push to the right of travel (screen, +y down)
      ax += -b.vel.y * s;
      ay += b.vel.x * s;
    }
  }

  b.vel.x += ax * dt;
  b.vel.y += ay * dt;
  b.vz += az * dt;

  // Ground under the ball at the end of the step, relative to here (linear along the step). The
  // launch step ignores it, so a ball struck off a slope always gets airborne first.
  const rise = terrain && age > 0
    ? terrainHeight(terrain, { x: b.pos.x + b.vel.x * dt, y: b.pos.y + b.vel.y * dt }) - terrainHeight(terrain, b.pos)
    : 0;
  const nz = b.z + b.vz * dt - rise;
  if (nz <= 0 && nz < b.z) {
    const f = b.z / (b.z - nz); // fraction of the step until the ground
    b.pos.x += b.vel.x * dt * f;
    b.pos.y += b.vel.y * dt * f;
    b.z = 0;
    b.age = age + dt * f;
    return true;
  }
  b.pos.x += b.vel.x * dt;
  b.pos.y += b.vel.y * dt;
  b.z = nz;
  b.age = age + dt;
  return false;
}

/** Horizontal distance flown on flat ground, no wind, no shape, for a launch speed and angle. */
export function carryForSpeed(speed: number, loftRad: number): number {
  const b: BallState = {
    pos: { x: 0, y: 0 },
    z: 0,
    vel: { x: speed * Math.cos(loftRad), y: 0 },
    vz: speed * Math.sin(loftRad),
    spin: 0,
    phase: 'flight',
  };
  for (let i = 0; i < 100000; i++) {
    if (stepFlight(b, NO_WIND, DT)) break;
  }
  return b.pos.x;
}

const carryMemo = new Map<string, number>();

/** carryForSpeed, memoised for the speeds every search shares (the top of its bisection tree). */
function sharedCarry(speed: number, loftRad: number): number {
  const key = speed + '|' + loftRad;
  const hit = carryMemo.get(key);
  if (hit !== undefined) return hit;
  const c = carryForSpeed(speed, loftRad);
  carryMemo.set(key, c);
  return c;
}

/** Launch speed (yd/s) that carries the given distance at the given launch angle. */
export function launchSpeedForCarry(carryYd: number, loftRad: number): number {
  if (carryYd <= 0) return 0;
  let hi = 40;
  while (sharedCarry(hi, loftRad) < carryYd && hi < 4000) hi *= 2;
  let lo = 0;
  for (let i = 0; i < 22; i++) {
    const mid = (lo + hi) / 2;
    const carry = i < CARRY_MEMO_LEVELS ? sharedCarry(mid, loftRad) : carryForSpeed(mid, loftRad);
    if (carry < carryYd) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

const descentMemo = new Map<string, number>();

/**
 * Tan of the angle a straight, windless shot of this carry and launch angle comes down at on flat
 * ground (memoised per carry and loft). A landing spot dh yards higher then comes about
 * dh / this yards sooner, a lower one later (DESIGN 6.2.9).
 */
export function descentTanForCarry(carryYd: number, loftRad: number): number {
  const key = `${carryYd.toFixed(2)}|${loftRad}`;
  const hit = descentMemo.get(key);
  if (hit !== undefined) return hit;
  const speed = launchSpeedForCarry(carryYd, loftRad);
  const b: BallState = {
    pos: { x: 0, y: 0 },
    z: 0,
    vel: { x: speed * Math.cos(loftRad), y: 0 },
    vz: speed * Math.sin(loftRad),
    spin: 0,
    phase: 'flight',
  };
  for (let i = 0; i < 100000; i++) {
    if (stepFlight(b, NO_WIND, DT)) break;
  }
  const tan = Math.max(MIN_DESCENT_TAN, -b.vz / Math.max(1e-6, b.vel.x));
  descentMemo.set(key, tan);
  return tan;
}
