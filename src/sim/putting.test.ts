import { describe, expect, it } from 'vitest';
import { createRng } from '../core/rng';
import { Surface } from '../core/types';
import type { BallState, Hole } from '../core/types';
import { dist } from '../core/vec';
import { getClub } from './clubs';
import { greenSlopeAt } from './terrain';
import { launchBall } from './launch';
import { simulateShot, takeShot } from './shot';
import { flatGreenHole, makeHole, tiltedGreenHole } from './testing';

const putter = getClub('putter');
const START = { x: 20, y: 240 }; // far from the cup of the fixtures, on all-green holes
const bigGreen = (o = {}): Hole => makeHole({ base: Surface.Green, cup: { x: 100, y: 20 }, ...o });

function putt(hole: Hole, power: number, aim: number, from = START, seed = 5) {
  return takeShot(hole, from, aim, putter, { power, tempo: 1, shape: 0 }, Surface.Green, createRng(seed));
}

describe('putting on a flat green', () => {
  it('distance is a smooth, near linear function of power', () => {
    const hole = bigGreen();
    const d: number[] = [];
    for (let p = 0.1; p <= 1.0001; p += 0.05) d.push(dist(putt(hole, p, 0).ball.pos, START));
    for (let i = 1; i < d.length; i++) expect(d[i]).toBeGreaterThan(d[i - 1]);
    const steps = d.slice(1).map((v, i) => v - d[i]);
    const avg = steps.reduce((a, b) => a + b, 0) / steps.length;
    for (const s of steps) expect(Math.abs(s - avg)).toBeLessThan(avg * 0.1);
    expect(Math.abs(d[d.length - 1] - 30) / 30).toBeLessThan(0.03);
  });

  it('a putt launched at the ground starts rolling and ends at rest with a stopped event', () => {
    const r = putt(bigGreen(), 0.4, 0);
    expect(r.ball.phase).toBe('rest');
    expect(r.ball.z).toBe(0);
    expect(r.events.map((e) => e.type)).toEqual(['stopped']);
  });

  it('the same putt rolls shorter off the green', () => {
    const fairway = makeHole({ base: Surface.Fairway });
    const green = bigGreen();
    expect(dist(putt(fairway, 0.5, 0).ball.pos, START)).toBeLessThan(dist(putt(green, 0.5, 0).ball.pos, START) / 2);
  });
});

describe('the cup', () => {
  const hole = flatGreenHole(); // cup at (60,100)
  const rolling = (y: number, speed: number): BallState => ({
    pos: { x: 60, y },
    z: 0,
    vel: { x: 0, y: -speed },
    vz: 0,
    spin: 0,
    phase: 'roll',
  });

  it('a slow ball at the cup drops', () => {
    const r = simulateShot(hole, rolling(100.3, 0.8));
    expect(r.ball.phase).toBe('holed');
    expect(r.events.map((e) => e.type)).toEqual(['holed']);
    expect(r.ball.pos).toEqual(hole.cup);
  });

  it('a fast ball runs over the cup', () => {
    const r = simulateShot(hole, rolling(104, 4));
    expect(r.ball.phase).toBe('rest');
    expect(r.events.map((e) => e.type)).toEqual(['stopped']);
    expect(r.ball.pos.y).toBeLessThan(hole.cup.y - 5);
  });

  it('the capture radius is a little generous', () => {
    const edge = hole.cupRadius * 1.4;
    const ball = rolling(100.3, 0.8);
    ball.pos.x = hole.cup.x + edge;
    expect(simulateShot(hole, ball).ball.phase).toBe('holed');
    ball.pos.x = hole.cup.x + hole.cupRadius * 2.5;
    expect(simulateShot(hole, ball).ball.phase).toBe('rest');
  });

  it('a putt that would die just past the cup drops, one hit hard does not', () => {
    const from = { x: 60, y: 110 };
    const aimUp = -Math.PI / 2;
    const drop = takeShot(hole, from, aimUp, putter, { power: 10.4 / 30, tempo: 1, shape: 0 }, Surface.Green, createRng(1));
    expect(drop.ball.phase).toBe('holed');
    const hard = takeShot(hole, from, aimUp, putter, { power: 0.7, tempo: 1, shape: 0 }, Surface.Green, createRng(1));
    expect(hard.ball.phase).toBe('rest');
    expect(hard.ball.pos.y).toBeLessThan(hole.cup.y - 5);
  });
});

describe('green slope', () => {
  it('greenSlopeAt reports tilt as fall per yard, downhill', () => {
    const s = greenSlopeAt(tiltedGreenHole({ x: 4, y: -2 }), { x: 60, y: 100 });
    expect(s.x).toBeCloseTo(0.04);
    expect(s.y).toBeCloseTo(-0.02);
  });

  it('a bump pushes the ball away from its peak and a dip pulls it in', () => {
    const hole = bigGreen({ bumps: [{ pos: { x: 50, y: 50 }, radius: 10, height: 0.5 }] });
    expect(greenSlopeAt(hole, { x: 55, y: 50 }).x).toBeGreaterThan(0);
    expect(greenSlopeAt(hole, { x: 45, y: 50 }).x).toBeLessThan(0);
    const dip = bigGreen({ bumps: [{ pos: { x: 50, y: 50 }, radius: 10, height: -0.5 }] });
    expect(greenSlopeAt(dip, { x: 55, y: 50 }).x).toBeLessThan(0);
  });

  it('a tilted green bends the putt downhill', () => {
    const up = -Math.PI / 2;
    const from = { x: 60, y: 240 };
    const tilted = bigGreen({ tilt: { x: 6, y: 0 } }); // falls toward +x
    const r = putt(tilted, 0.6, up, from);
    expect(r.ball.pos.x).toBeGreaterThan(from.x + 0.5);
    const flatEnd = putt(bigGreen(), 0.6, up, from);
    expect(Math.abs(flatEnd.ball.pos.x - from.x)).toBeLessThan(0.2);
    const other = putt(bigGreen({ tilt: { x: -6, y: 0 } }), 0.6, up, from);
    expect(other.ball.pos.x).toBeLessThan(from.x - 0.5);
  });

  it('downhill putts run further than uphill ones', () => {
    const tilted = bigGreen({ tilt: { x: 4, y: 0 } });
    const down = dist(putt(tilted, 0.5, 0).ball.pos, START);
    const uphill = dist(putt(tilted, 0.5, Math.PI, { x: 80, y: 240 }).ball.pos, { x: 80, y: 240 });
    expect(down).toBeGreaterThan(uphill + 2);
  });

  it('a ball left on a steep slope keeps rolling, a gentle one holds', () => {
    const rest: BallState = { pos: { x: 60, y: 240 }, z: 0, vel: { x: 0.01, y: 0 }, vz: 0, spin: 0, phase: 'roll' };
    const steep = simulateShot(bigGreen({ tilt: { x: 12, y: 0 } }), rest);
    expect(steep.ball.pos.x).toBeGreaterThan(65);
    const gentle = simulateShot(bigGreen({ tilt: { x: 2, y: 0 } }), rest);
    expect(gentle.ball.pos.x).toBeLessThan(61);
  });

  it('launchBall for a putt does not leave the ground', () => {
    const b = launchBall(START, 0, putter, { power: 0.5, tempo: 1, shape: 1 }, Surface.Green, createRng(2));
    expect(b.phase).toBe('roll');
    expect(b.vz).toBe(0);
    expect(b.z).toBe(0);
  });
});
