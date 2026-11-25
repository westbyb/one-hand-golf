// Runs a whole shot to rest and records what happened.
import type { BallEvent, BallState, Club, Hole, Rng, SwingResult, Surface, Vec2 } from '../core/types';
import { launchBall } from './launch';
import { puttRangeYd } from './putt';
import { stepBall } from './step';
import { surfaceAt } from './terrain';
import { DT, MAX_SHOT_SECONDS, PATH_SAMPLE_DT } from './tuning';

export interface PathPoint {
  pos: Vec2; // yards
  z: number; // yards above ground
  t: number; // seconds since launch
}

export interface ShotResult {
  ball: BallState; // final state (a copy; the input is not touched)
  events: BallEvent[]; // all events in order
  path: PathPoint[]; // sampled path, always has the start and the end
  time: number; // seconds simulated
  /** Where the ball first touched the ground, or null if it never left a roll. */
  carryPos: Vec2 | null;
}

export interface SimulateOptions {
  dt?: number; // step in seconds, default 1/120
  maxSeconds?: number; // safety cap
  sampleDt?: number; // seconds between path samples
}

export function cloneBall(b: BallState): BallState {
  return { ...b, pos: { ...b.pos }, vel: { ...b.vel } };
}

/** Steps a launched ball at 120 Hz until it rests or is holed. */
export function simulateShot(hole: Hole, start: BallState, options: SimulateOptions = {}): ShotResult {
  const dt = options.dt ?? DT;
  const maxSeconds = options.maxSeconds ?? MAX_SHOT_SECONDS;
  const sampleDt = options.sampleDt ?? PATH_SAMPLE_DT;
  const ball = cloneBall(start);
  const events: BallEvent[] = [];
  const path: PathPoint[] = [{ pos: { ...ball.pos }, z: ball.z, t: 0 }];
  let carryPos: Vec2 | null = null;
  let t = 0;
  let nextSample = sampleDt;

  while ((ball.phase === 'flight' || ball.phase === 'roll') && t < maxSeconds) {
    const ev = stepBall(ball, hole, dt);
    t += dt;
    for (const e of ev) {
      events.push(e);
      if (e.type === 'landed' && !carryPos) carryPos = { ...e.pos };
    }
    if (ev.length > 0 || t >= nextSample) {
      path.push({ pos: { ...ball.pos }, z: ball.z, t });
      if (t >= nextSample) nextSample += sampleDt;
    }
  }
  if (ball.phase === 'flight' || ball.phase === 'roll') {
    // Safety net: never leave a ball moving.
    ball.vel = { x: 0, y: 0 };
    ball.vz = 0;
    ball.z = 0;
    ball.phase = 'rest';
    events.push({ type: 'stopped', pos: { ...ball.pos }, surface: surfaceAt(hole, ball.pos) });
  }
  const last = path[path.length - 1];
  if (last.t !== t) path.push({ pos: { ...ball.pos }, z: ball.z, t });
  return { ball, events, path, time: t, carryPos };
}

/** Launch and simulate in one call. A putt without a puttRangeYd gets the range for this ball and cup. */
export function takeShot(
  hole: Hole,
  from: Vec2,
  aimRad: number,
  club: Club,
  swing: SwingResult,
  lie: Surface,
  rng: Rng,
  options: SimulateOptions = {},
): ShotResult {
  const s = club.isPutter && swing.puttRangeYd === undefined ? { ...swing, puttRangeYd: puttRangeYd(hole, from) } : swing;
  return simulateShot(hole, launchBall(from, aimRad, club, s, lie, rng), options);
}
