import { describe, expect, it } from 'vitest';
import { readStroke, shotFromStroke, type StrokePoint } from './stroke';
import { precisionTuning } from './swing';
import { SWING_TUNING } from './tuning';

const DEG = Math.PI / 180;
const T = { ...SWING_TUNING, handBiasDeg: { right: 0, left: 0 }, curveBiasDeg: { right: 0, left: 0 } };

/** n points from (0, 0) going up `up` px, x = lateral(u) with u 0..1. */
function path(lateral: (u: number) => number, up = 120, n = 20): StrokePoint[] {
  return Array.from({ length: n }, (_, i) => ({ x: lateral(i / (n - 1)), y: -up * (i / (n - 1)) }));
}

describe('readStroke', () => {
  it('reads a straight line as its angle with no bend', () => {
    const r = readStroke(path((u) => 120 * u * Math.tan(20 * DEG)), T);
    expect(r.chordRad).toBeCloseTo(20 * DEG, 9);
    expect(r.curveRad).toBeCloseTo(0, 9);
  });

  it('reads a parabola as the turn from its start to its end direction', () => {
    // x = 60 u^2 over 120 px up: slope 0 at the start, 1 at the end, a 45 degree turn.
    const r = readStroke(path((u) => 60 * u * u), T);
    expect(r.curveRad).toBeCloseTo(45 * DEG, 6);
    expect(r.chordRad).toBeCloseTo(Math.atan(0.5), 9);
  });

  it('too few samples or too little travel reads as a straight chord', () => {
    expect(readStroke(path((u) => 60 * u * u, 120, 3), T).curveRad).toBe(0);
    expect(readStroke(path((u) => 10 * u * u, 20), T).curveRad).toBe(0);
    expect(readStroke(path((u) => u, 2), T)).toEqual({ chordRad: 0, curveRad: 0 });
  });
});

describe('shotFromStroke', () => {
  it('splits a bend into curve and a start line that brings the ball back to the chord', () => {
    const full = shotFromStroke({ chordRad: 0, curveRad: T.curveFullDeg * DEG }, 'right', T);
    expect(full.shape).toBeCloseTo(1, 9);
    // Start is the chord less half the bend: -30 degrees, inside 5..35 that is (30 - 5) / 30 of the max.
    expect(full.push).toBeCloseTo(-(25 / 30) * T.startPushMaxDeg * DEG, 9);
  });

  it('a pure arc (chord at half its bend) flies on the aim line and curves', () => {
    const k = 40;
    const s = shotFromStroke({ chordRad: (k / 2) * DEG, curveRad: k * DEG }, 'right', T);
    expect(s.shape).toBeGreaterThan(0);
    expect(Math.abs(s.push)).toBeLessThan(0.5 * T.startPushMaxDeg * DEG);
  });

  it('caps both outputs', () => {
    const s = shotFromStroke({ chordRad: 80 * DEG, curveRad: 0 }, 'left', T);
    expect(s.shape).toBe(0);
    expect(s.push).toBeCloseTo(T.startPushMaxDeg * DEG, 9);
    expect(shotFromStroke({ chordRad: 0, curveRad: -150 * DEG }, 'left', T).shape).toBe(-1);
  });
});

describe('pro tier precision', () => {
  const PRO = { ...T, ...precisionTuning(true) };
  it('a slightly crooked stroke flies straight normally but is punished on pro', () => {
    const read = { chordRad: 5 * DEG, curveRad: 10 * DEG };
    expect(shotFromStroke(read, 'right', T)).toEqual({ shape: 0, push: 0 });
    const pro = shotFromStroke(read, 'right', PRO);
    expect(pro.shape).toBeGreaterThan(0);
    expect(pro.push).toBeGreaterThan(0);
  });

  it('full misses go further offline on pro, and switching back restores the normal tuning', () => {
    const read = { chordRad: 50 * DEG, curveRad: 0 };
    expect(shotFromStroke(read, 'right', PRO).push).toBeGreaterThan(shotFromStroke(read, 'right', T).push);
    expect({ ...PRO, ...precisionTuning(false) }).toEqual(T);
  });

  it('a dead straight stroke still flies dead straight on pro', () => {
    expect(shotFromStroke({ chordRad: 0, curveRad: 0 }, 'right', PRO)).toEqual({ shape: 0, push: 0 });
  });
});
