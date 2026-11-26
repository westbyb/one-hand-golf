import { describe, expect, it } from 'vitest';
import { GreenShade } from './greenShade';

const SUN_X = Math.SQRT1_2;
const SUN_Y = Math.SQRT1_2; // light from top-left, shadows fall to bottom-right

describe('GreenShade', () => {
  it('is neutral on a flat green', () => {
    const s = new GreenShade({ tilt: { x: 0, y: 0 }, bumps: [] }, { x: 0, y: 0 }, SUN_X, SUN_Y);
    s.at(3, -2);
    expect([s.r, s.g, s.b]).toEqual([1, 1, 1]);
  });

  it('lights the sun side of a crown and shades the far side clearly', () => {
    const green = { tilt: { x: 0, y: 0 }, bumps: [{ pos: { x: 0, y: 0 }, radius: 8, height: 0.08 }] };
    const s = new GreenShade(green, { x: 0, y: 0 }, SUN_X, SUN_Y);
    s.at(-3, -3);
    const lit = s.g;
    s.at(3, 3);
    const shaded = s.g;
    expect(lit).toBeGreaterThan(1.05);
    expect(shaded).toBeLessThan(0.95);
  });

  it('makes the high side of a tilted green lighter and warmer than the low side', () => {
    // Tilt pushes the ball toward -x, so +x is uphill.
    const s = new GreenShade({ tilt: { x: -2, y: 0 }, bumps: [] }, { x: 0, y: 0 }, 0, 1);
    s.at(10, 0);
    const high = { g: s.g, warm: s.r - s.b };
    s.at(-10, 0);
    expect(high.g).toBeGreaterThan(s.g);
    expect(high.warm).toBeGreaterThan(0);
    expect(s.r - s.b).toBeLessThan(0);
  });
});
