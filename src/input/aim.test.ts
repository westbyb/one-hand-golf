import { describe, expect, it } from 'vitest';
import { AimControl, dragToRadians, wrapAngle } from './aim';

const DEG = Math.PI / 180;

describe('AimControl', () => {
  it('drag right turns the aim right, with fine control near the start', () => {
    const a = new AimControl(0, 300);
    a.pointerDown(150, 1);
    a.pointerMove(170, 1);
    expect(a.aimRad).toBeCloseTo((0.1 * 20 + 0.001 * 400) * DEG, 9);
    a.pointerMove(250, 1);
    expect(a.aimRad).toBeCloseTo(20 * DEG, 9); // 0.1 * 100 + 0.001 * 100^2
    expect(a.pointerUp(250, 1)).toBeCloseTo(20 * DEG, 9);
  });

  it('drag left turns the aim left and sensitivity grows with distance', () => {
    const a = new AimControl(1, 300);
    a.pointerDown(200, 1);
    a.pointerUp(150, 1);
    expect(a.aimRad).toBeCloseTo(1 - 7.5 * DEG, 9);
    expect(Math.abs(dragToRadians(200)) / 200).toBeGreaterThan(Math.abs(dragToRadians(20)) / 20);
  });

  it('a tap on either end nudges one degree; a tap in the middle does nothing', () => {
    const a = new AimControl(0, 300);
    a.pointerDown(10, 1);
    a.pointerUp(12, 1);
    expect(a.aimRad).toBeCloseTo(-1 * DEG, 9);
    a.pointerDown(295, 1);
    a.pointerUp(295, 1);
    a.pointerDown(290, 1);
    a.pointerUp(293, 1);
    expect(a.aimRad).toBeCloseTo(1 * DEG, 9);
    a.pointerDown(150, 1);
    a.pointerUp(154, 1);
    expect(a.aimRad).toBeCloseTo(1 * DEG, 9);
  });

  it('small wobble below the tap slop does not move the aim during a press', () => {
    const a = new AimControl(0.5, 300);
    a.pointerDown(150, 1);
    a.pointerMove(155, 1);
    expect(a.aimRad).toBe(0.5);
  });

  it('ignores a second finger and restores aim on cancel', () => {
    const a = new AimControl(0, 300);
    a.pointerDown(150, 1);
    a.pointerDown(20, 2);
    a.pointerMove(0, 2);
    a.pointerUp(0, 2);
    expect(a.aimRad).toBe(0);
    a.pointerMove(250, 1);
    expect(a.aimRad).toBeGreaterThan(0);
    a.cancel(1);
    expect(a.aimRad).toBe(0);
    expect(a.active).toBe(false);
  });

  it('wraps aim to [-pi, pi)', () => {
    expect(wrapAngle(Math.PI + 0.1)).toBeCloseTo(-Math.PI + 0.1, 9);
    expect(wrapAngle(-Math.PI - 0.1)).toBeCloseTo(Math.PI - 0.1, 9);
    const a = new AimControl(Math.PI - 0.5 * DEG, 300);
    a.pointerDown(295, 1);
    a.pointerUp(295, 1);
    expect(a.aimRad).toBeCloseTo(-Math.PI + 0.5 * DEG, 9);
  });
});
