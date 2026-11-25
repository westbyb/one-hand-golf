import { describe, expect, it } from 'vitest';
import { makeCupDrop, rollMarks, spinMarks, startCupDrop, stepCupDrop, turnMarks, type CupDrop } from './roll';
import { makeMarks, MARK_COUNT } from './ball';
import * as T from './tuning';
import { CUP_CAPTURE_SPEED, CUP_EDGE_SPEED_FRAC } from '../sim/tuning';

const RC = 0.09; // cup radius, yards
const RB = 0.0233; // ball radius, yards
const FRAME = 1 / 60;

interface Trip {
  d: CupDrop;
  seconds: number; // until the ball lay still
  below: number; // seconds until its centre was under the lip (-1: never)
  maxOut: number; // furthest from the cup centre after crossing the rim, yards
  lipVy: number; // sideways speed when it went under the lip
}

/** Run a drop to rest for a ball rolling along +x on the line y = off * RC, starting just short of the rim. */
function drop(off: number, speed: number, back = 0.01): Trip {
  const d = makeCupDrop();
  const y = off * RC;
  startCupDrop(d, -Math.sqrt(Math.max(0, RC * RC - y * y)) - back, y, speed, 0, RC, RB);
  const trip: Trip = { d, seconds: 0, below: -1, maxOut: 0, lipVy: 0 };
  while (!d.rest && trip.seconds < 5) {
    stepCupDrop(d, FRAME);
    trip.seconds += FRAME;
    if (d.entered) trip.maxOut = Math.max(trip.maxOut, Math.hypot(d.x, d.y));
    if (trip.below < 0 && d.h < 0) {
      trip.below = trip.seconds;
      trip.lipVy = d.vy;
    }
  }
  return trip;
}

/** Run a started drop until the ball lies still; returns the seconds it took. */
function finish(d: CupDrop): number {
  let s = 0;
  while (!d.rest && s < 5) {
    stepCupDrop(d, FRAME);
    s += FRAME;
  }
  return s;
}

/** Fastest ball the sim still drops on a line this far off the middle (fraction of the cup radius). */
function simCaptureSpeed(off: number): number {
  return CUP_CAPTURE_SPEED * (1 - (1 - CUP_EDGE_SPEED_FRAC) * off * off);
}

describe('ball markings', () => {
  it('stay unit length and come back round after one full roll', () => {
    const m = makeMarks();
    const start = Float64Array.from(m);
    const r = 0.05;
    const turn = 2 * Math.PI * r;
    for (let i = 0; i < 200; i++) rollMarks(m, MARK_COUNT, turn / 200, 0, r);
    for (let i = 0; i < MARK_COUNT; i++) {
      expect(Math.hypot(m[i * 3], m[i * 3 + 1], m[i * 3 + 2])).toBeCloseTo(1, 9);
      for (let k = 0; k < 3; k++) expect(m[i * 3 + k]).toBeCloseTo(start[i * 3 + k], 6);
    }
  });

  it('roll forward: the top of the ball moves the way the ball goes', () => {
    const top = Float64Array.of(0, 0, 1);
    rollMarks(top, 1, 0.01, 0, 0.05);
    expect(top[0]).toBeGreaterThan(0);
    expect(top[1]).toBeCloseTo(0, 12);
    const top2 = Float64Array.of(0, 0, 1);
    rollMarks(top2, 1, 0, -0.01, 0.05);
    expect(top2[1]).toBeLessThan(0);
  });

  it('a mark on the axle stays put, and gearing slows the turn', () => {
    const side = Float64Array.of(0, 1, 0);
    rollMarks(side, 1, 0.3, 0, 0.05);
    expect(side[1]).toBeCloseTo(1, 9);
    const a = Float64Array.of(0, 0, 1);
    const b = Float64Array.of(0, 0, 1);
    rollMarks(a, 1, 0.01, 0, 0.05, 0.5);
    rollMarks(b, 1, 0.005, 0, 0.05);
    expect(a[0]).toBeCloseTo(b[0], 12);
  });

  it('spin and turn agree', () => {
    const a = Float64Array.of(1, 0, 0);
    const b = Float64Array.of(1, 0, 0);
    spinMarks(a, 1, 0, 0, 2, 0.25);
    turnMarks(b, 1, 0, 0, 1, 0.5);
    expect(a[0]).toBeCloseTo(b[0], 12);
    expect(a[1]).toBeCloseTo(b[1], 12);
  });
});

