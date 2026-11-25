import { describe, expect, it } from 'vitest';
import { createRng } from '../core/rng';
import type { Rng } from '../core/types';
import { generateHole } from '../gen';
import { getClub } from './clubs';
import { launchBall, targetDistance } from './launch';
import { pickPuttRangeYd, puttDistanceYd, puttMarkPull, puttNeedYd, puttPowerFor, puttRangeYd, puttSetup } from './putt';
import { takeShot } from './shot';
import { Surface } from '../core/types';
import { flatGreenHole, tiltedGreenHole } from './testing';
import {
  GRAVITY,
  GROUND,
  PUTT_MARK_MAX_PULL,
  PUTT_MARK_PAST_YD,
  PUTT_MAX_YD,
  PUTT_RANGE_LADDER_FT,
  PUTT_REACH_MAX_PULL,
  SLOPE_GAIN,
} from './tuning';

const FT = 3; // feet per yard
const RANGES = PUTT_RANGE_LADDER_FT.map((f) => f / FT); // yards
const rangeFt = (cupFt: number, needFt = cupFt): number => Math.round(pickPuttRangeYd(cupFt / FT, needFt / FT) * FT);
const putter = getClub('putter');

/** A rng that never deviates: every range() is the midpoint. */
const NO_NOISE: Rng = { float: () => 0.5, int: (min) => min, range: (a, b) => (a + b) / 2, pick: (xs) => xs[0], fork: () => NO_NOISE };

describe('putt range ladder', () => {
  it('the ladder is short, rising and tops out at the longest putt', () => {
    expect(PUTT_RANGE_LADDER_FT.length).toBeLessThanOrEqual(6);
    for (let i = 1; i < RANGES.length; i++) expect(RANGES[i]).toBeGreaterThan(RANGES[i - 1]);
    expect(RANGES[RANGES.length - 1]).toBe(PUTT_MAX_YD);
    expect(putter.maxPowerYd).toBe(PUTT_MAX_YD);
  });

  it('picks the smallest step that puts the cup in the middle of the pull', () => {
    expect(rangeFt(0)).toBe(10);
    expect(rangeFt(3)).toBe(10);
    expect(rangeFt(5)).toBe(10);
    expect(rangeFt(6)).toBe(20);
    expect(rangeFt(10)).toBe(20);
    expect(rangeFt(15)).toBe(40);
    expect(rangeFt(20)).toBe(40);
    expect(rangeFt(30)).toBe(80);
    expect(rangeFt(50)).toBe(80);
    expect(rangeFt(60)).toBe(165);
    expect(rangeFt(120)).toBe(165);
    expect(rangeFt(400)).toBe(165); // longer than any step: the top one
  });

  it('switches step exactly where the cup mark passes the top of the band', () => {
    for (let i = 0; i + 1 < RANGES.length; i++) {
      const edge = puttDistanceYd(PUTT_MARK_MAX_PULL, RANGES[i]) - PUTT_MARK_PAST_YD; // cup yards at the edge
      expect(pickPuttRangeYd(edge - 1e-6)).toBe(RANGES[i]);
      expect(pickPuttRangeYd(edge + 1e-6)).toBe(RANGES[i + 1]);
    }
  });

  it('on a flat green the cup mark sits between about 40 and 75 percent of the pull', () => {
    const topFt = (puttDistanceYd(PUTT_MARK_MAX_PULL, PUTT_MAX_YD) - PUTT_MARK_PAST_YD) * FT; // longer putts sit higher in the top step
    expect(topFt).toBeGreaterThan(100);
    for (let ft = 2; ft <= topFt; ft += 0.5) {
      const mark = puttMarkPull(ft / FT, pickPuttRangeYd(ft / FT));
      expect(mark, `${ft} ft`).toBeGreaterThan(0.4);
      expect(mark, `${ft} ft`).toBeLessThanOrEqual(PUTT_MARK_MAX_PULL + 1e-9);
    }
  });

  it('a steep uphill putt gets a longer range so a full pull still reaches', () => {
    expect(rangeFt(12, 12)).toBe(20);
    expect(rangeFt(12, 20)).toBe(40);
    for (const [cup, need] of [[12, 20], [25, 45], [40, 70], [5, 9]]) {
      const r = pickPuttRangeYd(cup / FT, need / FT);
      expect(puttDistanceYd(PUTT_REACH_MAX_PULL, r)).toBeGreaterThanOrEqual(need / FT + PUTT_MARK_PAST_YD - 1e-9);
    }
  });
});

