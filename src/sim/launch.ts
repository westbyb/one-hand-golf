// Turns a swing into the ball's starting state.
import { Surface } from '../core/types';
import type { BallState, Club, Rng, SwingResult, Vec2 } from '../core/types';
import { clamp } from '../core/vec';
import { launchSpeedForCarry } from './flight';
import { puttDistanceYd } from './putt';
import {
  BACKSPIN_PER_LOFT,
  LIES,
  PUTTER_ROLL_DECEL,
  PUTTER_SPREAD_MUL,
  TEMPO_DISTANCE_LOSS,
  TEMPO_MIN,
  TEMPO_SPREAD_MUL,
  WEDGE_IDS,
} from './tuning';

/** 0 for an ideal tempo .. 1 for the worst; always 0 for the putter (flick speed never changes a putt). */
function tempoLoss(club: Club, tempo: number): number {
  return club.isPutter ? 0 : (1 - clamp(tempo, TEMPO_MIN, 1)) / (1 - TEMPO_MIN);
}

/**
 * Distance the club is aiming for in yards (carry for full swings, roll for the putter). A putt
 * rolls puttDistanceYd of its range (puttRangeYd, default the longest) and ignores tempo.
 */
export function targetDistance(club: Club, power: number, tempo: number, lie: Surface, powerNoise = 0, puttRangeYd = club.maxPowerYd): number {
  const tempoMul = 1 - TEMPO_DISTANCE_LOSS * tempoLoss(club, tempo);
  const l = LIES[lie];
  const lieMul = club.isPutter ? 1 : WEDGE_IDS.includes(club.id) ? l.wedgeDistanceMul : l.distanceMul;
  const base = club.isPutter ? puttDistanceYd(power, puttRangeYd) : club.maxPowerYd * clamp(power, 0, 1);
  return base * (1 + powerNoise) * tempoMul * lieMul;
}

/**
 * Launch the ball. aimRad: 0 = +x, clockwise positive on screen (+y down).
 * Always draws exactly two numbers from rng (power spread, direction spread).
 */
export function launchBall(
  from: Vec2,
  aimRad: number,
  club: Club,
  swing: SwingResult,
  lie: Surface,
  rng: Rng,
): BallState {
  const l = LIES[lie];
  const spreadMul = (1 + (TEMPO_SPREAD_MUL - 1) * tempoLoss(club, swing.tempo)) * (club.isPutter ? PUTTER_SPREAD_MUL : 1);
  const powerNoise = rng.range(-1, 1) * l.powerSpread * spreadMul;
  const angle = aimRad + rng.range(-1, 1) * l.angleSpread * spreadMul;

  const dist = targetDistance(club, swing.power, swing.tempo, lie, powerNoise, swing.puttRangeYd);
  const dir = { x: Math.cos(angle), y: Math.sin(angle) };
  const ball: BallState = {
    pos: { x: from.x, y: from.y },
    z: 0,
    vel: { x: 0, y: 0 },
    vz: 0,
    spin: 0,
    phase: 'rest',
    age: 0,
    shape: 0,
    bounces: 0,
    rollFactor: club.rollFactor,
    inTree: -1,
  };
  if (dist <= 1e-6) return ball;

  if (club.isPutter) {
    const speed = Math.sqrt(2 * PUTTER_ROLL_DECEL * dist);
    ball.vel = { x: dir.x * speed, y: dir.y * speed };
    ball.phase = 'roll';
    ball.fringePutt = lie !== Surface.Green; // putting from the fringe: see PUTT_FRINGE_DECEL
    return ball;
  }

  const speed = launchSpeedForCarry(dist, club.loftRad);
  const horiz = speed * Math.cos(club.loftRad);
  ball.vel = { x: dir.x * horiz, y: dir.y * horiz };
  ball.vz = speed * Math.sin(club.loftRad);
  ball.spin = BACKSPIN_PER_LOFT * club.loftRad;
  ball.shape = clamp(swing.shape, -1, 1);
  ball.phase = 'flight';
  return ball;
}
