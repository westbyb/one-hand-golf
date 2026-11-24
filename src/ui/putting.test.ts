import { describe, expect, it } from 'vitest';
import { getClub } from '../sim/clubs';
import { PUTT_MAX_YD, PUTT_QUARTER_YD } from '../sim/tuning';
import { swingReadout } from './format';
import { puttAimYd, puttFeet } from './putting';
import { PUTT_AIM_MIN_YD } from './tuning';

const putter = getClub('putter');

describe('putting view', () => {
  it('the aim line lengthens live with the pull', () => {
    let last = -1;
    for (let p = 0; p <= 1.0001; p += 0.1) {
      const yd = puttAimYd(putter, p, 8);
      expect(yd).toBeGreaterThan(last);
      last = yd;
    }
    expect(puttAimYd(putter, 1, 8)).toBeCloseTo(PUTT_MAX_YD, 6);
    expect(puttAimYd(putter, 0.25, 8)).toBeCloseTo(PUTT_QUARTER_YD, 6);
  });

  it('before a pull the aim line reaches the cup', () => {
    expect(puttAimYd(putter, null, 8)).toBe(8);
    expect(puttAimYd(putter, null, 0.2)).toBe(PUTT_AIM_MIN_YD);
    expect(puttAimYd(putter, null, 500)).toBe(PUTT_MAX_YD);
  });

  it('the ring is labelled in feet', () => {
    expect(puttFeet(putter, 0.25)).toBe(Math.round(PUTT_QUARTER_YD * 3));
    expect(puttFeet(putter, 1)).toBe(Math.round(PUTT_MAX_YD * 3));
    expect(swingReadout({ power: 0.5, tempo: 1, shape: 0, push: 0 }, true, 31)).toBe('31 ft · Straight');
    expect(swingReadout({ power: 0.5, tempo: 1, shape: 0 }, false, 31)).toBe('50% · Straight');
  });
});