describe('drop into the cup', () => {
  it('always ends lying on the bottom inside the cup, for any line and pace the sim holes', () => {
    for (const off of [-1, -0.95, -0.6, 0, 0.3, 0.6, 0.8, 0.95, 1]) {
      for (const pace of [0.05, 0.3, 0.6, 1]) {
        const t = drop(off, simCaptureSpeed(off) * pace);
        expect(t.d.rest).toBe(true);
        expect(t.d.h).toBeCloseTo(RB - T.CUP_DEPTH_YD, 9);
        expect(Math.hypot(t.d.x, t.d.y)).toBeLessThanOrEqual(RC - RB + 1e-9);
        expect(t.maxOut).toBeLessThanOrEqual(RC + 1e-9); // once over the rim it never comes back out
        expect(t.below).toBeGreaterThan(0);
        expect(t.below).toBeLessThan(0.45); // under the lip promptly, no long ride round the rim
        expect(t.seconds).toBeLessThan(T.CUP_DROP_MAX_S); // settled by itself, not by the safety net
      }
    }
  });

  it('falls in from the side it met the rim on', () => {
    const left = drop(-0.8, 0.4);
    const right = drop(0.8, 0.4);
    const middle = drop(0, 0.4);
    expect(left.lipVy).toBeGreaterThan(0.05); // caught the -y edge: tips toward +y, the middle
    expect(right.lipVy).toBeLessThan(-0.05);
    expect(right.lipVy).toBeCloseTo(-left.lipVy, 6); // mirror lines, mirror drops
    expect(Math.abs(middle.lipVy)).toBeLessThan(1e-9); // dead centre goes straight in
  });

  it('turns over the lip the way it is falling', () => {
    const d = makeCupDrop();
    // Barely over the -y edge, rolling slowly along it: it should tip toward +y (the middle).
    startCupDrop(d, 0, -RC * 0.95, 0.1, 0, RC, RB);
    let spun = 0;
    while (d.h >= 0 && !d.rest) {
      stepCupDrop(d, FRAME);
      spun = Math.min(spun, d.wx); // rolling toward +y is a negative turn about x
    }
    expect(spun).toBeLessThan(-1);
  });

  it('a firm putt through the middle is further across the cup when it goes under than a dying one', () => {
    /** Where across the cup (-1 front edge .. 1 back edge) the ball's centre goes under the lip. */
    const under = (speed: number): number => {
      const d = makeCupDrop();
      startCupDrop(d, -RC - 0.01, 0, speed, 0, RC, RB);
      while (d.h >= 0 && !d.rest) stepCupDrop(d, FRAME);
      return d.x / RC;
    };
    expect(under(1.05)).toBeGreaterThan(under(0.05) + 0.3);
    expect(under(0.05)).toBeLessThan(-0.5); // the dying putt tips in at the front edge
  });

  it('a tap-in rolls to the cup from where it lay and drops', () => {
    const d = makeCupDrop();
    startCupDrop(d, 0.3, -0.4, 0, 0, RC, RB);
    expect(d.rest).toBe(false);
    stepCupDrop(d, T.CUP_TAP_IN_S * 0.5);
    expect(d.h).toBeCloseTo(RB, 9); // still rolling on the green
    expect(Math.hypot(d.x, d.y)).toBeLessThan(0.5);
    expect(Math.hypot(d.wx, d.wy)).toBeGreaterThan(1); // and turning as it goes
    expect(finish(d)).toBeLessThan(T.CUP_DROP_MAX_S);
    expect(Math.hypot(d.x, d.y)).toBeLessThanOrEqual(RC - RB + 1e-9);
  });

  it('a ball whose line would slide by is steered in, and one moving away still drops', () => {
    for (const [vx, vy] of [[0.5, 0], [-0.5, 0], [0, 0.4]]) {
      const d = makeCupDrop();
      startCupDrop(d, 0, RC * 1.05, vx, vy, RC, RB);
      expect(finish(d)).toBeLessThan(T.CUP_DROP_MAX_S);
      expect(d.h).toBeCloseTo(RB - T.CUP_DEPTH_YD, 9);
    }
  });

  it('a ball picked up from far away is simply in the cup', () => {
    const d = makeCupDrop();
    startCupDrop(d, 40, 10, 0, 0, RC, RB);
    expect(d.rest).toBe(true);
    expect(d.x).toBe(0);
    expect(d.h).toBeCloseTo(RB - T.CUP_DEPTH_YD, 9);
  });

  it('gives the same drop whatever the frame rate', () => {
    const a = makeCupDrop();
    const b = makeCupDrop();
    startCupDrop(a, -RC, RC * 0.5, 0.7, 0, RC, RB);
    startCupDrop(b, -RC, RC * 0.5, 0.7, 0, RC, RB);
    for (let i = 0; i < 12; i++) stepCupDrop(a, 1 / 60);
    for (let i = 0; i < 6; i++) stepCupDrop(b, 1 / 30);
    expect(a.x).toBeCloseTo(b.x, 6);
    expect(a.h).toBeCloseTo(b.h, 6);
  });
});
