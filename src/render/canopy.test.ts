import { describe, expect, it } from 'vitest';
import { canopyLean } from './canopy';
import * as P from './palette';

describe('canopy lean (top view)', () => {
  it('grows as the view zooms in and stops at the cap', () => {
    const far = canopyLean(1, 844);
    const mid = canopyLean(3, 844);
    expect(far).toBeGreaterThan(0);
    expect(mid).toBeGreaterThan(far);
    expect(canopyLean(40, 844)).toBe(P.TREE_LEAN_MAX);
    expect(canopyLean(1e6, 844)).toBe(P.TREE_LEAN_MAX);
  });

  it('is the lean of a tree TREE_LEAN_YD tall under a camera TREE_LEAN_ALTITUDE screens up', () => {
    const zoom = 1.2;
    const altitude = (P.TREE_LEAN_ALTITUDE * 844) / zoom;
    expect(canopyLean(zoom, 844)).toBeCloseTo(P.TREE_LEAN_YD / (altitude - P.TREE_LEAN_YD), 9);
  });
});
