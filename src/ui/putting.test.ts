import { describe, expect, it } from 'vitest';
import { getClub } from '../sim/clubs';
import { puttDistanceYd, puttSetup, type PuttSetup } from '../sim/putt';
import { Surface } from '../core/types';
import { AIM_UP, flatGreenHole, tiltedGreenHole } from '../sim/testing';
import { PUTT_MARK_PAST_YD, PUTT_RANGE_LADDER_FT } from '../sim/tuning';
import { swingReadout } from './format';
import { padPutt, playsLikeText, puttAimYd, puttFeet, PuttLine } from './putting';
import { PUTT_AIM_MIN_YD, PUTT_RING_LABELS } from './tuning';

const hole = flatGreenHole(); // cup at (60, 100)
const at = (toCupYd: number): PuttSetup => puttSetup(hole, { x: 60, y: 100 + toCupYd });

describe('putting view', () => {
  it('the aim line lengthens live with the pull, up to the range', () => {
    const s = at(4); // 12 ft: the 20 ft range
    let last = -1;
    for (let p = 0; p <= 1.0001; p += 0.1) {
      const yd = puttAimYd(s, p);
      expect(yd).toBeGreaterThan(last);
      expect(yd).toBeCloseTo(puttDistanceYd(p, s.rangeYd), 9); // the feet shown are the feet rolled
      last = yd;
    }
    expect(puttAimYd(s, 1)).toBeCloseTo(s.rangeYd, 9);
    expect(puttAimYd(s, s.markPull)).toBeCloseTo(4 + PUTT_MARK_PAST_YD, 9);
  });

  it('before a pull the aim line reaches the cup', () => {
    expect(puttAimYd(at(8), null)).toBe(8);
    expect(puttAimYd(at(0.2), null)).toBe(PUTT_AIM_MIN_YD);
    const far = puttSetup(flatGreenHole({ height: 900, width: 120 }), { x: 60, y: 700 });
    expect(puttAimYd(far, null)).toBe(far.rangeYd);
  });

  it('the ring is labelled in feet of the current range', () => {
    expect(PUTT_RING_LABELS[PUTT_RING_LABELS.length - 1]).toBe(1);
    for (const ft of PUTT_RANGE_LADDER_FT) expect(puttFeet(ft / 3, 1)).toBe(ft);
    const s = at(4);
    expect(puttFeet(s.rangeYd, 1)).toBe(20);
    expect(puttFeet(s.rangeYd, 0.5)).toBe(Math.round(puttDistanceYd(0.5, s.rangeYd) * 3));
    expect(puttFeet(at(15).rangeYd, 1)).toBe(80); // 45 ft
    expect(swingReadout({ power: 0.5, tempo: 1, shape: 0, push: 0 }, true, 31)).toBe('31 ft · Straight');
    expect(swingReadout({ power: 0.5, tempo: 1, shape: 0 }, false, 31)).toBe('50% · Straight');
  });

  it('the readout says what a sloped putt plays like: longer uphill, shorter downhill', () => {
    const from = { x: 60, y: 106 }; // 18 ft
    expect(playsLikeText(puttSetup(hole, from))).toBe('18 ft');
    const up = puttSetup(tiltedGreenHole({ x: 0, y: 2 }), from); // falls toward the ball
    const down = puttSetup(tiltedGreenHole({ x: 0, y: -2 }), from);
    const plays = (s: PuttSetup): number => Number(/plays (\d+)/.exec(playsLikeText(s))?.[1]);
    expect(playsLikeText(up)).toMatch(/^18 ft, plays \d+$/);
    expect(plays(up)).toBeGreaterThan(18);
    expect(plays(down)).toBeLessThan(18);
  });

  it('the aim line is the predicted roll: cup mark pace before the pull, the pull so far during it', () => {
    const putter = getClub('putter');
    const from = { x: 60, y: 106 };
    const s = puttSetup(hole, from);
    const line = new PuttLine();
    const end = (pull: number | null) => {
      const p = line.path(hole, from, Surface.Green, putter, s, AIM_UP, pull);
      return Math.hypot(p.end.x - from.x, p.end.y - from.y);
    };
    expect(end(null)).toBeCloseTo(6, 1); // the cup mark drops it (on a flat green it stops at the cup)
    expect(end(0.3)).toBeCloseTo(puttDistanceYd(0.3, s.rangeYd), 1);
    const p = line.path(hole, from, Surface.Green, putter, s, AIM_UP, 0.3);
    const n = p.computes;
    line.path(hole, from, Surface.Green, putter, s, AIM_UP, 0.3);
    expect(p.computes).toBe(n); // nothing changed: not re-simulated
  });

  it('only the putter sets the pad up for a putt', () => {
    expect(padPutt(getClub('putter'), hole, { x: 60, y: 104 })).toEqual(at(4));
    expect(padPutt(getClub('driver'), hole, { x: 60, y: 104 })).toBeNull();
  });
});
