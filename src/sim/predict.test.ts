import { describe, expect, it } from 'vitest';
import { Surface } from '../core/types';
import { getClub } from './clubs';
import { NO_SPREAD, PuttPredictor } from './predict';
import { puttMarkPull, puttSetup } from './putt';
import { takeShot } from './shot';
import { AIM_UP, flatGreenHole, tiltedGreenHole } from './testing';

const putter = getClub('putter');
const from = { x: 60, y: 115 }; // 15 yd below the cup at (60, 100)

describe('predicted putt path', () => {
  it('ends where a real simulated putt with the same inputs stops', () => {
    // Tilts up to the generator's steepest (2.6%).
    for (const tilt of [{ x: 0, y: 0 }, { x: 2.5, y: 0 }, { x: -1.5, y: 1.5 }, { x: 1, y: -2.4 }]) {
      const hole = tiltedGreenHole(tilt, { cupRadius: 0.09 });
      const s = puttSetup(hole, from);
      for (const [aim, pull] of [[AIM_UP + 0.05, s.markPull], [AIM_UP - 0.1, 0.4], [AIM_UP, 0.9]]) {
        const p = new PuttPredictor();
        p.update(hole, from, aim, pull, s.rangeYd, Surface.Green, putter);
        const r = takeShot(hole, from, aim, putter, { power: pull, tempo: 1, shape: 0, puttRangeYd: s.rangeYd }, Surface.Green, NO_SPREAD);
        const miss = Math.hypot(p.end.x - r.ball.pos.x, p.end.y - r.ball.pos.y);
        expect(miss, `tilt ${tilt.x},${tilt.y} aim ${aim} pull ${pull}`).toBeLessThan(0.1); // under 4 inches
        expect(p.holed).toBe(r.ball.phase === 'holed');
        expect(p.pts[(p.count - 1) * 2]).toBeCloseTo(p.end.x, 5);
      }
    }
  });

  it('bends downhill on a tilted green', () => {
    const hole = tiltedGreenHole({ x: 4, y: 0 }); // falls toward +x
    const p = new PuttPredictor();
    p.update(hole, from, AIM_UP, 0.6, puttSetup(hole, from).rangeYd, Surface.Green, putter);
    expect(p.count).toBeGreaterThan(5);
    const mid = Math.floor(p.count / 2);
    expect(p.pts[mid * 2]).toBeGreaterThan(from.x + 0.05);
    expect(p.end.x).toBeGreaterThan(p.pts[mid * 2]); // keeps breaking the same way
    const flat = new PuttPredictor();
    flat.update(flatGreenHole(), from, AIM_UP, 0.6, puttSetup(hole, from).rangeYd, Surface.Green, putter);
    expect(Math.abs(flat.end.x - from.x)).toBeLessThan(1e-3); // a flat green rolls straight
  });

  it('is not re-simulated when nothing changed', () => {
    const hole = tiltedGreenHole();
    const p = new PuttPredictor();
    expect(p.update(hole, from, AIM_UP, 0.5, 10, Surface.Green, putter)).toBe(true);
    for (let i = 0; i < 5; i++) expect(p.update(hole, { ...from }, AIM_UP, 0.5, 10, Surface.Green, putter)).toBe(false);
    expect(p.computes).toBe(1);
    p.update(hole, from, AIM_UP + 0.01, 0.5, 10, Surface.Green, putter); // aim
    p.update(hole, from, AIM_UP + 0.01, 0.55, 10, Surface.Green, putter); // pull
    p.update(hole, { x: 60, y: 114 }, AIM_UP + 0.01, 0.55, 10, Surface.Green, putter); // ball
    expect(p.computes).toBe(4);
  });
});

describe('plays-like distance', () => {
  it('is the flat distance on a flat green, with the flat cup mark', () => {
    const hole = flatGreenHole({ cupRadius: 0.09 });
    for (const yd of [1, 5, 15, 25]) {
      const s = puttSetup(hole, { x: 60, y: 100 + yd });
      expect(s.sloped).toBe(false);
      expect(Math.abs(s.playsLikeYd - yd)).toBeLessThan(0.1);
      expect(s.markPull).toBeCloseTo(puttMarkPull(yd, s.rangeYd), 9);
    }
  });

  it('is longer uphill and shorter downhill, and the cup mark follows it', () => {
    const flat = puttSetup(flatGreenHole(), from);
    const up = puttSetup(tiltedGreenHole({ x: 0, y: 2 }), from); // falls toward the ball
    const down = puttSetup(tiltedGreenHole({ x: 0, y: -2 }), from); // falls toward the cup
    expect(up.playsLikeYd).toBeGreaterThan(flat.toCupYd * 1.05);
    expect(down.playsLikeYd).toBeLessThan(flat.toCupYd * 0.95);
    expect(up.sloped && down.sloped).toBe(true);
    // The moved mark rolls the putt to the cup: it drops uphill and downhill.
    for (const tilt of [{ x: 0, y: 2 }, { x: 0, y: -2 }]) {
      const hole = tiltedGreenHole(tilt, { cupRadius: 0.09 });
      const s = puttSetup(hole, from);
      const r = takeShot(hole, from, AIM_UP, putter, { power: s.markPull, tempo: 1, shape: 0, puttRangeYd: s.rangeYd }, Surface.Green, NO_SPREAD);
      expect(r.ball.phase, `tilt ${tilt.y}`).toBe('holed');
    }
  });
});
