import { describe, expect, it } from 'vitest';
import {
  approach, ballRadiusPxFor, captureRadiusYd, cupDrawRadiusPx, cupLocatorWeight, pinTendTarget,
} from './scene';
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
