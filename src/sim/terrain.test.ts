import { describe, expect, it } from 'vitest';
import { createRng } from '../core/rng';
import { Surface } from '../core/types';
import type { BallState, Hole, HoleTerrain, SwingResult } from '../core/types';
import { dist } from '../core/vec';
import { getClub } from './clubs';
import { simulateShot, takeShot } from './shot';
import { AIM_UP, fairwayHole } from './testing';

const FULL: SwingResult = { power: 1, tempo: 1, shape: 0 };

/** A plane through height 0 at y = 600 that rises `up` yards per yard toward -y (up the screen). */
function plane(hole: Hole, up: number): HoleTerrain {
  const cell = 4;
  const cols = Math.ceil(hole.width / cell) + 1;
  const rows = Math.ceil(hole.height / cell) + 1;
  const data = new Float32Array(cols * rows);
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) data[j * cols + i] = (600 - j * cell) * up;
  return { cell, cols, rows, data };
}

function course(up: number): Hole {
  const hole = fairwayHole({ height: 600, tee: { x: 60, y: 580 } });
  if (up !== 0) hole.terrain = plane(hole, up);
  return hole;
}

const shot = (hole: Hole, club: string, swing: Partial<SwingResult> = {}) =>
  takeShot(hole, hole.tee, AIM_UP, getClub(club), { ...FULL, ...swing }, Surface.Fairway, createRng(3));

describe('course terrain in the ball sim (DESIGN 6.2.9)', () => {
  it('a level terrain plays exactly like no terrain', () => {
    const a = shot(course(0), '7i');
    const hole = course(0);
    hole.terrain = plane(hole, 0);
    const b = shot(hole, '7i');
    expect(b.ball.pos.x).toBeCloseTo(a.ball.pos.x, 9);
    expect(b.ball.pos.y).toBeCloseTo(a.ball.pos.y, 9);
  });

  it('uphill lands short and downhill carries long', () => {
    const flat = course(0);
    const carry = (h: Hole): number => dist(shot(h, '7i').carryPos!, h.tee);
    const c0 = carry(flat);
    const up = carry(course(0.06));
    const down = carry(course(-0.06));
    expect(up).toBeLessThan(c0 - 4);
    expect(down).toBeGreaterThan(c0 + 4);
  });

  it('a ball rolls further downhill than uphill', () => {
    const roll = (h: Hole): number => {
      const r = shot(h, 'driver');
      return dist(r.ball.pos, r.carryPos!);
    };
    expect(roll(course(-0.05))).toBeGreaterThan(roll(course(0.05)) + 1);
  });

  it('a ball set down on a steep fairway slope runs downhill and stops', () => {
    const hole = course(0.35);
    const ball: BallState = { pos: { x: 60, y: 300 }, z: 0, vel: { x: 0, y: 0 }, vz: 0, spin: 0, phase: 'roll' };
    const r = simulateShot(hole, ball);
    expect(r.ball.phase).toBe('rest');
    expect(r.ball.pos.y).toBeGreaterThan(310); // downhill is +y
  });

  it('stays put on a gentle slope', () => {
    const hole = course(0.1);
    const ball: BallState = { pos: { x: 60, y: 300 }, z: 0, vel: { x: 0, y: 0 }, vz: 0, spin: 0, phase: 'roll' };
    const r = simulateShot(hole, ball);
    expect(dist(r.ball.pos, { x: 60, y: 300 })).toBeLessThan(0.01);
  });
});
