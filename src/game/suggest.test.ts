import { describe, expect, it } from 'vitest';
import { Surface } from '../core/types';
import { makeHole } from '../sim/testing';
import { suggestShot } from './suggest';

const hole = makeHole({ height: 600, tee: { x: 60, y: 580 }, cup: { x: 60, y: 40 } });
hole.centerline = [{ x: 60, y: 580 }, { x: 60, y: 340 }, { x: 60, y: 120 }, { x: 60, y: 40 }];

describe('suggestShot', () => {
  it('aims at the next waypoint with a long club from the tee', () => {
    const s = suggestShot(hole, hole.tee, Surface.Tee);
    expect(s.target).toEqual({ x: 60, y: 340 });
    expect(s.aimRad).toBeCloseTo(-Math.PI / 2, 5);
    expect(s.club.id).toBe('driver');
  });

  it('skips a waypoint the ball is already at', () => {
    const s = suggestShot(hole, { x: 60, y: 340 }, Surface.Fairway);
    expect(s.target).toEqual({ x: 60, y: 120 });
  });

  it('aims at the pin once it is in range and picks the closest carry', () => {
    const s = suggestShot(hole, { x: 60, y: 200 }, Surface.Fairway);
    expect(s.target).toEqual(hole.cup);
    expect(s.distanceYd).toBeCloseTo(160, 5);
    expect(s.club.id).toBe('7i');
  });

  it('allows for the lie', () => {
    const fairway = suggestShot(hole, { x: 60, y: 200 }, Surface.Fairway).club.carryYd;
    const rough = suggestShot(hole, { x: 60, y: 200 }, Surface.Rough).club.carryYd;
    expect(rough).toBeGreaterThan(fairway);
  });

  it('uses the putter on the green and aims at the cup', () => {
    const s = suggestShot(hole, { x: 70, y: 60 }, Surface.Green);
    expect(s.club.isPutter).toBe(true);
    expect(s.target).toEqual(hole.cup);
  });
});
