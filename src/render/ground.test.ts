import { describe, expect, it } from 'vitest';
import type { Hole, HoleTerrain } from '../core/types';
import { viewGround } from './ground';
import { PLAYER_GROUND_FADE_YD } from './tuning';

/** A 200 x 200 yard terrain that climbs 1 yard per 10 yards of x, with a sharp 3 yard mound on its right edge. */
function ramp(): HoleTerrain {
  const cols = 51;
  const rows = 51;
  const data = new Float32Array(cols * rows);
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) data[j * cols + i] = (i * 4) / 10;
  data[25 * cols + 50] += 3;
  return { cell: 4, cols, rows, data };
}

describe('viewGround', () => {
  it('is null on a hole without terrain', () => {
    expect(viewGround({} as Hole)).toBeNull();
  });

  it('follows the terrain inside the bounds', () => {
    const g = viewGround({ terrain: ramp() } as Hole)!;
    expect(g({ x: 10, y: 20 })).toBeCloseTo(1, 5);
    expect(g({ x: 120, y: 60 })).toBeCloseTo(12, 5);
    expect(g({ x: 200, y: 100 })).toBeCloseTo(23, 5); // the mound itself
  });

  it('carries on past the bounds at the broad level of the nearest edge, without the mounds', () => {
    const g = viewGround({ terrain: ramp() } as Hole)!;
    // Just outside: still close to the edge height.
    expect(g({ x: 203, y: 100 })).toBeGreaterThan(21);
    // Well outside: the high side stays high and the low side low, and the mound is smoothed away.
    const right = g({ x: 200 + PLAYER_GROUND_FADE_YD + 50, y: 100 });
    const rightAway = g({ x: 200 + PLAYER_GROUND_FADE_YD + 50, y: 20 });
    const left = g({ x: -PLAYER_GROUND_FADE_YD - 50, y: 100 });
    expect(right).toBeGreaterThan(16);
    expect(right).toBeLessThan(21);
    expect(left).toBeLessThan(4);
    expect(Math.abs(right - rightAway)).toBeLessThan(1);
    // The same however far out: level ground to the horizon.
    expect(g({ x: 5000, y: 100 })).toBeCloseTo(right, 5);
  });
});
