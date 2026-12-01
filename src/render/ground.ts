// Ground height as the player view draws it: the hole's terrain inside its bounds, easing to one
// level height beyond them. The terrain stops at the bounds, and its edge heights carried on
// outward would show as long ruts all the way to the horizon.
import type { Hole, Vec2 } from '../core/types';
import { terrainHeight } from '../gen/terrain';
import * as T from './tuning';

/** Height (yards) at any world point for the player view's lift, or null when the hole is flat. */
export function viewGround(hole: Hole): ((p: Vec2) => number) | null {
  const t = hole.terrain;
  if (!t) return null;
  let mean = 0;
  for (let i = 0; i < t.data.length; i++) mean += t.data[i];
  mean /= Math.max(1, t.data.length);
  const w = (t.cols - 1) * t.cell;
  const h = (t.rows - 1) * t.cell;
  return (p) => {
    const g = terrainHeight(t, p);
    const out = Math.max(-p.x, p.x - w, -p.y, p.y - h);
    if (out <= 0) return g;
    const k = Math.min(1, out / T.PLAYER_GROUND_FADE_YD);
    return g + (mean - g) * k * k * (3 - 2 * k);
  };
}
