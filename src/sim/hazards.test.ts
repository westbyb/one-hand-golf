import { describe, expect, it } from 'vitest';
import { createRng } from '../core/rng';
import { Surface } from '../core/types';
import type { BallEvent, BallState, Hole } from '../core/types';
import { dist } from '../core/vec';
import { getClub } from './clubs';
import { simulateShot, takeShot } from './shot';
import { stepBall } from './step';
import { surfaceAt } from './terrain';
import { AIM_UP, corridorHole, pondHole, treeHole } from './testing';

const FULL = { power: 1, tempo: 1, shape: 0 };
const find = <T extends BallEvent['type']>(events: BallEvent[], type: T) =>
  events.find((e) => e.type === type) as Extract<BallEvent, { type: T }> | undefined;

describe('water', () => {
  const hole = pondHole({ x: 60, y: 200 }, 20); // pond spans y 180..220

  it('a ball landing in the pond reports where it crossed in', () => {
    const from = { x: 60, y: 330 };
    const r = takeShot(hole, from, AIM_UP, getClub('9i'), FULL, Surface.Fairway, createRng(1));
    const landed = find(r.events, 'landed')!;
    expect(landed.surface).toBe(Surface.Water);
    const w = find(r.events, 'enteredWater')!;
    expect(w).toBeDefined();
    expect(surfaceAt(hole, w.pos)).toBe(Surface.Water);
    expect(surfaceAt(hole, w.crossing)).not.toBe(Surface.Water);
    expect(w.crossing.y).toBeGreaterThan(w.pos.y); // came from the south (tee side)
    expect(w.crossing.y).toBeLessThan(221);
    expect(w.crossing.y).toBeGreaterThan(219);
    expect(r.ball.phase).toBe('rest');
    expect(r.events.some((e) => e.type === 'stopped')).toBe(false);
  });

  it('a ball rolling into the pond enters at the edge', () => {
    const ball: BallState = { pos: { x: 60, y: 245 }, z: 0, vel: { x: 0, y: -14 }, vz: 0, spin: 0, phase: 'roll' };
    const r = simulateShot(hole, ball);
    const w = find(r.events, 'enteredWater')!;
    expect(w).toBeDefined();
    expect(Math.abs(w.crossing.y - 220)).toBeLessThan(0.5);
    expect(r.ball.phase).toBe('rest');
  });

  it('a shot that flies over the pond is fine', () => {
    const r = takeShot(hole, { x: 60, y: 460 }, AIM_UP, getClub('driver'), { ...FULL, power: 1 }, Surface.Fairway, createRng(1));
    // driver carries 250: from y 460 lands near y 210, in the pond; shorter club lands clear
    const clear = takeShot(hole, { x: 60, y: 460 }, AIM_UP, getClub('5i'), FULL, Surface.Fairway, createRng(1));
    expect(find(clear.events, 'enteredWater')).toBeUndefined();
    expect(find(r.events, 'enteredWater')).toBeDefined();
  });
});

describe('out of bounds', () => {
  const hole = corridorHole(); // OOB for x < 20 and x > 100

  it('a ball landing outside reports the last in-bounds point', () => {
    const r = takeShot(hole, { x: 60, y: 460 }, AIM_UP - 0.45, getClub('7i'), FULL, Surface.Fairway, createRng(1));
    const o = find(r.events, 'outOfBounds')!;
    expect(o).toBeDefined();
    expect(o.pos.x).toBeLessThan(20);
    expect(o.crossing.x).toBeGreaterThanOrEqual(19.9);
    expect(surfaceAt(hole, o.crossing)).not.toBe(Surface.OutOfBounds);
    expect(dist(o.crossing, o.pos)).toBeGreaterThan(0);
    expect(r.ball.phase).toBe('rest');
  });

  it('a ball leaving the hole bounds counts as out of bounds', () => {
    const open = pondHole({ x: 60, y: 200 }, 5);
    const r = takeShot(open, { x: 60, y: 30 }, AIM_UP, getClub('driver'), FULL, Surface.Fairway, createRng(1));
    const o = find(r.events, 'outOfBounds')!;
    expect(o).toBeDefined();
    expect(o.crossing.y).toBeGreaterThanOrEqual(0);
    expect(o.pos.y).toBeLessThan(0);
  });

  it('a ball rolling out is reported at the edge', () => {
    const ball: BallState = { pos: { x: 30, y: 300 }, z: 0, vel: { x: -12, y: 0 }, vz: 0, spin: 0, phase: 'roll' };
    const r = simulateShot(hole, ball);
    const o = find(r.events, 'outOfBounds')!;
    expect(Math.abs(o.crossing.x - 20)).toBeLessThan(0.5);
  });

  it('a ball in bounds does not report it', () => {
    const r = takeShot(hole, { x: 60, y: 460 }, AIM_UP, getClub('7i'), FULL, Surface.Fairway, createRng(1));
    expect(find(r.events, 'outOfBounds')).toBeUndefined();
  });
});

