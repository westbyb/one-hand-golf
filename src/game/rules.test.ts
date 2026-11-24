import { describe, expect, it } from 'vitest';
import { Surface } from '../core/types';
import type { BallEvent } from '../core/types';
import { makeHole } from '../sim/testing';
import { applyShot, findDropSpot } from './rules';

// Water band across y 200..260; tee below at y 460, cup above at y 40.
const hole = makeHole({ paints: [{ rect: [0, 200, 120, 260], surface: Surface.Water }, { rect: [0, 0, 120, 20], surface: Surface.OutOfBounds }] });
const from = { x: 60, y: 400 };

describe('applyShot', () => {
  it('a plain stop is one stroke, ball stays where it lies', () => {
    const o = applyShot(hole, from, 0, [{ type: 'stopped', pos: { x: 60, y: 300 }, surface: Surface.Fairway }], { x: 60, y: 300 });
    expect(o).toMatchObject({ kind: 'rest', strokes: 1, penalty: 0, lie: Surface.Fairway });
    expect(o.pos).toEqual({ x: 60, y: 300 });
  });

  it('water adds one stroke and drops on dry ground no nearer the hole', () => {
    const crossing = { x: 60, y: 260.5 };
    const ev: BallEvent[] = [{ type: 'enteredWater', pos: { x: 60, y: 255 }, crossing }];
    const o = applyShot(hole, from, 1, ev, { x: 60, y: 255 });
    expect(o.kind).toBe('water');
    expect(o.strokes).toBe(3); // 1 before + shot + penalty
    expect(o.penalty).toBe(1);
    expect([Surface.Fairway, Surface.Rough]).toContain(o.lie);
    const d = (p: { x: number; y: number }) => Math.hypot(p.x - hole.cup.x, p.y - hole.cup.y);
    expect(d(o.pos)).toBeGreaterThanOrEqual(d(crossing) - 0.01);
  });

  it('drop spot skips water that is nearer the hole', () => {
    // crossing on the far (uphill) edge: dry ground nearer the cup must not be chosen
    const spot = findDropSpot(hole, { x: 60, y: 199.5 });
    expect(spot).not.toBeNull();
    const d = (p: { x: number; y: number }) => Math.hypot(p.x - 60, p.y - 40);
    expect(d(spot!)).toBeGreaterThanOrEqual(d({ x: 60, y: 199.5 }) - 0.01);
  });

  it('out of bounds is +1 and replays from the previous spot', () => {
    const ev: BallEvent[] = [{ type: 'outOfBounds', pos: { x: 60, y: 10 }, crossing: { x: 60, y: 20 } }];
    const o = applyShot(hole, from, 0, ev, { x: 60, y: 10 });
    expect(o).toMatchObject({ kind: 'outOfBounds', strokes: 2, penalty: 1 });
    expect(o.pos).toEqual(from);
  });

  it('holing out ends the hole with the strokes taken', () => {
    const o = applyShot(hole, from, 2, [{ type: 'holed', pos: hole.cup }], hole.cup);
    expect(o).toMatchObject({ kind: 'holed', strokes: 3, scoreStrokes: 3 });
  });

  it('the stroke cap (par + 5) picks the ball up', () => {
    const o = applyShot(hole, from, 8, [{ type: 'stopped', pos: { x: 60, y: 300 }, surface: Surface.Fairway }], { x: 60, y: 300 });
    expect(o).toMatchObject({ kind: 'pickedUp', strokes: 9, scoreStrokes: 9 });
    // a penalty past the cap still scores the cap
    const w = applyShot(hole, from, 8, [{ type: 'outOfBounds', pos: { x: 60, y: 10 }, crossing: { x: 60, y: 20 } }], { x: 60, y: 10 });
    expect(w).toMatchObject({ kind: 'pickedUp', strokes: 10, scoreStrokes: 9 });
    // one stroke under the cap is still played
    expect(applyShot(hole, from, 7, [{ type: 'stopped', pos: { x: 60, y: 300 }, surface: Surface.Fairway }], { x: 60, y: 300 }).kind).toBe('rest');
  });
});
