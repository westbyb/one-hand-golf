import { describe, expect, it } from 'vitest';
import {
  approach, ballRadiusPxFor, captureRadiusYd, cupDrawRadiusPx, cupLocatorWeight, pinTendTarget,
  cupApproachMul, cupSquash, pinLengthPx, pinWidthPx,
  bayer8, buildSceneData, slopeMarkKeep,
} from './scene';
import { flatGreenHole, tiltedGreenHole } from '../sim/testing';
import * as P from './palette';
import { CUP_RADIUS_MUL, REAL_CUP_RADIUS_YD } from '../sim/tuning';
import { CUP_RADIUS_YD } from '../gen/tuning';

const cap = captureRadiusYd(CUP_RADIUS_YD);

describe('cup size', () => {
  it('matches the sim capture radius', () => {
    expect(cap).toBe(Math.max(CUP_RADIUS_YD, REAL_CUP_RADIUS_YD * CUP_RADIUS_MUL));
  });

  it('is held at the minimum far away and true size close up', () => {
    expect(cupDrawRadiusPx(10, cap)).toBe(P.CUP_MIN_PX);
    expect(cupDrawRadiusPx(150, cap)).toBeCloseTo(cap * 150);
    expect(cap * 150).toBeGreaterThan(P.CUP_MIN_PX);
  });

  it('never shrinks as zoom grows', () => {
    let last = 0;
    for (let z = 1; z <= 200; z += 1) {
      const r = cupDrawRadiusPx(z, cap);
      expect(r).toBeGreaterThanOrEqual(last);
      last = r;
    }
  });
});

describe('pin and cup scale', () => {
  it('stands the pole at true height in the player view as you close in', () => {
    const viewH = 800;
    expect(pinLengthPx(60, true, viewH)).toBeCloseTo(P.POLE_YD * 60);
    expect(pinLengthPx(60, true, viewH)).toBeGreaterThan(P.POLE_MAX_PX);
    expect(pinLengthPx(1000, true, viewH)).toBe(viewH * P.POLE_MAX_VIEW_FRAC);
    expect(pinLengthPx(1, true, viewH)).toBe(P.POLE_MIN_PX);
  });

  it('keeps the top view pole as a capped marker', () => {
    expect(pinLengthPx(60, false, 800)).toBe(P.POLE_MAX_PX);
  });

  it('thickens a tall pole but never thins below the base width', () => {
    expect(pinWidthPx(P.POLE_MIN_PX)).toBe(P.POLE_PX);
    expect(pinWidthPx(300)).toBeGreaterThan(P.POLE_PX);
  });

  it('enlarges the cup on approach and keeps true size when putting', () => {
    expect(cupApproachMul(true)).toBe(1);
    expect(cupApproachMul(false)).toBeGreaterThan(1);
    expect(cupSquash(0.05)).toBe(P.CUP_SQUASH_MIN);
    expect(cupSquash(0.6)).toBe(0.6);
  });
});

describe('cup locator', () => {
  it('is full while the cup is held well above true size and gone once true size reaches the minimum', () => {
    expect(cupLocatorWeight(10, cap)).toBe(1);
    expect(cupLocatorWeight(P.CUP_MIN_PX / cap, cap)).toBe(0);
    expect(cupLocatorWeight(150, cap)).toBe(0);
    const mid = cupLocatorWeight((P.CUP_MIN_PX / cap) * 0.85, cap);
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(1);
  });
});

describe('pin tending', () => {
  it('always shows the pin outside the putting view', () => {
    expect(pinTendTarget(0, false)).toBe(1);
  });

  it('hides the pin near the cup and shows it further out when putting', () => {
    expect(pinTendTarget(0, true)).toBe(0);
    expect(pinTendTarget(P.PIN_TEND_NEAR_YD, true)).toBe(0);
    expect(pinTendTarget(P.PIN_TEND_FAR_YD, true)).toBe(1);
    expect(pinTendTarget(20, true)).toBe(1);
    const mid = pinTendTarget((P.PIN_TEND_NEAR_YD + P.PIN_TEND_FAR_YD) / 2, true);
    expect(mid).toBeCloseTo(0.5);
  });

  it('fades over time instead of popping', () => {
    expect(approach(1, 0, 0.1, P.PIN_FADE_PER_S)).toBeCloseTo(1 - 0.1 * P.PIN_FADE_PER_S);
    expect(approach(0.1, 0, 1, P.PIN_FADE_PER_S)).toBe(0);
    expect(approach(0.9, 1, 1, P.PIN_FADE_PER_S)).toBe(1);
  });
});

describe('ball size', () => {
  it('stays inside its screen limits on the ground', () => {
    for (let z = 0.5; z <= 200; z *= 1.1) {
      const r = ballRadiusPxFor(z, 0);
      expect(r).toBeGreaterThanOrEqual(P.BALL_MIN_PX);
      expect(r).toBeLessThanOrEqual(P.BALL_MAX_PX);
    }
  });

  it('is drawn in true proportion to the cup at close zoom', () => {
    const zoom = 150;
    const ratio = ballRadiusPxFor(zoom, 0) / cupDrawRadiusPx(zoom, cap);
    expect(ratio).toBeCloseTo(P.BALL_TRUE_RADIUS_YD / cap, 3);
  });

  it('keeps the exaggerated size from afar', () => {
    expect(ballRadiusPxFor(20, 0)).toBe(P.BALL_MAX_PX);
  });

  it('grows with height', () => {
    expect(ballRadiusPxFor(20, 10)).toBeGreaterThan(ballRadiusPxFor(20, 0));
  });
});

describe('slope marks', () => {
  it('thin in an even order: the 64 ranks of an 8x8 block are all different', () => {
    const seen = new Set<number>();
    for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) seen.add(bayer8(i, j));
    expect(seen.size).toBe(64);
    expect(Math.max(...seen)).toBe(63);
  });

  it('land about SLOPE_MARK_SPACING_PX apart on screen at putting zooms', () => {
    for (const zoom of [10, 25, 50]) {
      const spacingPx = (P.SLOPE_MARK_GRID_YD * zoom) / Math.sqrt(slopeMarkKeep(zoom));
      expect(spacingPx).toBeCloseTo(P.SLOPE_MARK_SPACING_PX, 6);
    }
    expect(slopeMarkKeep(500)).toBe(1);
  });

  it('a flat green has none; a 2% green is marked near full strength', () => {
    expect(buildSceneData(flatGreenHole()).markCount).toBe(0);
    const d = buildSceneData(tiltedGreenHole({ x: 2, y: 0 }));
    expect(d.markCount).toBeGreaterThan(100);
    const s = d.marks[6];
    expect(Math.round(s * (P.SLOPE_MARK_LEVELS - 1))).toBe(P.SLOPE_MARK_LEVELS - 1); // top alpha level
    expect(d.marks[2]).toBeCloseTo(1, 6); // drifts downhill (+x)
  });
});