describe('trees', () => {
  const tee = { x: 60, y: 460 };

  it('a ball below the canopy loses its speed and drops', () => {
    const hole = treeHole({ pos: { x: 60, y: 360 }, radius: 6, height: 40 }); // 100 yd up the line
    const r = takeShot(hole, tee, AIM_UP, getClub('9i'), FULL, Surface.Fairway, createRng(1));
    const hit = find(r.events, 'hitTree')!;
    expect(hit).toBeDefined();
    expect(hit.tree).toBe(0);
    expect(dist(hit.pos, hole.trees[0].pos)).toBeLessThan(6);
    expect(r.events.filter((e) => e.type === 'hitTree')).toHaveLength(1);
    expect(dist(r.ball.pos, tee)).toBeLessThan(120); // the 9i would have gone 140
    expect(r.events[0]).toBe(hit); // before landing
    expect(r.ball.phase).toBe('rest');
  });

  it('a ball above the canopy flies over', () => {
    const hole = treeHole({ pos: { x: 60, y: 360 }, radius: 6, height: 2 });
    const r = takeShot(hole, tee, AIM_UP, getClub('9i'), FULL, Surface.Fairway, createRng(1));
    expect(find(r.events, 'hitTree')).toBeUndefined();
    expect(dist(r.carryPos!, tee)).toBeGreaterThan(130);
  });

  it('a ball that misses the tree sideways is not touched', () => {
    const hole = treeHole({ pos: { x: 75, y: 360 }, radius: 6, height: 40 });
    const r = takeShot(hole, tee, AIM_UP, getClub('9i'), FULL, Surface.Fairway, createRng(1));
    expect(find(r.events, 'hitTree')).toBeUndefined();
  });

  it('a ball lying inside a canopy can still hit out of it', () => {
    const hole = treeHole({ pos: { x: 60, y: 460 }, radius: 6, height: 40 });
    const r = takeShot(hole, { x: 62, y: 460 }, AIM_UP, getClub('9i'), FULL, Surface.Fairway, createRng(1));
    expect(find(r.events, 'hitTree')).toBeUndefined();
    expect(dist(r.carryPos!, { x: 62, y: 460 })).toBeGreaterThan(125);
  });

  it('a ball rolling into a trunk loses its speed', () => {
    const hole = treeHole({ pos: { x: 60, y: 400 }, radius: 6, height: 20 });
    const ball: BallState = { pos: { x: 60, y: 420 }, z: 0, vel: { x: 0, y: -15 }, vz: 0, spin: 0, phase: 'roll' };
    const r = simulateShot(hole, ball);
    expect(find(r.events, 'hitTree')).toBeDefined();
    expect(r.ball.pos.y).toBeGreaterThan(398);
  });
});

describe('events and path', () => {
  it('a normal shot gives landed, bounces, then stopped, in order', () => {
    const hole = treeHole({ pos: { x: 5, y: 5 } });
    const r = takeShot(hole, { x: 60, y: 460 }, AIM_UP, getClub('7i'), FULL, Surface.Fairway, createRng(1));
    const types = r.events.map((e) => e.type);
    expect(types[0]).toBe('landed');
    expect(types[types.length - 1]).toBe('stopped');
    expect(types.filter((t) => t === 'landed')).toHaveLength(1);
    expect(types.filter((t) => t === 'stopped')).toHaveLength(1);
    const landed = find(r.events, 'landed')!;
    expect(landed.surface).toBe(Surface.Fairway);
    expect(landed.speed).toBeGreaterThan(20);
  });

  it('the path starts at the ball, ends at rest, and rises and falls', () => {
    const hole = treeHole({ pos: { x: 5, y: 5 } });
    const r = takeShot(hole, { x: 60, y: 460 }, AIM_UP, getClub('7i'), FULL, Surface.Fairway, createRng(1));
    expect(r.path[0]).toEqual({ pos: { x: 60, y: 460 }, z: 0, t: 0 });
    expect(r.path[r.path.length - 1].pos).toEqual(r.ball.pos);
    expect(Math.max(...r.path.map((p) => p.z))).toBeGreaterThan(15);
    for (let i = 1; i < r.path.length; i++) expect(r.path[i].t).toBeGreaterThanOrEqual(r.path[i - 1].t);
  });

  it('stepBall mutates the ball and does nothing once it rests', () => {
    const hole = treeHole({ pos: { x: 5, y: 5 } });
    const ball: BallState = { pos: { x: 60, y: 300 }, z: 0, vel: { x: 0, y: 0 }, vz: 0, spin: 0, phase: 'rest' };
    expect(stepBall(ball, hole as Hole, 1 / 120)).toEqual([]);
    expect(ball.pos).toEqual({ x: 60, y: 300 });
  });
});

