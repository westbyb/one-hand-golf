// Ground height as the player view draws it: the hole's terrain inside its bounds and, beyond
// them, the land carrying on at the broad level of the nearest edge. The terrain stops at the
// bounds; its edge heights carried on as they are would show every mound as a long rut running to
// the horizon, so past the edge the ground eases to a smoothed copy of itself.
import type { Hole, HoleTerrain, Vec2 } from '../core/types';
import { terrainHeight } from '../gen/terrain';
import { blurHeights } from './hillshade';
import * as T from './tuning';

/** Height (yards) at any world point for the player view's lift, or null when the hole is flat. */
export function viewGround(hole: Hole): ((p: Vec2) => number) | null {
  const t = hole.terrain;
  if (!t || t.cols < 2 || t.rows < 2) return null;
  const broad: HoleTerrain = {
    cell: t.cell, cols: t.cols, rows: t.rows,
    data: blurHeights(t.data, t.cols, t.rows, Math.round(T.PLAYER_GROUND_SMOOTH_YD / t.cell), 2),
  };
  const w = (t.cols - 1) * t.cell;
  const h = (t.rows - 1) * t.cell;
  return (p) => {
    const g = terrainHeight(t, p);
    const out = Math.max(-p.x, p.x - w, -p.y, p.y - h);
    if (out <= 0) return g;
    const k = Math.min(1, out / T.PLAYER_GROUND_FADE_YD);
    return g + (terrainHeight(broad, p) - g) * k * k * (3 - 2 * k);
  };
}