describe('putt power inside a range', () => {
  it('distance rises with the pull inside every range, from nothing to the full range', () => {
    for (const r of RANGES) {
      expect(puttDistanceYd(0, r)).toBe(0);
      expect(puttDistanceYd(1, r)).toBeCloseTo(r, 9);
      expect(puttDistanceYd(1.5, r)).toBeCloseTo(r, 9); // clamps
      let last = 0;
      for (let p = 0.02; p <= 1.0001; p += 0.02) {
        const d = puttDistanceYd(p, r);
        expect(d).toBeGreaterThan(last);
        last = d;
      }
    }
  });

  it('is close to linear, a little finer at the short end', () => {
    for (const r of RANGES) {
      const half = puttDistanceYd(0.5, r) / r;
      expect(half).toBeGreaterThan(0.4);
      expect(half).toBeLessThan(0.5);
      const low = puttDistanceYd(0.11, r) - puttDistanceYd(0.1, r);
      const high = puttDistanceYd(0.91, r) - puttDistanceYd(0.9, r);
      expect(low).toBeLessThan(high);
      expect(low).toBeGreaterThan(high * 0.5);
    }
  });

  it('one percent of pull at the cup mark moves any putt up to 30 ft by under a foot', () => {
    for (let ft = 1; ft <= 30; ft += 0.5) {
      const r = pickPuttRangeYd(ft / FT);
      const m = puttMarkPull(ft / FT, r);
      expect((puttDistanceYd(m + 0.01, r) - puttDistanceYd(m, r)) * FT, `${ft} ft`).toBeLessThan(1);
    }
  });

  it('puttPowerFor inverts puttDistanceYd in every range', () => {
    for (const r of RANGES) {
      for (const f of [0.05, 0.3, 0.5, 0.75, 1]) expect(puttDistanceYd(puttPowerFor(r * f, r), r)).toBeCloseTo(r * f, 9);
      expect(puttPowerFor(0, r)).toBe(0);
      expect(puttPowerFor(r * 2, r)).toBe(1);
    }
  });

  it('the putter rolls its range through targetDistance (the longest range by default)', () => {
    expect(targetDistance(putter, 0.5, 1, Surface.Green, 0, RANGES[1])).toBeCloseTo(puttDistanceYd(0.5, RANGES[1]), 9);
    expect(targetDistance(putter, 0.5, 1, Surface.Green)).toBeCloseTo(puttDistanceYd(0.5, PUTT_MAX_YD), 9);
  });
});

describe('the cup mark', () => {
  it('sits at the pull that rolls the flat distance to the cup plus a touch past', () => {
    expect(PUTT_MARK_PAST_YD * FT).toBeCloseTo(1.5, 9);
    for (const ft of [2, 5, 8, 15, 25, 40, 70, 110]) {
      const r = pickPuttRangeYd(ft / FT);
      const m = puttMarkPull(ft / FT, r);
      expect(puttDistanceYd(m, r)).toBeCloseTo(ft / FT + PUTT_MARK_PAST_YD, 9);
    }
  });

  it('puttSetup bundles distance, range and mark for a ball and cup', () => {
    const hole = flatGreenHole(); // cup at (60, 100)
    const s = puttSetup(hole, { x: 60, y: 105 });
    expect(s.toCupYd).toBeCloseTo(5, 9);
    expect(s.rangeYd).toBe(pickPuttRangeYd(5));
    expect(s.markPull).toBeCloseTo(puttMarkPull(5, s.rangeYd), 9);
  });
});

