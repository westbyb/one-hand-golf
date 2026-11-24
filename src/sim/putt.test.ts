import { describe, expect, it } from 'vitest';
import { generateHole } from '../gen';
import { getClub } from './clubs';
import { targetDistance } from './launch';
import { puttDistanceYd, puttPowerFor } from './putt';
import { Surface } from '../core/types';
import { GRAVITY, GROUND, PUTT_MAX_YD, PUTT_QUARTER_YD, SLOPE_GAIN } from './tuning';

const FT = 3; // feet per yard

describe('putt power mapping', () => {
  it('a quarter pull is the tap-in range and a full pull is the longest putt', () => {
    expect(puttDistanceYd(0)).toBe(0);
    expect(puttDistanceYd(0.25)).toBeCloseTo(PUTT_QUARTER_YD, 6);
    expect(puttDistanceYd(0.25) * FT).toBeLessThanOrEqual(8);
    expect(puttDistanceYd(1)).toBeCloseTo(PUTT_MAX_YD, 6);
    expect(puttDistanceYd(1.5)).toBeCloseTo(PUTT_MAX_YD, 6); // clamps
  });

  it('short putts get fine control: one percent of pull is under a foot up to 10 ft', () => {
    for (let p = 0.01; puttDistanceYd(p) * FT <= 10; p += 0.01) {
      expect((puttDistanceYd(p + 0.01) - puttDistanceYd(p)) * FT).toBeLessThan(1);
    }
  });

  it('is smooth and strictly increasing', () => {
    let last = 0;
    for (let p = 0.02; p <= 1.0001; p += 0.02) {
      const d = puttDistanceYd(p);
      expect(d).toBeGreaterThan(last);
      last = d;
    }
  });

  it('puttPowerFor inverts puttDistanceYd', () => {
    for (const yd of [0.3, 1, 2, 5, 12, 30, PUTT_MAX_YD]) expect(puttDistanceYd(puttPowerFor(yd))).toBeCloseTo(yd, 6);
    expect(puttPowerFor(0)).toBe(0);
    expect(puttPowerFor(PUTT_MAX_YD * 2)).toBe(1);
  });

  it('the putter uses the curve through targetDistance', () => {
    const putter = getClub('putter');
    expect(putter.maxPowerYd).toBe(PUTT_MAX_YD);
    expect(targetDistance(putter, 0.5, 1, Surface.Green)).toBeCloseTo(puttDistanceYd(0.5), 6);
  });

  it('a full pull covers the longest uphill putt on generated greens', () => {
    const decel = GROUND[Surface.Green].rollDecel;
    let worst = 0;
    for (const seed of [1, 77, 4242]) {
      for (let i = 0; i < 24; i++) {
        const h = generateHole(seed, i);
        const tilt = { x: h.green.tilt.x / 100, y: h.green.tilt.y / 100 };
        for (const p of h.shapes.green) {
          const d = Math.hypot(h.cup.x - p.x, h.cup.y - p.y);
          if (d < 1e-6) continue;
          // Rolling from p to the cup against the tilt adds gravity to the friction.
          const up = Math.max(0, -(tilt.x * (h.cup.x - p.x) + tilt.y * (h.cup.y - p.y)) / d);
          worst = Math.max(worst, (d * (decel + GRAVITY * SLOPE_GAIN * up)) / decel);
        }
      }
    }
    expect(worst).toBeGreaterThan(PUTT_MAX_YD * 0.6); // the scale is not wasted on putts nobody faces
    expect(puttDistanceYd(1)).toBeGreaterThanOrEqual(worst);
  });
});
