import { describe, expect, it } from 'vitest';
import { FixedStep } from './loop';

describe('FixedStep', () => {
  it('runs a fixed number of steps whatever the frame rate', () => {
    for (const fps of [30, 60, 90, 144]) {
      const loop = new FixedStep(1 / 120, 0.25, 100);
      let steps = 0;
      for (let i = 0; i < fps; i++) steps += loop.advance(1 / fps);
      expect(Math.abs(steps - 120)).toBeLessThanOrEqual(1);
    }
  });

  it('keeps the remainder as alpha', () => {
    const loop = new FixedStep(0.01, 1, 100);
    expect(loop.advance(0.025)).toBe(2);
    expect(loop.alpha).toBeCloseTo(0.5, 6);
  });

  it('clips long frames and caps the steps', () => {
    const loop = new FixedStep(0.01, 0.1, 5);
    expect(loop.advance(3)).toBe(5);
    expect(loop.alpha).toBe(0);
    expect(loop.advance(-1)).toBe(0);
  });
});