describe('flick speed and putts', () => {
  it('tempo never changes a putt, full swings keep their tempo loss', () => {
    for (const r of RANGES) {
      for (const p of [0.2, 0.6, 1]) {
        expect(targetDistance(putter, p, 0.8, Surface.Green, 0, r)).toBe(targetDistance(putter, p, 1, Surface.Green, 0, r));
      }
    }
    const iron = getClub('7i');
    expect(targetDistance(iron, 1, 0.8, Surface.Fairway)).toBeLessThan(targetDistance(iron, 1, 1, Surface.Fairway) * 0.85);
  });

  it('a lazy putt flick launches exactly like a crisp one', () => {
    for (const seed of [1, 2, 3]) {
      const swing = { power: 0.6, shape: 0, puttRangeYd: RANGES[2] };
      const lazy = launchBall({ x: 10, y: 10 }, 0.3, putter, { ...swing, tempo: 0.8 }, Surface.Green, createRng(seed));
      const crisp = launchBall({ x: 10, y: 10 }, 0.3, putter, { ...swing, tempo: 1 }, Surface.Green, createRng(seed));
      expect(lazy.vel).toEqual(crisp.vel);
    }
  });
});

describe('putt range on real greens', () => {
  it('puttNeedYd is the flat distance on a flat or downhill line and more uphill', () => {
    const from = { x: 60, y: 115 }; // 15 yd below the cup at (60, 100)
    expect(puttNeedYd(flatGreenHole(), from)).toBeCloseTo(15, 6);
    expect(puttNeedYd(tiltedGreenHole({ x: 0, y: -2 }), from)).toBeCloseTo(15, 6); // falls toward the cup: downhill
    const up = puttNeedYd(tiltedGreenHole({ x: 0, y: 2 }), from); // falls toward the ball: uphill
    expect(up).toBeCloseTo(15 * (1 + (GRAVITY * SLOPE_GAIN * 0.02) / GROUND[Surface.Green].rollDecel), 4);
    expect(puttRangeYd(tiltedGreenHole({ x: 0, y: 2 }), from)).toBeGreaterThan(puttRangeYd(flatGreenHole(), from));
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
    expect(worst).toBeGreaterThan(PUTT_MAX_YD * 0.6); // the longest range is not wasted on putts nobody faces
    expect(puttDistanceYd(1, PUTT_MAX_YD)).toBeGreaterThanOrEqual(worst);
  });

  it('from anywhere on generated greens a full pull of the putt range rolls past the cup', () => {
    let checked = 0;
    for (const seed of [1, 77]) {
      for (let i = 0; i < 12; i++) {
        const h = generateHole(seed, i);
        const pts = h.shapes.green;
        for (let k = 0; k < pts.length; k += 3) {
          // A step inside the green edge, so the putt starts on the green.
          const p = { x: pts[k].x + (h.cup.x - pts[k].x) * 0.05, y: pts[k].y + (h.cup.y - pts[k].y) * 0.05 };
          const d = Math.hypot(h.cup.x - p.x, h.cup.y - p.y);
          if (d < 1) continue;
          const aim = Math.atan2(h.cup.y - p.y, h.cup.x - p.x);
          const r = takeShot(h, p, aim, putter, { power: 1, tempo: 1, shape: 0 }, Surface.Green, NO_NOISE);
          const along = ((r.ball.pos.x - p.x) * (h.cup.x - p.x) + (r.ball.pos.y - p.y) * (h.cup.y - p.y)) / d;
          const holed = r.events.some((e) => e.type === 'holed');
          expect(holed || along >= d, `seed ${seed} hole ${i} from (${p.x.toFixed(1)}, ${p.y.toFixed(1)})`).toBe(true);
          checked++;
        }
      }
    }
    expect(checked).toBeGreaterThan(50);
  });
});
