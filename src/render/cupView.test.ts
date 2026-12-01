import { describe, expect, it } from 'vitest';
import { CUP_RADIUS_YD } from '../gen/tuning';
import { CUP_RADIUS_MUL, REAL_CUP_RADIUS_YD } from '../sim/tuning';
import { cupDipYd, cupLens, cupLensDist, cupLensWeight, puttBallRadiusPx, puttCupRadiusPx, puttViewWeight } from './cupView';
import * as P from './palette';
import * as T from './tuning';

const cap = Math.max(CUP_RADIUS_YD, REAL_CUP_RADIUS_YD * CUP_RADIUS_MUL);

describe('putting view sizes', () => {
  it('keeps the ball one proportion of the cup at every zoom, small enough to drop in', () => {
    for (let zoom = 4; zoom <= 500; zoom *= 1.2) {
      const cup = puttCupRadiusPx(zoom, cap);
      expect(puttBallRadiusPx(zoom, cap) / cup, `zoom ${zoom}`).toBeCloseTo(P.PUTT_BALL_CUP_FRAC, 9);
      expect(cup).toBeGreaterThanOrEqual(P.CUP_PUTT_MIN_PX);
      expect(cup).toBeGreaterThanOrEqual(cap * zoom); // never drawn smaller than what catches the ball
    }
    expect(P.PUTT_BALL_CUP_FRAC).toBeLessThanOrEqual(T.CUP_BALL_MAX_FRAC);
    expect(P.PUTT_BALL_CUP_FRAC).toBeGreaterThan(0.3); // near a real ball against a real cup (0.4)
    expect(P.PUTT_BALL_CUP_FRAC * P.CUP_PUTT_MIN_PX).toBeGreaterThanOrEqual(P.BALL_MARK_FULL_PX); // its markings still show
  });

  it('is the true capture size close up', () => {
    expect(puttCupRadiusPx(200, cap)).toBeCloseTo(cap * 200, 9);
  });

  it('swells a ball that has hopped off the green', () => {
    expect(puttBallRadiusPx(80, cap, 0.06)).toBeGreaterThan(puttBallRadiusPx(80, cap) * 1.1);
    expect(puttBallRadiusPx(80, cap, -1)).toBe(puttBallRadiusPx(80, cap));
  });

  it('follows the eased cup enlargement from approach (0) to putting (1)', () => {
    expect(puttViewWeight(P.CUP_APPROACH_MUL)).toBe(0);
    expect(puttViewWeight(1)).toBe(1);
    expect(puttViewWeight((P.CUP_APPROACH_MUL + 1) / 2)).toBeCloseTo(0.5, 9);
  });
});

describe('cup lens', () => {
  it('does nothing where the cup is drawn at true size', () => {
    for (const d of [0, 0.05, cap, 0.2, 3]) expect(cupLensDist(d, cap, 1)).toBe(d);
  });

  it('draws a point over the hole exactly when it is over the capture circle', () => {
    for (const mag of [1.2, 2, 5, 20, 60]) {
      for (let d = 0; d < 4; d += 0.004) {
        const drawn = cupLensDist(d, cap, mag);
        expect(drawn <= cap * mag + 1e-12, `mag ${mag} d ${d}`).toBe(d <= cap + 1e-12);
      }
    }
  });

  it('never folds: further away is always drawn further away, and far enough is untouched', () => {
    for (const mag of [1.2, 2, 5, 20, 60]) {
      let last = -1;
      for (let d = 0; d < 40; d += 0.003) {
        const drawn = cupLensDist(d, cap, mag);
        expect(drawn, `mag ${mag} d ${d}`).toBeGreaterThan(last);
        expect(drawn).toBeGreaterThanOrEqual(d);
        last = drawn;
      }
      const edge = cap + (mag - 1) * cap * T.CUP_LENS_REACH;
      expect(cupLensDist(edge + 0.01, cap, mag)).toBe(edge + 0.01);
    }
  });

  it('pushes straight out from the cup and leaves a ball in the air alone', () => {
    const out = { x: 0, y: 0 };
    cupLens(out, 10 + 0.3, 20, 10, 20, cap, 4);
    expect(out.y).toBeCloseTo(20, 12);
    expect(out.x - 10).toBeCloseTo(cupLensDist(0.3, cap, 4), 12);
    cupLens(out, 10, 20 - 0.05, 10, 20, cap, 4);
    expect(out.x).toBeCloseTo(10, 12);
    expect(20 - out.y).toBeCloseTo(0.2, 12);
    cupLens(out, 10.3, 20, 10, 20, cap, 4, T.CUP_LENS_Z_GONE_YD);
    expect(out.x).toBeCloseTo(10.3, 12);
    cupLens(out, 10, 20, 10, 20, cap, 4);
    expect(out).toEqual({ x: 10, y: 20 });
    expect(cupLensWeight(0)).toBe(1);
    expect(cupLensWeight(T.CUP_LENS_Z_FROM_YD)).toBe(1);
  });
});

describe('a fast ball crossing the cup', () => {
  const rb = P.PUTT_BALL_CUP_FRAC * cap;
  it('sinks further the further across it is, and only while over the hole', () => {
    const v = 2.5;
    expect(cupDipYd(-cap * 1.01, 0, v, 0, cap, rb)).toBe(0);
    expect(cupDipYd(cap * 1.01, 0, v, 0, cap, rb)).toBe(0);
    expect(cupDipYd(0, cap * 1.01, v, 0, cap, rb)).toBe(0);
    let last = 0;
    for (let x = -cap * 0.98; x < cap; x += cap * 0.1) {
      const dip = cupDipYd(x, 0, v, 0, cap, rb);
      expect(dip).toBeGreaterThan(last);
      last = dip;
    }
    expect(last).toBeLessThan(rb);
  });

  it('sinks less the faster it goes, less across the edge, and never past the cap', () => {
    const at = (v: number, side = 0): number => cupDipYd(Math.sqrt(cap * cap - side * side) * 0.9, side, v, 0, cap, rb);
    expect(at(2)).toBeGreaterThan(at(4));
    expect(at(2, cap * 0.8)).toBeLessThan(at(2));
    expect(at(0.3)).toBeCloseTo(rb * T.CUP_DIP_MAX_FRAC, 12);
    expect(cupDipYd(0, 0, 0, 0, cap, rb)).toBe(0);
    expect(cupDipYd(0, 0.5 * cap, 0, -2, cap, rb)).toBeCloseTo(cupDipYd(-0.5 * cap, 0, 2, 0, cap, rb), 12); // any heading
  });
});
