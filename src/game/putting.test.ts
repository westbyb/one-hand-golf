import { describe, expect, it } from 'vitest';
import { Surface } from '../core/types';
import type { BallEvent, Vec2 } from '../core/types';
import { flatGreenHole, makeHole, type Paint } from '../sim/testing';
import { isGimme, putterFromFringe } from './putting';
import { Round } from './round';
import { applyShot } from './rules';
import { suggestShot } from './suggest';
import { GIMME_RADIUS_YD, STROKE_CAP_OVER_PAR } from './tuning';

const hole = flatGreenHole(); // green radius 30 around the cup at (60,100), fairway elsewhere
const from = { x: 60, y: 115 };
const stop = (p: Vec2): BallEvent[] => [{ type: 'stopped', pos: p, surface: Surface.Green }];
const near = (yd: number): Vec2 => ({ x: hole.cup.x + yd * 0.6, y: hole.cup.y + yd * 0.8 });

describe('gimme', () => {
  it('a ball resting within a foot and a half is tapped in for one more stroke', () => {
    expect(GIMME_RADIUS_YD * 3).toBeCloseTo(1.5, 1);
    const p = near(GIMME_RADIUS_YD * 0.9);
    const o = applyShot(hole, from, 1, stop(p), p);
    expect(o).toMatchObject({ kind: 'holed', strokes: 3, scoreStrokes: 3, penalty: 0, gimme: true });
    expect(o.pos).toEqual(hole.cup);
  });

  it('a ball further out is left to putt', () => {
    const p = near(GIMME_RADIUS_YD * 1.1);
    const o = applyShot(hole, from, 1, stop(p), p);
    expect(o).toMatchObject({ kind: 'rest', strokes: 2 });
    expect(o.gimme).toBeUndefined();
  });

  it('a holed putt is not charged a tap-in', () => {
    const o = applyShot(hole, from, 1, [{ type: 'holed', pos: hole.cup }], hole.cup);
    expect(o).toMatchObject({ kind: 'holed', strokes: 2 });
    expect(o.gimme).toBeUndefined();
  });

  it('is a flag: off, the ball stays where it stopped', () => {
    const p = near(GIMME_RADIUS_YD * 0.5);
    expect(isGimme(hole, p, false)).toBe(false);
    expect(applyShot(hole, from, 1, stop(p), p, false).kind).toBe('rest');
  });

  it('respects the stroke cap', () => {
    const cap = hole.par + STROKE_CAP_OVER_PAR;
    const p = near(0.2);
    expect(applyShot(hole, from, cap - 2, stop(p), p)).toMatchObject({ kind: 'holed', strokes: cap, scoreStrokes: cap });
    expect(applyShot(hole, from, cap - 1, stop(p), p).kind).toBe('pickedUp');
  });

  it('ends the hole in the round with the tap-in counted', () => {
    const round = Round.start({ mode: 'seeded', seed: 3, generate: () => hole });
    round.skipIntro();
    round.beginSwing();
    round.launch();
    const p = near(0.3);
    round.finishShot(stop(p), p);
    expect(round.phase).toBe('holed');
    expect(round.result).toMatchObject({ strokes: 2, score: 2, pickedUp: false });
  });
});

describe('putting from the fringe', () => {
  const small = (paints: Paint[] = []) =>
    makeHole({ cup: { x: 60, y: 100 }, paints: [{ circle: { x: 60, y: 100 }, r: 12, surface: Surface.Green }, ...paints] });
  const fringeBall = { x: 60, y: 114 }; // about 2 yd of fringe, then green

  it('just off the green defaults to the putter', () => {
    expect(putterFromFringe(small(), fringeBall, Surface.Fairway)).toBe(true);
    expect(suggestShot(small(), fringeBall, Surface.Fairway).club.isPutter).toBe(true);
  });

  it('further off, from rough or sand, or across a bunker, it chips', () => {
    const h = small();
    expect(putterFromFringe(h, { x: 60, y: 122 }, Surface.Fairway)).toBe(false); // 10 yd of fairway
    expect(suggestShot(h, { x: 60, y: 122 }, Surface.Fairway).club.isPutter).toBe(false);
    expect(putterFromFringe(h, fringeBall, Surface.Rough)).toBe(false);
    expect(putterFromFringe(h, fringeBall, Surface.Sand)).toBe(false);
    const bunkered = small([{ rect: [55, 112, 65, 113], surface: Surface.Sand }]);
    expect(putterFromFringe(bunkered, fringeBall, Surface.Fairway)).toBe(false);
  });

  it('a long way from the cup it chips even with a short fringe', () => {
    const big = makeHole({ cup: { x: 60, y: 60 }, paints: [{ circle: { x: 60, y: 60 }, r: 40, surface: Surface.Green }] });
    expect(putterFromFringe(big, { x: 60, y: 102 }, Surface.Fairway)).toBe(false);
  });
});
