import { describe, expect, it } from 'vitest';
import type { Hole, HoleTerrain } from '../core/types';
import { viewGround } from './ground';
import { PLAYER_GROUND_FADE_YD } from './tuning';

/** A 40 x 40 yard terrain that climbs 1 yard per 10 yards of x. */
function ramp(): HoleTerrain {
  const cols = 11;
  const rows = 11;
  const data = new Float32Array(cols * rows);
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) data[j * cols + i] = (i * 4) / 10;
  return { cell: 4, cols, rows, data };
}

describe('viewGround', () => {
  it('is null on a hole without terrain', () => {
    expect(viewGround({} as Hole)).toBeNull();
  });

  it('follows the terrain inside the bounds and eases to its mean height beyond them', () => {
    const g = viewGround({ terrain: ramp() } as Hole)!;
    expect(g({ x: 10, y: 20 })).toBeCloseTo(1, 5);
    expect(g({ x: 40, y: 20 })).toBeCloseTo(4, 5);
    // Just outside: still close to the edge height. Far outside: the mean (2 yards).
    const near = g({ x: 45, y: 20 });
    expect(near).toBeLessThan(4);
    expect(near).toBeGreaterThan(3.5);
    expect(g({ x: 40 + PLAYER_GROUND_FADE_YD, y: 20 })).toBeCloseTo(2, 5);
    expect(g({ x: -500, y: -500 })).toBeCloseTo(2, 5);
  });
});
