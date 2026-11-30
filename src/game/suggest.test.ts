import { describe, expect, it } from 'vitest';
import { Surface } from '../core/types';
import { makeHole } from '../sim/testing';
import type { Hole } from '../core/types';
import { getClub } from '../sim/clubs';
import { carryOverGround, carryToRise, effectiveCarry, pickClub, suggestShot } from './suggest';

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

/** The fixture hole on a plane rising `up` yards per yard toward -y (up the screen). */
function sloped(up: number): Hole {
  const h = makeHole({ height: 600, tee: { x: 60, y: 580 }, cup: { x: 60, y: 40 } });
  const cell = 4;
  const cols = Math.ceil(h.width / cell) + 1;
  const rows = Math.ceil(h.height / cell) + 1;
  const data = new Float32Array(cols * rows);
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) data[j * cols + i] = (600 - j * cell) * up;
  h.terrain = { cell, cols, rows, data };
  return h;
}

describe('elevation (DESIGN 6.2.9)', () => {
  it('uphill shots come down sooner and downhill ones later', () => {
    const c = getClub('7i');
    expect(carryToRise(c, Surface.Fairway, 0)).toBe(effectiveCarry(c, Surface.Fairway));
    expect(carryToRise(c, Surface.Fairway, 10)).toBeLessThan(effectiveCarry(c, Surface.Fairway) - 5);
    expect(carryToRise(c, Surface.Fairway, -10)).toBeGreaterThan(effectiveCarry(c, Surface.Fairway) + 5);
  });

  it('picks more club for an uphill target and less for a downhill one', () => {
    const level = pickClub(150, Surface.Fairway);
    const up = pickClub(150, Surface.Fairway, 12);
    const down = pickClub(150, Surface.Fairway, -12);
    expect(up.carryYd).toBeGreaterThan(level.carryYd);
    expect(down.carryYd).toBeLessThan(level.carryYd);
  });

  it('puts the aim ring where the shot lands on the slope', () => {
    const c = getClub('7i');
    const from = { x: 60, y: 500 };
    const flat = carryOverGround(hole, from, -Math.PI / 2, c, Surface.Fairway);
    expect(flat).toBe(effectiveCarry(c, Surface.Fairway));
    const up = carryOverGround(sloped(0.06), from, -Math.PI / 2, c, Surface.Fairway);
    const down = carryOverGround(sloped(0.06), from, Math.PI / 2, c, Surface.Fairway);
    expect(up).toBeLessThan(flat - 4);
    expect(down).toBeGreaterThan(flat + 4);
  });
});
