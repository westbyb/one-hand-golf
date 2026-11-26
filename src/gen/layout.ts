// The routed skeleton of a hole that hazards and trees are placed around (final coordinates).
import type { Vec2 } from '../core/types';
import type { Path } from './geom';
import type { HalfWidths } from './shapes';
import type { TierProfile } from './tuning';

export interface Layout {
  par: 3 | 4 | 5;
  diff: number; // 0..1
  plain: boolean; // fallback template: no hazards
  centerline: Vec2[]; // tee, landing zones, green centre
  lz: Vec2[]; // landing zones
  lzS: number[]; // arc length of each landing zone on path
  path: Path; // smoothed centerline
  halfAt: HalfWidths; // fairway half widths along path
  padAt: (s: number) => number; // out-of-bounds distance along the centerline
  approach: number; // radians, direction the green is approached from the last waypoint
  greenCentre: Vec2;
  greenRadius: number; // nominal
  greenPoly: Vec2[];
  fringe: Vec2[];
  teePoly: Vec2[];
  tier: TierProfile; // the player's difficulty tier
}
